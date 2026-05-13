import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "../api/router";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

function fail(message: string): never {
  throw new Error(message);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeEnv(input: NodeJS.ProcessEnv): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

async function readTestDataFiles(dataDir: string) {
  const files = (await fs.readdir(dataDir))
    .filter((f) => f.endsWith(".md"))
    .sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));

  if (files.length === 0) {
    fail(`No markdown files found under ${dataDir}`);
  }

  const entries = await Promise.all(
    files.map(async (fileName) => {
      const fullPath = path.join(dataDir, fileName);
      const content = await fs.readFile(fullPath, "utf8");
      return { fileName, content };
    })
  );

  return entries.filter((e) => e.content.trim().length > 0);
}

async function main() {
  const baseUrl = process.env.TRPC_BASE_URL ?? "http://127.0.0.1:3000";
  const agentId =
    process.env.VERIFY_AGENT_ID ?? `verify-agent-${Date.now().toString(36)}`;
  const dataDir = process.env.VERIFY_DATA_DIR ?? path.join(projectRoot, "test/data");
  const verifyMcp = process.env.VERIFY_MCP !== "0";

  console.log(`[verify] baseUrl=${baseUrl}`);
  console.log(`[verify] agentId=${agentId}`);
  console.log(`[verify] dataDir=${dataDir}`);
  console.log(`[verify] verifyMcp=${verifyMcp}`);

  const testData = await readTestDataFiles(dataDir);
  if (testData.length === 0) {
    fail(`No usable markdown content found under ${dataDir}`);
  }
  console.log(`[verify] loaded ${testData.length} markdown files`);

  const client = createTRPCProxyClient<AppRouter>({
    links: [
      httpBatchLink({
        url: `${baseUrl}/api/trpc`,
        transformer: superjson,
      }),
    ],
  });

  const initRes = await client.memory.init.mutate();
  if (!initRes.success) {
    fail(`memory.init failed: ${initRes.message}`);
  }
  console.log("[verify] memory.init OK");

  await client.memory.patchConfig.mutate({
    embedding: {
      provider: "siliconflow",
      model: "BAAI/bge-m3",
      dimensions: 1024,
    },
    rerank: {
      enabled: true,
      provider: "siliconflow",
      model: "BAAI/bge-reranker-v2-m3",
    },
  });
  console.log("[verify] memory.patchConfig OK");

  const writeIds: number[] = [];
  for (const entry of testData) {
    const rawText = entry.content.slice(0, 50000);
    const result = await client.memory.write.mutate({
      agentId,
      rawText,
      initialWeight: 50,
    });
    writeIds.push(result.memoryId);
    console.log(
      `[verify] memory.write OK file="${entry.fileName}" -> memoryId=${result.memoryId} cat=${result.memoryCat}`
    );
  }

  const search = await client.memory.search.query({
    agentId,
    query: "SSH 远程连接与配置要点",
    totalLimit: 7,
    useRerank: true,
  });
  if (search.memories.length === 0) {
    fail("memory.search returned 0 results");
  }
  console.log(`[verify] memory.search OK results=${search.memories.length}`);

  const stats = await client.memory.stats.query({ agentId });
  if (stats.total < writeIds.length) {
    fail(`memory.stats.total=${stats.total} is less than written=${writeIds.length}`);
  }
  console.log(`[verify] memory.stats OK total=${stats.total}`);

  const logs = await client.memory.logs.query({ agentId, limit: 100 });
  if (logs.length === 0) {
    fail("memory.logs returned 0 logs");
  }
  console.log(`[verify] memory.logs OK logs=${logs.length}`);

  const decay = await client.memory.decay.mutate({ agentId });
  if (!decay.success) {
    fail("memory.decay failed");
  }
  console.log("[verify] memory.decay OK");

  const table = await client.table.list.query({ agentId, limit: 200 });
  if (table.syncStats.mismatch !== 0 || table.syncStats.missing !== 0) {
    fail(
      `table.syncStats failed: mismatch=${table.syncStats.mismatch}, missing=${table.syncStats.missing}`
    );
  }
  console.log(
    `[verify] table.list OK rows=${table.total} synced=${table.syncStats.synced}`
  );

  if (verifyMcp) {
    // STDIO MCP verify
    const stdioClient = new Client({
      name: "nexus-memory-verifier-stdio",
      version: "1.0.0",
    });
    const stdioTransport = new StdioClientTransport({
      command: "npx",
      args: ["tsx", "api/mcp/stdio.ts"],
      cwd: projectRoot,
      env: sanitizeEnv(process.env),
      stderr: "pipe",
    });

    await stdioClient.connect(stdioTransport);
    const stdioToolList = await stdioClient.listTools();
    if (!stdioToolList.tools.some((t) => t.name === "memory_write")) {
      fail("MCP stdio listTools does not contain memory_write");
    }

    const stdioWrite = await stdioClient.callTool({
      name: "memory_write",
      arguments: {
        agent_id: agentId,
        content: "MCP STDIO 验证写入：用于检查工具可用性与返回格式。",
        initial_weight: 50,
      },
    });
    if (stdioWrite.isError) {
      fail("MCP stdio memory_write returned error");
    }

    const stdioSearch = await stdioClient.callTool({
      name: "memory_search",
      arguments: {
        agent_id: agentId,
        query: "工具可用性",
        limit: 5,
      },
    });
    if (stdioSearch.isError) {
      fail("MCP stdio memory_search returned error");
    }

    const stdioStats = await stdioClient.callTool({
      name: "memory_stats",
      arguments: { agent_id: agentId },
    });
    if (stdioStats.isError) {
      fail("MCP stdio memory_stats returned error");
    }

    await stdioClient.close();
    console.log("[verify] MCP STDIO OK");

    // SSE MCP verify
    const sseProc = spawn("npx", ["tsx", "api/mcp/sse.ts"], {
      cwd: projectRoot,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    try {
      await sleep(2000);
      const sseClient = new Client({
        name: "nexus-memory-verifier-sse",
        version: "1.0.0",
      });
      const sseTransport = new SSEClientTransport(
        new URL("http://127.0.0.1:3001/mcp/sse")
      );
      await sseClient.connect(sseTransport);

      const sseWrite = await sseClient.callTool({
        name: "memory_write",
        arguments: {
          agent_id: agentId,
          content: "MCP SSE 验证写入：用于检查远程 transport。",
          initial_weight: 50,
        },
      });
      if (sseWrite.isError) {
        fail("MCP SSE memory_write returned error");
      }

      const sseSearch = await sseClient.callTool({
        name: "memory_search",
        arguments: {
          agent_id: agentId,
          query: "远程 transport",
          limit: 5,
        },
      });
      if (sseSearch.isError) {
        fail("MCP SSE memory_search returned error");
      }

      const sseStats = await sseClient.callTool({
        name: "memory_stats",
        arguments: { agent_id: agentId },
      });
      if (sseStats.isError) {
        fail("MCP SSE memory_stats returned error");
      }

      await sseClient.close();
      console.log("[verify] MCP SSE OK");
    } finally {
      sseProc.kill("SIGTERM");
    }
  }

  console.log("[verify] FULLCHAIN PASSED");
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[verify] FAILED: ${message}`);
  process.exit(1);
});
