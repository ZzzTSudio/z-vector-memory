/**
 * NexusMemory MCP Server — SSE Transport
 *
 * 用于远程 HTTP 接入方式：
 *   - OpenClaw 远程 MCP 模式
 *   - 分布式 Agent 系统
 *   - Web 应用直接接入
 *
 * 启动方式：
 *   npx tsx api/mcp/sse.ts
 *   或构建后: node dist/mcp-sse.js
 *
 * 端点：
 *   GET  /mcp/sse     — SSE 事件流（客户端连接）
 *   POST /mcp/message — JSON-RPC 消息
 */

import { createServer, type ServerResponse, type IncomingMessage } from "http";
import { parse } from "url";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { createMemoryMcpServer, initMcpServer } from "./server";

const sessions = new Map<string, SSEServerTransport>();

async function main() {
  await initMcpServer();
  const server = createMemoryMcpServer();

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const parsed = parse(req.url || "/", true);

    // ─── SSE Endpoint ────────────────────────────────────────────
    if (parsed.pathname === "/mcp/sse" && req.method === "GET") {
      const transport = new SSEServerTransport("/mcp/message", res);
      const sessionId = transport.sessionId;
      sessions.set(sessionId, transport);

      res.on("close", () => {
        sessions.delete(sessionId);
      });

      await server.connect(transport);
      return;
    }

    // ─── Message Endpoint ────────────────────────────────────────
    if (parsed.pathname === "/mcp/message" && req.method === "POST") {
      const sessionId = parsed.query.sessionId as string;
      if (!sessionId) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Missing sessionId" }));
        return;
      }

      const transport = sessions.get(sessionId);
      if (!transport) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Session not found" }));
        return;
      }

      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", async () => {
        await transport.handleMessage(body);
        res.writeHead(202);
        res.end();
      });
      return;
    }

    // ─── 404 ─────────────────────────────────────────────────────
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not Found" }));
  });

  const port = parseInt(process.env.MCP_PORT || "3001");
  httpServer.listen(port, () => {
    console.error(`[NexusMemory MCP] SSE Server running on http://localhost:${port}`);
    console.error(`  SSE endpoint:  http://localhost:${port}/mcp/sse`);
    console.error(`  Message POST:  http://localhost:${port}/mcp/message?sessionId=...`);
  });
}

main().catch((error) => {
  console.error("[NexusMemory MCP] Fatal error:", error);
  process.exit(1);
});
