/**
 * NexusMemory 核心记忆服务
 *
 * 所有参数均从 api/config/memory.ts 配置文件读取：
 *   - embedding 模型 (provider, model, dimensions)
 *   - rerank 模型 (provider, model, enabled)
 *   - 分层检索配额与阈值 (ratio + threshold)
 *   - 评分规则 (boost/decay)
 */

import { getDb } from "../queries/connection";
import { agentMemories, memoryEvolutionLog } from "@db/schema";
import { eq, and, desc } from "drizzle-orm";
import {
  upsertMemoryVector,
  searchMemoriesByCat,
  findSimilarVector,
  updateMemoryMeta,
  deleteMemoryVector,
  getAgentMemoryStats,
} from "./qdrant";
import { getEmbedding } from "./embedding";
import {
  refineCoreContent,
  expandMemory,
} from "./openai";
import {
  getMemoryConfig,
  getScoringConfig,
  scoreToCat,
} from "../config/memory";
import { rerankMemories } from "./rerank";
import crypto from "crypto";

function uuid() {
  return crypto.randomUUID();
}

// ══════════════════════════════════════════════════════════════════════
// Write Memory
// ══════════════════════════════════════════════════════════════════════

export interface WriteMemoryInput {
  agentId: string;
  rawText: string;
  initialWeight?: number; // 0-100 override
}

export interface WriteMemoryResult {
  success: boolean;
  memoryId: number;
  coreContent: string;
  memoryCat: string;
  memoryCoef: number;
  merged?: boolean;
  mergedWithId?: number;
}

/**
 * Write a new memory into the system
 * Flow: raw text → LLM refine → embed (config.model) → Qdrant + MySQL
 */
export async function writeMemory(
  input: WriteMemoryInput
): Promise<WriteMemoryResult> {
  const db = getDb();
  const cfg = getMemoryConfig();
  const { agentId, rawText, initialWeight } = input;

  // 1. Refine core content with LLM
  const refined = await refineCoreContent(rawText);
  const coreContent = refined.corePoints.join("; ");

  // 2. Generate embedding (使用配置指定的模型)
  const vector = await getEmbedding(coreContent);

  // 3. Check if similar memory exists (使用配置的 merge threshold)
  const similar = await findSimilarVector(
    agentId,
    vector,
    cfg.retrieval.mergeSimilarityThreshold
  );

  if (similar && similar.payload) {
    const existingMysqlId = similar.payload.memory_mysql_id as number;
    const existing = await db
      .select()
      .from(agentMemories)
      .where(eq(agentMemories.id, existingMysqlId))
      .limit(1);

    if (existing.length > 0) {
      const oldMem = existing[0];
      const merged = await expandMemory(
        oldMem.coreContent,
        oldMem.fullContent,
        rawText
      );

      const newVector = await getEmbedding(merged.newCore);
      const newCoef = Math.min(
        100,
        oldMem.memoryCoef + cfg.scoring.mergeBoost
      );
      const newCat = scoreToCat(newCoef, cfg.scoring);

      await db
        .update(agentMemories)
        .set({
          coreContent: merged.newCore,
          fullContent: merged.newFull,
          memoryCoef: newCoef,
          memoryCat: newCat,
          updatedAt: new Date(),
        })
        .where(eq(agentMemories.id, existingMysqlId));

      await upsertMemoryVector(oldMem.qdrantId!, newVector, {
        agent_id: agentId,
        memory_cat: newCat,
        memory_coef: newCoef,
        memory_mysql_id: existingMysqlId,
        core_summary: merged.newCore.slice(0, 200),
      });

      await db.insert(memoryEvolutionLog).values({
        memoryId: existingMysqlId,
        operation: "merge_update",
        oldCoef: oldMem.memoryCoef,
        newCoef,
        oldCat: oldMem.memoryCat,
        newCat,
        details: `Merged with new content: ${rawText.slice(0, 100)}...`,
      });

      if (oldMem.memoryCat !== newCat) {
        await db.insert(memoryEvolutionLog).values({
          memoryId: existingMysqlId,
          operation: "cat_upgrade",
          oldCoef: oldMem.memoryCoef,
          newCoef,
          oldCat: oldMem.memoryCat,
          newCat,
          details: `Category changed from ${oldMem.memoryCat} to ${newCat} due to merge`,
        });
      }

      return {
        success: true,
        memoryId: existingMysqlId,
        coreContent: merged.newCore,
        memoryCat: newCat,
        memoryCoef: newCoef,
        merged: true,
        mergedWithId: existingMysqlId,
      };
    }
  }

  // No merge - create new memory
  const initialCoef = initialWeight ?? cfg.scoring.initialScore;
  const memoryCat = scoreToCat(initialCoef, cfg.scoring);
  const qdrantId = uuid();

  const [result] = await db.insert(agentMemories).values({
    agentId,
    coreContent,
    fullContent: rawText,
    memoryCat,
    memoryCoef: initialCoef,
    qdrantId,
    recallCount: 0,
  });

  const memoryId = Number(result.insertId);

  await upsertMemoryVector(qdrantId, vector, {
    agent_id: agentId,
    memory_cat: memoryCat,
    memory_coef: initialCoef,
    memory_mysql_id: memoryId,
    core_summary: coreContent.slice(0, 200),
  });

  await db.insert(memoryEvolutionLog).values({
    memoryId,
    operation: "create",
    newCoef: initialCoef,
    newCat: memoryCat,
    details: `Created with initial score ${initialCoef}`,
  });

  return {
    success: true,
    memoryId,
    coreContent,
    memoryCat,
    memoryCoef: initialCoef,
  };
}

// ══════════════════════════════════════════════════════════════════════
// Layered Retrieval — 分层检索（核心改进）
// ══════════════════════════════════════════════════════════════════════

export interface LayeredSearchInput {
  agentId: string;
  query: string;
  totalLimit?: number;
  deepRatio?: number;
  middleRatio?: number;
  shallowRatio?: number;
  /** 深层记忆召回阈值 (覆盖配置) */
  deepThreshold?: number;
  /** 中层记忆召回阈值 (覆盖配置) */
  middleThreshold?: number;
  /** 浅层记忆召回阈值 (覆盖配置) */
  shallowThreshold?: number;
  /** 是否启用 rerank (覆盖配置) */
  useRerank?: boolean;
}

export interface RetrievedMemory {
  id: number;
  coreContent: string;
  fullContent: string;
  memoryCat: string;
  memoryCoef: number;
  qdrantScore: number;
  rerankScore?: number;     // rerank 后的分数（如启用）
  recallCount: number;
  createdAt: Date;
  passedThreshold: boolean; // 是否通过该层阈值
}

export interface LayeredSearchResult {
  memories: RetrievedMemory[];
  deepCount: number;
  middleCount: number;
  shallowCount: number;
  deepPassed: number;   // 通过阈值的条数
  middlePassed: number;
  shallowPassed: number;
  queryVector: number[];
  rerankEnabled: boolean;
  thresholds: {
    deep: number;
    middle: number;
    shallow: number;
  };
}

/**
 * 分层检索（新版）
 *
 * 流程:
 *   1. Embedding 查询向量（使用配置指定的模型）
 *   2. 按 ratio 计算各层配额
 *   3. 对每层: 从 Qdrant 取 quota 个 → 用该层 threshold 过滤
 *      → 过滤后不足配额的，剩余配额转给下一层
 *   4. (可选) Rerank 对全部候选精排
 *   5. 合并去重 → 返回结果
 *   6. 召回评分提升
 *
 * 例: deep.threshold = 0.30, quota = 4
 *     从深层取4个 → 假设只有2个 score >= 0.30 → 保留2个
 *     剩余2个配额转给中层
 */
export async function layeredSearch(
  input: LayeredSearchInput
): Promise<LayeredSearchResult> {
  const cfg = getMemoryConfig();

  const {
    agentId,
    query,
    totalLimit = cfg.retrieval.totalLimit,
    deepRatio = cfg.retrieval.layers.deep.ratio,
    middleRatio = cfg.retrieval.layers.middle.ratio,
    deepThreshold = cfg.retrieval.layers.deep.threshold,
    middleThreshold = cfg.retrieval.layers.middle.threshold,
    shallowThreshold = cfg.retrieval.layers.shallow.threshold,
    useRerank = cfg.rerank.enabled,
  } = input;

  // 1. Embed the query
  const queryVector = await getEmbedding(query);

  // 2. 计算各层配额 (quota = 该层应取的条数)
  const deepQuota = Math.ceil(totalLimit * deepRatio);
  const middleQuota = Math.ceil(totalLimit * middleRatio);
  const shallowQuota = Math.max(1, totalLimit - deepQuota - middleQuota);

  // 3. ─── 深层检索 ──────────────────────────────────────────────────
  // 先从深层取 deepQuota 个（不设 score_threshold，全部取回后再过滤）
  const deepRaw = await searchMemoriesByCat(
    agentId,
    queryVector,
    "deep",
    deepQuota,       // 取配额数量的结果
    0.0              // 不设阈值，全部取回
  );

  // 用 deepThreshold 过滤：只保留 score >= threshold 的
  const deepFiltered = deepRaw.filter((r) => r.score >= deepThreshold);
  const deepDeficit = deepQuota - deepFiltered.length; // 缺口数量

  // 4. ─── 中层检索 ──────────────────────────────────────────────────
  // 中层配额 = 原配额 + 深层缺口（向下层借）
  const middleEffectiveQuota = middleQuota + Math.max(0, deepDeficit);

  const middleRaw = await searchMemoriesByCat(
    agentId,
    queryVector,
    "middle",
    middleEffectiveQuota,
    0.0
  );

  const middleFiltered = middleRaw.filter((r) => r.score >= middleThreshold);
  const middleDeficit = middleEffectiveQuota - middleFiltered.length;

  // 5. ─── 浅层检索 ──────────────────────────────────────────────────
  // 浅层配额 = 原配额 + 深层缺口 + 中层缺口
  const shallowEffectiveQuota =
    shallowQuota + Math.max(0, deepDeficit) + Math.max(0, middleDeficit);

  const shallowRaw = await searchMemoriesByCat(
    agentId,
    queryVector,
    "shallow",
    shallowEffectiveQuota,
    0.0
  );

  const shallowFiltered = shallowRaw.filter((r) => r.score >= shallowThreshold);

  // 6. 合并所有通过阈值的候选
  const allCandidates = [
    ...deepFiltered.map((r) => ({ ...r, layer: "deep" as const })),
    ...middleFiltered.map((r) => ({ ...r, layer: "middle" as const })),
    ...shallowFiltered.map((r) => ({ ...r, layer: "shallow" as const })),
  ];

  // 去重 (by mysql_id)
  const seenIds = new Set<number>();
  const uniqueCandidates = allCandidates.filter((c) => {
    const id = c.payload?.memory_mysql_id as number;
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    return true;
  });

  // 7. (可选) Rerank 精排
  const rerankedIds = new Map<number, number>();
  if (useRerank && uniqueCandidates.length > 0) {
    const rerankPool = [...uniqueCandidates]
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Math.min(cfg.rerank.topK, uniqueCandidates.length)));

    // 构建 rerank 候选（使用 Qdrant payload 中的 core_summary）
    const rerankCandidates = rerankPool.map((c) => ({
      id: c.payload?.memory_mysql_id as number,
      text: (c.payload?.core_summary as string) || "",
      score: c.score,
    }));

    try {
      const rerankResults = await rerankMemories(query, rerankCandidates);
      for (const r of rerankResults) {
        rerankedIds.set(r.id, r.relevanceScore);
      }
    } catch {
      // rerank 失败则忽略，使用原始 qdrant score
    }
  }

  const rankedCandidates = [...uniqueCandidates].sort((a, b) => {
    const aId = a.payload?.memory_mysql_id as number;
    const bId = b.payload?.memory_mysql_id as number;
    const aRank = rerankedIds.get(aId) ?? a.score;
    const bRank = rerankedIds.get(bId) ?? b.score;
    return bRank - aRank;
  });

  // 8. 组装最终结果（从 MySQL 取完整内容）
  const db = getDb();
  const allResults: RetrievedMemory[] = [];

  for (const cand of rankedCandidates) {
    const mysqlId = cand.payload?.memory_mysql_id as number;
    const rows = await db
      .select()
      .from(agentMemories)
      .where(eq(agentMemories.id, mysqlId))
      .limit(1);

    if (rows.length > 0) {
      const mem = rows[0];
      allResults.push({
        id: mem.id,
        coreContent: mem.coreContent,
        fullContent: mem.fullContent,
        memoryCat: mem.memoryCat,
        memoryCoef: mem.memoryCoef,
        qdrantScore: cand.score,
        rerankScore: rerankedIds.get(mem.id),
        recallCount: mem.recallCount,
        createdAt: mem.createdAt!,
        passedThreshold: true,
      });
    }

    if (allResults.length >= totalLimit) break;
  }

  // 9. 召回评分提升
  await Promise.all(
    allResults.map((mem) => boostMemoryScore(mem.id, "recall"))
  );

  return {
    memories: allResults,
    deepCount: allResults.filter((m) => m.memoryCat === "deep").length,
    middleCount: allResults.filter((m) => m.memoryCat === "middle").length,
    shallowCount: allResults.filter((m) => m.memoryCat === "shallow").length,
    deepPassed: deepFiltered.length,
    middlePassed: middleFiltered.length,
    shallowPassed: shallowFiltered.length,
    queryVector,
    rerankEnabled: useRerank,
    thresholds: {
      deep: deepThreshold,
      middle: middleThreshold,
      shallow: shallowThreshold,
    },
  };
}

// ══════════════════════════════════════════════════════════════════════
// Score Management
// ══════════════════════════════════════════════════════════════════════

async function boostMemoryScore(
  memoryId: number,
  reason: "recall" | "active" | "merge"
) {
  const db = getDb();
  const scoring = getScoringConfig();

  const rows = await db
    .select()
    .from(agentMemories)
    .where(eq(agentMemories.id, memoryId))
    .limit(1);

  if (rows.length === 0) return;

  const mem = rows[0];
  const boost =
    reason === "recall"
      ? scoring.recallBoost
      : reason === "active"
      ? scoring.activeBoost
      : scoring.mergeBoost;

  const newCoef = Math.min(100, mem.memoryCoef + boost);
  const newCat = scoreToCat(newCoef, scoring);

  await db
    .update(agentMemories)
    .set({
      memoryCoef: newCoef,
      memoryCat: newCat,
      recallCount: mem.recallCount + 1,
      updatedAt: new Date(),
    })
    .where(eq(agentMemories.id, memoryId));

  if (mem.qdrantId) {
    await updateMemoryMeta(mem.qdrantId, {
      memory_cat: newCat,
      memory_coef: newCoef,
    });
  }

  await db.insert(memoryEvolutionLog).values({
    memoryId,
    operation: "recall_boost",
    oldCoef: mem.memoryCoef,
    newCoef,
    oldCat: mem.memoryCat,
    newCat,
    details: `Score boosted by ${boost} due to ${reason}`,
  });

  if (mem.memoryCat !== newCat) {
    await db.insert(memoryEvolutionLog).values({
      memoryId,
      operation: "cat_upgrade",
      oldCoef: mem.memoryCoef,
      newCoef,
      oldCat: mem.memoryCat,
      newCat,
      details: `Upgraded from ${mem.memoryCat} to ${newCat}`,
    });
  }
}

export async function decayMemoryScores(agentId: string) {
  const db = getDb();
  const scoring = getScoringConfig();

  const rows = await db
    .select()
    .from(agentMemories)
    .where(eq(agentMemories.agentId, agentId));

  for (const mem of rows) {
    const daysSinceUpdate =
      (Date.now() - new Date(mem.updatedAt!).getTime()) /
      (1000 * 60 * 60 * 24);

    if (daysSinceUpdate >= 1) {
      const decayAmount = Math.floor(daysSinceUpdate) * scoring.decayPerDay;
      const newCoef = Math.max(0, mem.memoryCoef - decayAmount);
      const newCat = scoreToCat(newCoef, scoring);

      await db
        .update(agentMemories)
        .set({
          memoryCoef: newCoef,
          memoryCat: newCat,
          updatedAt: new Date(),
        })
        .where(eq(agentMemories.id, mem.id));

      if (mem.qdrantId) {
        await updateMemoryMeta(mem.qdrantId, {
          memory_cat: newCat,
          memory_coef: newCoef,
        });
      }

      if (newCat !== mem.memoryCat) {
        await db.insert(memoryEvolutionLog).values({
          memoryId: mem.id,
          operation: newCat === "shallow" ? "cat_downgrade" : "cat_upgrade",
          oldCoef: mem.memoryCoef,
          newCoef,
          oldCat: mem.memoryCat,
          newCat,
          details: `Decayed due to ${Math.floor(daysSinceUpdate)} days inactivity`,
        });
      }
    }
  }
}

// ══════════════════════════════════════════════════════════════════════
// Memory CRUD
// ══════════════════════════════════════════════════════════════════════

export async function getMemoryById(memoryId: number) {
  const db = getDb();
  const rows = await db
    .select()
    .from(agentMemories)
    .where(eq(agentMemories.id, memoryId))
    .limit(1);
  return rows[0] || null;
}

export async function getAgentMemories(
  agentId: string,
  cat?: string,
  limit: number = 50
) {
  const db = getDb();
  if (cat) {
    return db
      .select()
      .from(agentMemories)
      .where(
        and(
          eq(agentMemories.agentId, agentId),
          eq(agentMemories.memoryCat, cat as "deep" | "middle" | "shallow")
        )
      )
      .orderBy(desc(agentMemories.memoryCoef))
      .limit(limit);
  }
  return db
    .select()
    .from(agentMemories)
    .where(eq(agentMemories.agentId, agentId))
    .orderBy(desc(agentMemories.memoryCoef))
    .limit(limit);
}

export async function deleteMemory(memoryId: number) {
  const db = getDb();
  const rows = await db
    .select()
    .from(agentMemories)
    .where(eq(agentMemories.id, memoryId))
    .limit(1);

  if (rows.length === 0) return false;

  const mem = rows[0];
  if (mem.qdrantId) {
    await deleteMemoryVector(mem.qdrantId);
  }
  await db.delete(agentMemories).where(eq(agentMemories.id, memoryId));
  return true;
}

export async function getMemoryStats(agentId: string) {
  return getAgentMemoryStats(agentId);
}

export async function getMemoryLogs(memoryId: number, limit: number = 20) {
  const db = getDb();
  return db
    .select()
    .from(memoryEvolutionLog)
    .where(eq(memoryEvolutionLog.memoryId, memoryId))
    .orderBy(desc(memoryEvolutionLog.createdAt))
    .limit(limit);
}

export async function getAgentLogs(agentId: string, limit: number = 50) {
  const db = getDb();
  return db
    .select({
      id: memoryEvolutionLog.id,
      memoryId: memoryEvolutionLog.memoryId,
      operation: memoryEvolutionLog.operation,
      oldCoef: memoryEvolutionLog.oldCoef,
      newCoef: memoryEvolutionLog.newCoef,
      oldCat: memoryEvolutionLog.oldCat,
      newCat: memoryEvolutionLog.newCat,
      details: memoryEvolutionLog.details,
      createdAt: memoryEvolutionLog.createdAt,
    })
    .from(memoryEvolutionLog)
    .innerJoin(
      agentMemories,
      eq(memoryEvolutionLog.memoryId, agentMemories.id)
    )
    .where(eq(agentMemories.agentId, agentId))
    .orderBy(desc(memoryEvolutionLog.createdAt))
    .limit(limit);
}
