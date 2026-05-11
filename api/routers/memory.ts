import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import {
  writeMemory,
  layeredSearch,
  getMemoryById,
  getAgentMemories,
  deleteMemory,
  getMemoryStats,
  getMemoryLogs,
  getAgentLogs,
  decayMemoryScores,
} from "../lib/memory";
import { initQdrantCollection } from "../lib/qdrant";
import { getMemoryConfig, patchMemoryConfig } from "../config/memory";

export const memoryRouter = createRouter({
  // ─── Initialization ───────────────────────────────────────────────
  init: publicQuery.mutation(async () => {
    try {
      await initQdrantCollection();
      return { success: true, message: "Qdrant collection initialized" };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "Unknown error",
      };
    }
  }),

  // ─── Write Memory ─────────────────────────────────────────────────
  write: publicQuery
    .input(
      z.object({
        agentId: z.string().min(1),
        rawText: z.string().min(1).max(50000),
        initialWeight: z.number().min(0).max(100).optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        const result = await writeMemory({
          agentId: input.agentId,
          rawText: input.rawText,
          initialWeight: input.initialWeight,
        });
        return result;
      } catch (error) {
        throw new Error(
          `Failed to write memory: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    }),

  // ─── Layered Search (支持自定义阈值) ─────────────────────────────
  search: publicQuery
    .input(
      z.object({
        agentId: z.string().min(1),
        query: z.string().min(1),
        totalLimit: z.number().min(1).max(20).optional(),
        deepRatio: z.number().min(0).max(1).optional(),
        middleRatio: z.number().min(0).max(1).optional(),
        shallowRatio: z.number().min(0).max(1).optional(),
        /** 深层记忆召回阈值 (覆盖配置，默认 0.30) */
        deepThreshold: z.number().min(0).max(1).optional(),
        /** 中层记忆召回阈值 (覆盖配置，默认 0.25) */
        middleThreshold: z.number().min(0).max(1).optional(),
        /** 浅层记忆召回阈值 (覆盖配置，默认 0.20) */
        shallowThreshold: z.number().min(0).max(1).optional(),
        /** 是否启用 rerank */
        useRerank: z.boolean().optional(),
      })
    )
    .query(async ({ input }) => {
      try {
        const result = await layeredSearch({
          agentId: input.agentId,
          query: input.query,
          totalLimit: input.totalLimit,
          deepRatio: input.deepRatio,
          middleRatio: input.middleRatio,
          shallowRatio: input.shallowRatio,
          deepThreshold: input.deepThreshold,
          middleThreshold: input.middleThreshold,
          shallowThreshold: input.shallowThreshold,
          useRerank: input.useRerank,
        });
        return result;
      } catch (error) {
        throw new Error(
          `Search failed: ${
            error instanceof Error ? error.message : "Unknown error"
          }`
        );
      }
    }),

  // ─── Get Memory by ID ─────────────────────────────────────────────
  getById: publicQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      const memory = await getMemoryById(input.id);
      if (!memory) {
        throw new Error("Memory not found");
      }
      return memory;
    }),

  // ─── List Agent Memories ──────────────────────────────────────────
  list: publicQuery
    .input(
      z.object({
        agentId: z.string().min(1),
        category: z.enum(["deep", "middle", "shallow"]).optional(),
        limit: z.number().min(1).max(100).optional(),
      })
    )
    .query(async ({ input }) => {
      return getAgentMemories(input.agentId, input.category, input.limit);
    }),

  // ─── Delete Memory ────────────────────────────────────────────────
  delete: publicQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const success = await deleteMemory(input.id);
      return { success };
    }),

  // ─── Memory Stats ─────────────────────────────────────────────────
  stats: publicQuery
    .input(z.object({ agentId: z.string().min(1) }))
    .query(async ({ input }) => {
      return getMemoryStats(input.agentId);
    }),

  // ─── Memory Logs ──────────────────────────────────────────────────
  logs: publicQuery
    .input(
      z.object({
        memoryId: z.number().optional(),
        agentId: z.string().optional(),
        limit: z.number().min(1).max(100).optional(),
      })
    )
    .query(async ({ input }) => {
      if (input.memoryId) {
        return getMemoryLogs(input.memoryId, input.limit);
      }
      if (input.agentId) {
        return getAgentLogs(input.agentId, input.limit);
      }
      return [];
    }),

  // ─── Decay Scores ─────────────────────────────────────────────────
  decay: publicQuery
    .input(z.object({ agentId: z.string().min(1) }))
    .mutation(async ({ input }) => {
      await decayMemoryScores(input.agentId);
      return { success: true };
    }),

  // ─── Config: Get Current Config ───────────────────────────────────
  getConfig: publicQuery.query(() => {
    return getMemoryConfig();
  }),

  // ─── Config: Patch Config ─────────────────────────────────────────
  patchConfig: publicQuery
    .input(
      z.object({
        embedding: z
          .object({
            provider: z.enum(["openai", "local", "siliconflow", "jina"]).optional(),
            model: z.string().optional(),
            dimensions: z.number().optional(),
          })
          .optional(),
        rerank: z
          .object({
            enabled: z.boolean().optional(),
            provider: z.enum(["openai", "cohere", "siliconflow", "jina"]).optional(),
            model: z.string().optional(),
          })
          .optional(),
        retrieval: z
          .object({
            totalLimit: z.number().optional(),
            layers: z
              .object({
                deep: z.object({ threshold: z.number().optional() }).optional(),
                middle: z.object({ threshold: z.number().optional() }).optional(),
                shallow: z.object({ threshold: z.number().optional() }).optional(),
              })
              .optional(),
          })
          .optional(),
        scoring: z
          .object({
            deepThreshold: z.number().optional(),
            middleThreshold: z.number().optional(),
            recallBoost: z.number().optional(),
            mergeBoost: z.number().optional(),
            decayPerDay: z.number().optional(),
          })
          .optional(),
      })
    )
    .mutation(({ input }) => {
      patchMemoryConfig(input as Parameters<typeof patchMemoryConfig>[0]);
      return getMemoryConfig();
    }),
});
