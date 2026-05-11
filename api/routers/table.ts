import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import { getDb } from "../queries/connection";
import { agentMemories } from "@db/schema";
import { eq, desc } from "drizzle-orm";
import { qdrantClient, COLLECTION_NAME } from "../lib/qdrant";

export const tableRouter = createRouter({
  // ─── Get Memory Comparison Table ──────────────────────────────────
  // 返回 MySQL 数据与 Qdrant 向量数据的对照表
  list: publicQuery
    .input(
      z.object({
        agentId: z.string().min(1),
        limit: z.number().min(1).max(200).optional().default(50),
      })
    )
    .query(async ({ input }) => {
      const db = getDb();

      // 1. 从 MySQL 获取记忆列表
      const mysqlRows = await db
        .select()
        .from(agentMemories)
        .where(eq(agentMemories.agentId, input.agentId))
        .orderBy(desc(agentMemories.memoryCoef))
        .limit(input.limit);

      if (mysqlRows.length === 0) {
        return { rows: [], total: 0, agentId: input.agentId };
      }

      // 2. 从 Qdrant 批量获取对应的向量数据
      const qdrantIds = mysqlRows
        .map((r) => r.qdrantId)
        .filter((id): id is string => !!id);

      let qdrantPoints: Array<{
        id: string;
        payload: Record<string, unknown>;
        vector: number[] | null;
      }> = [];

      if (qdrantIds.length > 0) {
        try {
          const qdrantResult = await qdrantClient.retrieve(COLLECTION_NAME, {
            ids: qdrantIds,
            with_payload: true,
            with_vector: true,
          });
          qdrantPoints = qdrantResult.map((p) => ({
            id: String(p.id),
            payload: (p.payload as Record<string, unknown>) || {},
            vector: (p.vector as number[]) || null,
          }));
        } catch {
          // Qdrant 查询失败则返回空
        }
      }

      // 3. 构建对照表（以 MySQL 为主表，左连接 Qdrant）
      const qdrantMap = new Map(qdrantPoints.map((p) => [p.id, p]));

      const rows = mysqlRows.map((mem) => {
        const qdrant = mem.qdrantId ? qdrantMap.get(mem.qdrantId) : undefined;

        // 一致性检查（提前计算避免 TS 窄化问题）
        let consistent: "missing" | "synced" | "mismatch" = "missing";
        if (qdrant && qdrant.payload) {
          consistent =
            qdrant.payload.memory_cat === mem.memoryCat &&
            qdrant.payload.memory_coef === mem.memoryCoef
              ? "synced"
              : "mismatch";
        }

        return {
          // MySQL 字段
          mysqlId: mem.id,
          coreContent: mem.coreContent,
          fullContentPreview: mem.fullContent.slice(0, 200) + (mem.fullContent.length > 200 ? "..." : ""),
          fullContent: mem.fullContent,
          memoryCat: mem.memoryCat,
          memoryCoef: mem.memoryCoef,
          recallCount: mem.recallCount,
          qdrantId: mem.qdrantId,
          createdAt: mem.createdAt,
          updatedAt: mem.updatedAt,

          // Qdrant 字段
          qdrantPointId: qdrant?.id ?? null,
          qdrantPayload: qdrant?.payload
            ? {
                agent_id: qdrant.payload.agent_id as string,
                memory_cat: qdrant.payload.memory_cat as string,
                memory_coef: qdrant.payload.memory_coef as number,
                memory_mysql_id: qdrant.payload.memory_mysql_id as number,
                core_summary: qdrant.payload.core_summary as string,
              }
            : null,
          vectorDim: qdrant?.vector ? qdrant.vector.length : null,
          vectorSample: qdrant?.vector
            ? qdrant.vector.slice(0, 3).map((v) => v.toFixed(4))
            : null,

          consistent,
        };
      });

      return {
        rows,
        total: rows.length,
        agentId: input.agentId,
        syncStats: {
          synced: rows.filter((r) => r.consistent === "synced").length,
          mismatch: rows.filter((r) => r.consistent === "mismatch").length,
          missing: rows.filter((r) => r.consistent === "missing").length,
        },
      };
    }),
});
