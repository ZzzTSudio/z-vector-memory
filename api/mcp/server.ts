/**
 * NexusMemory MCP Server
 *
 * 将记忆系统暴露为 MCP (Model Context Protocol) 服务
 * Agent 通过调用 Tools 来使用记忆功能
 *
 * Tools:
 *   - memory_write    写入新记忆（自动提炼核心内容 + Embedding）
 *   - memory_search   分层检索（深层/中层/浅层 + 阈值过滤）
 *   - memory_get      获取单条记忆详情（含完整原文）
 *   - memory_list     列出指定层级/全部记忆
 *   - memory_delete   删除记忆
 *   - memory_decay    执行记忆衰减（降低长期未使用记忆的评分）
 *   - memory_stats    获取记忆统计
 *   - memory_get_config   获取系统配置
 *   - memory_patch_config 更新系统配置（热更新）
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  writeMemory,
  layeredSearch,
  getMemoryById,
  getAgentMemories,
  deleteMemory,
  getMemoryStats,
  decayMemoryScores,
} from "../lib/memory";
import { initQdrantCollection } from "../lib/qdrant";
import { getMemoryConfig, patchMemoryConfig } from "../config/memory";
import { logRuntimeConfig } from "../lib/runtime-config";

/**
 * 创建并配置 MCP Server 实例
 */
export function createMemoryMcpServer(): McpServer {
  const server = new McpServer({
    name: "nexus-memory",
    version: "2.0.0",
  });

  // ─── Tool: memory_write ────────────────────────────────────────────
  server.tool(
    "memory_write",
    "Store a new memory for an agent. The system will automatically extract core content, generate embeddings, and store in vector database. If a similar memory exists, it will be merged and expanded.",
    {
      agent_id: z
        .string()
        .min(1)
        .describe("Unique identifier for the agent (e.g., 'claw-assistant-01')"),
      content: z
        .string()
        .min(1)
        .max(50000)
        .describe("The raw text content to be remembered"),
      initial_weight: z
        .number()
        .min(0)
        .max(100)
        .optional()
        .describe(
          "Initial importance weight (0-100). Higher values store as deeper memory. Default: 50"
        ),
    },
    async ({ agent_id, content, initial_weight }) => {
      try {
        const result = await writeMemory({
          agentId: agent_id,
          rawText: content,
          initialWeight: initial_weight,
        });

        const status = result.merged
          ? `Memory merged with existing #${result.mergedWithId}`
          : `New memory stored`;

        return {
          content: [
            {
              type: "text",
              text: `[${status}] Memory #${result.memoryId}\nCategory: ${result.memoryCat} (score: ${result.memoryCoef})\nCore: ${result.coreContent}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_search ───────────────────────────────────────────
  server.tool(
    "memory_search",
    "Search agent memories using layered retrieval. Returns memories from deep/middle/shallow layers based on configured thresholds. Memories that pass the threshold check are returned along with their similarity scores.",
    {
      agent_id: z
        .string()
        .min(1)
        .describe("Agent identifier"),
      query: z
        .string()
        .min(1)
        .describe("Search query (natural language)"),
      limit: z
        .number()
        .min(1)
        .max(20)
        .optional()
        .describe("Max total results. Default: 7"),
      deep_threshold: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .describe(
          "Deep layer recall threshold (0-1). Only results with score >= this value are kept. Default from config (0.30)"
        ),
      middle_threshold: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .describe(
          "Middle layer recall threshold (0-1). Default from config (0.25)"
        ),
      shallow_threshold: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .describe(
          "Shallow layer recall threshold (0-1). Default from config (0.20)"
        ),
    },
    async ({
      agent_id,
      query,
      limit,
      deep_threshold,
      middle_threshold,
      shallow_threshold,
    }) => {
      try {
        const result = await layeredSearch({
          agentId: agent_id,
          query,
          totalLimit: limit,
          deepThreshold: deep_threshold,
          middleThreshold: middle_threshold,
          shallowThreshold: shallow_threshold,
        });

        if (result.memories.length === 0) {
          return {
            content: [
              {
                type: "text",
                text: `No memories found for query "${query}".\nThresholds checked: deep>=${result.thresholds.deep}, middle>=${result.thresholds.middle}, shallow>=${result.thresholds.shallow}`,
              },
            ],
          };
        }

        const lines = result.memories.map((mem, i) => {
          const rankInfo = mem.rerankScore
            ? ` | rerank: ${(mem.rerankScore * 100).toFixed(1)}%`
            : "";
          return `[${i + 1}] #${mem.id} [${mem.memoryCat.toUpperCase()}] score=${mem.memoryCoef} | similarity=${(mem.qdrantScore * 100).toFixed(1)}%${rankInfo}\n    ${mem.coreContent}`;
        });

        const summary = `Found ${result.memories.length} memories (deep: ${result.deepCount}, middle: ${result.middleCount}, shallow: ${result.shallowCount})\nThresholds: deep>=${result.thresholds.deep}, middle>=${result.thresholds.middle}, shallow>=${result.thresholds.shallow}\n---`;

        return {
          content: [
            {
              type: "text",
              text: summary + "\n" + lines.join("\n\n"),
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Search error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_get ──────────────────────────────────────────────
  server.tool(
    "memory_get",
    "Get full details of a specific memory including the complete original text.",
    {
      memory_id: z.number().describe("The memory ID number"),
    },
    async ({ memory_id }) => {
      try {
        const mem = await getMemoryById(memory_id);
        if (!mem) {
          return {
            content: [{ type: "text", text: `Memory #${memory_id} not found.` }],
          };
        }
        return {
          content: [
            {
              type: "text",
              text: `Memory #${mem.id} [${mem.memoryCat}] score=${mem.memoryCoef} recalls=${mem.recallCount}\nAgent: ${mem.agentId} | Qdrant: ${mem.qdrantId}\n--- Core Content ---\n${mem.coreContent}\n--- Full Content ---\n${mem.fullContent}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_list ─────────────────────────────────────────────
  server.tool(
    "memory_list",
    "List all memories for an agent, optionally filtered by category (deep/middle/shallow).",
    {
      agent_id: z.string().min(1).describe("Agent identifier"),
      category: z
        .enum(["deep", "middle", "shallow"])
        .optional()
        .describe("Filter by memory category"),
      limit: z
        .number()
        .min(1)
        .max(100)
        .optional()
        .describe("Max results. Default: 50"),
    },
    async ({ agent_id, category, limit }) => {
      try {
        const memories = await getAgentMemories(agent_id, category, limit);
        if (memories.length === 0) {
          return {
            content: [
              {
                type: "text",
                text: `No memories found for agent "${agent_id}"${category ? ` in category "${category}"` : ""}.`,
              },
            ],
          };
        }

        const lines = memories.map(
          (m) =>
            `#${m.id} [${m.memoryCat}] score=${m.memoryCoef} recalls=${m.recallCount} | ${m.coreContent.slice(0, 80)}...`
        );

        return {
          content: [
            {
              type: "text",
              text: `Found ${memories.length} memories for agent "${agent_id}":\n\n${lines.join("\n")}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_delete ───────────────────────────────────────────
  server.tool(
    "memory_delete",
    "Delete a memory by ID. This removes it from both the vector database and MySQL.",
    {
      memory_id: z.number().describe("Memory ID to delete"),
    },
    async ({ memory_id }) => {
      try {
        const success = await deleteMemory(memory_id);
        return {
          content: [
            {
              type: "text",
              text: success
                ? `Memory #${memory_id} deleted successfully.`
                : `Memory #${memory_id} not found.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_decay ────────────────────────────────────────────
  server.tool(
    "memory_decay",
    "Apply score decay to an agent's memories. Memories not recalled recently will have their scores reduced, potentially changing their category (deep→middle→shallow).",
    {
      agent_id: z.string().min(1).describe("Agent identifier"),
    },
    async ({ agent_id }) => {
      try {
        await decayMemoryScores(agent_id);
        return {
          content: [
            {
              type: "text",
              text: `Decay applied to agent "${agent_id}". Memories not used recently have been downgraded.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_stats ────────────────────────────────────────────
  server.tool(
    "memory_stats",
    "Get memory statistics for an agent (total count, average score, distribution across deep/middle/shallow).",
    {
      agent_id: z.string().min(1).describe("Agent identifier"),
    },
    async ({ agent_id }) => {
      try {
        const stats = await getMemoryStats(agent_id);
        return {
          content: [
            {
              type: "text",
              text: `Memory Stats for "${agent_id}":\n- Total: ${stats.total}\n- Deep: ${stats.deep} | Middle: ${stats.middle} | Shallow: ${stats.shallow}\n- Average Score: ${stats.avgCoef}/100`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_get_config ───────────────────────────────────────
  server.tool(
    "memory_get_config",
    "Get the current system configuration including embedding model, rerank settings, layer thresholds, and scoring rules.",
    {},
    async () => {
      try {
        const cfg = getMemoryConfig();
        return {
          content: [
            {
              type: "text",
              text: `Current Configuration:\n\n--- Embedding ---\nProvider: ${cfg.embedding.provider}\nModel: ${cfg.embedding.model}\nDimensions: ${cfg.embedding.dimensions}\n\n--- Rerank ---\nEnabled: ${cfg.rerank.enabled}\nProvider: ${cfg.rerank.provider}\nModel: ${cfg.rerank.model}\n\n--- Retrieval Thresholds ---\nDeep:    ratio=${(cfg.retrieval.layers.deep.ratio * 7).toFixed(0)}/7, threshold=${cfg.retrieval.layers.deep.threshold}\nMiddle:  ratio=${(cfg.retrieval.layers.middle.ratio * 7).toFixed(0)}/7, threshold=${cfg.retrieval.layers.middle.threshold}\nShallow: ratio=${(cfg.retrieval.layers.shallow.ratio * 7).toFixed(0)}/7, threshold=${cfg.retrieval.layers.shallow.threshold}\n\n--- Scoring ---\nDeep threshold: ${cfg.scoring.deepThreshold}\nMiddle threshold: ${cfg.scoring.middleThreshold}\nRecall boost: +${cfg.scoring.recallBoost}\nMerge boost: +${cfg.scoring.mergeBoost}\nDecay/day: -${cfg.scoring.decayPerDay}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // ─── Tool: memory_patch_config ─────────────────────────────────────
  server.tool(
    "memory_patch_config",
    "Hot-update system configuration without restart. Useful for tuning thresholds or switching models at runtime.",
    {
      deep_threshold: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .describe("New deep layer recall threshold (0-1)"),
      middle_threshold: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .describe("New middle layer recall threshold (0-1)"),
      shallow_threshold: z
        .number()
        .min(0)
        .max(1)
        .optional()
        .describe("New shallow layer recall threshold (0-1)"),
      rerank_enabled: z
        .boolean()
        .optional()
        .describe("Enable/disable rerank"),
    },
    async ({ deep_threshold, middle_threshold, shallow_threshold, rerank_enabled }) => {
      try {
        patchMemoryConfig({
          retrieval: {
            layers: {
              deep: deep_threshold !== undefined ? { threshold: deep_threshold } : undefined,
              middle: middle_threshold !== undefined ? { threshold: middle_threshold } : undefined,
              shallow: shallow_threshold !== undefined ? { threshold: shallow_threshold } : undefined,
            },
          },
          rerank:
            rerank_enabled !== undefined
              ? { enabled: rerank_enabled }
              : undefined,
        });

        const cfg = getMemoryConfig();
        return {
          content: [
            {
              type: "text",
              text: `Configuration updated successfully.\n\nNew thresholds:\n- Deep: ${cfg.retrieval.layers.deep.threshold}\n- Middle: ${cfg.retrieval.layers.middle.threshold}\n- Shallow: ${cfg.retrieval.layers.shallow.threshold}\n- Rerank: ${cfg.rerank.enabled}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  return server;
}

/**
 * 初始化 MCP 服务所需的资源
 */
export async function initMcpServer(): Promise<void> {
  logRuntimeConfig("NexusMemory MCP");
  await initQdrantCollection();
}
