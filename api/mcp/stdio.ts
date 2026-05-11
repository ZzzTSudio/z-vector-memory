/**
 * NexusMemory MCP Server — STDIO Transport
 *
 * 用于本地接入方式：
 *   - Claude Desktop
 *   - OpenClaw 本地模式
 *   - Cursor / VS Code MCP 插件
 *   - 任何支持 stdio transport 的 MCP 客户端
 *
 * 启动方式：
 *   node dist/mcp-stdio.js
 *
 * 或 tsx 直接运行：
 *   npx tsx api/mcp/stdio.ts
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMemoryMcpServer, initMcpServer } from "./server";

async function main() {
  // 初始化 Qdrant
  await initMcpServer();

  // 创建 MCP Server
  const server = createMemoryMcpServer();

  // STDIO Transport（标准输入/输出）
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // 日志输出到 stderr（stdout 被 JSON-RPC 占用）
  console.error("[NexusMemory MCP] Server running on stdio");
}

main().catch((error) => {
  console.error("[NexusMemory MCP] Fatal error:", error);
  process.exit(1);
});
