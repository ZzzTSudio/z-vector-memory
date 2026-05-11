/**
 * NexusMemory 核心配置文件
 *
 * 所有模型参数、召回阈值、评分规则、分层配额均可在此配置
 * 支持未来切换 BM25 / BGE-M3 / Jina 等不同 embedding / rerank 方案
 */

// ─── Embedding 模型配置 ──────────────────────────────────────────────
export interface EmbeddingConfig {
  /** 提供商: "openai" | "local" | "siliconflow" | "jina" */
  provider: "openai" | "local" | "siliconflow" | "jina";
  /** 模型名称 */
  model: string;
  /** 向量维度 — 必须与 Qdrant collection 的 size 一致 */
  dimensions: number;
  /** 单次最大 token 限制（用于 chunk 切分提示） */
  maxInputTokens: number;
  /** 是否归一化向量 */
  normalize: boolean;
}

// ─── Rerank 模型配置 ─────────────────────────────────────────────────
export interface RerankConfig {
  /** 是否启用重排序 */
  enabled: boolean;
  /** 提供商: "openai" | "cohere" | "siliconflow" | "jina" */
  provider: "openai" | "cohere" | "siliconflow" | "jina";
  /** 模型名称 */
  model: string;
  /** 重排序时取前 N 个候选 */
  topK: number;
}

// ─── 分层检索配置 ────────────────────────────────────────────────────
export interface LayerConfig {
  /** 该层占总结果的配额比例 */
  ratio: number;
  /** 召回率阈值: 只有 qdrantScore >= threshold 的结果才保留 */
  threshold: number;
  /** 显示标签 */
  label: string;
  /** 颜色标识 */
  color: string;
}

export interface RetrievalConfig {
  /** 默认总返回条数 */
  totalLimit: number;
  /** 各层配置 */
  layers: {
    deep: LayerConfig;
    middle: LayerConfig;
    shallow: LayerConfig;
  };
  /** 合并检测的相似度阈值（写入时检查是否已有相似记忆） */
  mergeSimilarityThreshold: number;
  /** 中度相似阈值（生成合并建议而非自动合并） */
  suggestMergeThreshold: number;
}

// ─── 评分规则配置 ────────────────────────────────────────────────────
export interface ScoringConfig {
  /** 深层记忆评分阈值 (>=此值归为深层) */
  deepThreshold: number;
  /** 中层记忆评分阈值 (>=此值且<deepThreshold归为中层) */
  middleThreshold: number;
  /** 初始评分 */
  initialScore: number;
  /** 每次召回加分 */
  recallBoost: number;
  /** 输出给模型时加分 */
  activeBoost: number;
  /** 记忆合并时加分 */
  mergeBoost: number;
  /** 每天未使用衰减分数 */
  decayPerDay: number;
}

// ─── 完整配置接口 ────────────────────────────────────────────────────
export interface MemoryConfig {
  embedding: EmbeddingConfig;
  rerank: RerankConfig;
  retrieval: RetrievalConfig;
  scoring: ScoringConfig;
}

// ══════════════════════════════════════════════════════════════════════
// 默认配置 — 可根据需要修改，或通过环境变量覆盖
// ══════════════════════════════════════════════════════════════════════

export const defaultMemoryConfig: MemoryConfig = {
  // ─── Embedding 模型 ────────────────────────────────────────────────
  embedding: {
    provider: "openai",
    model: "text-embedding-3-small",
    dimensions: 1536,
    maxInputTokens: 8192,
    normalize: true,
  },

  // ─── Rerank 模型 ───────────────────────────────────────────────────
  rerank: {
    enabled: false,           // 默认关闭，启用后会对检索结果做二次排序
    provider: "cohere",
    model: "rerank-multilingual-v3.0",
    topK: 20,                 // 重排序候选池大小
  },

  // ─── 分层检索参数 ──────────────────────────────────────────────────
  // 核心改动：每层独立设置 threshold
  // 检索流程: 先按 ratio 算出配额 → 从该层取 quota 个 → 用 threshold 过滤
  // → 过滤后不足配额的，剩余配额转给下一层
  retrieval: {
    totalLimit: 7,
    layers: {
      deep: {
        ratio: 4 / 7,         // 约 57%，7条中占4条
        threshold: 0.30,      // qdrantScore >= 0.30 才算达标
        label: "深层记忆",
        color: "amber",
      },
      middle: {
        ratio: 2 / 7,         // 约 29%，7条中占2条
        threshold: 0.25,      // qdrantScore >= 0.25 才算达标
        label: "中层记忆",
        color: "cyan",
      },
      shallow: {
        ratio: 1 / 7,         // 约 14%，7条中占1条
        threshold: 0.20,      // qdrantScore >= 0.20 才算达标
        label: "浅层记忆",
        color: "violet",
      },
    },
    mergeSimilarityThreshold: 0.88,  // >= 此值自动合并
    suggestMergeThreshold: 0.80,     // >= 此值生成合并建议
  },

  // ─── 评分规则 ──────────────────────────────────────────────────────
  scoring: {
    deepThreshold: 75,
    middleThreshold: 40,
    initialScore: 50,
    recallBoost: 5,
    activeBoost: 3,
    mergeBoost: 8,
    decayPerDay: 2,
  },
};

// ══════════════════════════════════════════════════════════════════════
// 运行时配置管理
// ══════════════════════════════════════════════════════════════════════

let _currentConfig: MemoryConfig = { ...defaultMemoryConfig };

/** 获取当前配置（深拷贝，防止外部修改） */
export function getMemoryConfig(): MemoryConfig {
  return JSON.parse(JSON.stringify(_currentConfig)) as MemoryConfig;
}

/** 更新整个配置 */
export function setMemoryConfig(config: MemoryConfig) {
  _currentConfig = JSON.parse(JSON.stringify(config)) as MemoryConfig;
}

/** 部分更新配置 — 允许传入任意嵌套的部分字段 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function patchMemoryConfig(patch: any) {
  const p = patch as Partial<MemoryConfig>;
  _currentConfig = {
    ..._currentConfig,
    ...p,
    embedding: { ..._currentConfig.embedding, ...p.embedding },
    rerank: { ..._currentConfig.rerank, ...p.rerank },
    retrieval: {
      ..._currentConfig.retrieval,
      ...p.retrieval,
      layers: p.retrieval?.layers
        ? {
            deep: { ..._currentConfig.retrieval.layers.deep, ...(p.retrieval.layers as any)?.deep },
            middle: { ..._currentConfig.retrieval.layers.middle, ...(p.retrieval.layers as any)?.middle },
            shallow: { ..._currentConfig.retrieval.layers.shallow, ...(p.retrieval.layers as any)?.shallow },
          }
        : _currentConfig.retrieval.layers,
    },
    scoring: { ..._currentConfig.scoring, ...p.scoring },
  };
}

/** 辅助：根据评分计算记忆层级 */
export function scoreToCat(coef: number, cfg?: ScoringConfig): "deep" | "middle" | "shallow" {
  const c = cfg ?? _currentConfig.scoring;
  if (coef >= c.deepThreshold) return "deep";
  if (coef >= c.middleThreshold) return "middle";
  return "shallow";
}

/** 辅助：获取 Qdrant 向量维度 */
export function getVectorDimensions(): number {
  return _currentConfig.embedding.dimensions;
}

/** 辅助：获取 embedding 模型名 */
export function getEmbeddingModel(): string {
  return _currentConfig.embedding.model;
}

/** 辅助：获取 rerank 配置 */
export function getRerankConfig(): RerankConfig {
  return { ..._currentConfig.rerank };
}

/** 辅助：获取各层配置 */
export function getLayerConfig(layer: "deep" | "middle" | "shallow"): LayerConfig {
  return { ..._currentConfig.retrieval.layers[layer] };
}

/** 辅助：获取评分配置 */
export function getScoringConfig(): ScoringConfig {
  return { ..._currentConfig.scoring };
}
