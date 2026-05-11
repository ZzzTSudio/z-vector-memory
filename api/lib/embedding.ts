/**
 * Embedding 服务
 * 从配置文件读取模型信息，支持多提供商切换
 */
import OpenAI from "openai";
import { env } from "./env";
import {
  getMemoryConfig,
  type EmbeddingConfig,
} from "../config/memory";

const openai = new OpenAI({
  apiKey: env.openaiApiKey,
  baseURL: env.openaiBaseUrl,
});

/**
 * 根据当前配置生成文本的 embedding 向量
 * 自动适配配置文件中的 provider 和 model
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const cfg = getMemoryConfig().embedding;

  switch (cfg.provider) {
    case "openai":
      return getOpenAIEmbedding(text, cfg);
    case "local":
      return getLocalEmbedding(text, cfg);
    case "siliconflow":
      return getSiliconFlowEmbedding(text, cfg);
    case "jina":
      return getJinaEmbedding(text, cfg);
    default:
      throw new Error(`Unsupported embedding provider: ${cfg.provider}`);
  }
}

// ─── OpenAI ──────────────────────────────────────────────────────────
async function getOpenAIEmbedding(
  text: string,
  cfg: EmbeddingConfig
): Promise<number[]> {
  if (!env.openaiApiKey) {
    throw new Error(
      "OPENAI_API_KEY not configured. Set it in .env for embedding."
    );
  }

  const response = await openai.embeddings.create({
    model: cfg.model,           // 从配置读取，如 "text-embedding-3-small"
    input: text,
    encoding_format: "float",
    dimensions: cfg.dimensions, // 可指定输出维度（text-embedding-3 支持）
  });

  const vector = response.data[0].embedding;

  // 若配置要求归一化
  if (cfg.normalize) {
    return normalizeVector(vector);
  }
  return vector;
}

// ─── Local / Ollama ──────────────────────────────────────────────────
async function getLocalEmbedding(
  text: string,
  cfg: EmbeddingConfig
): Promise<number[]> {
  const baseUrl = env.openaiBaseUrl || "http://localhost:11434";
  const response = await fetch(`${baseUrl}/api/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: cfg.model,         // 如 "nomic-embed-text", "bge-m3"
      prompt: text,
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Local embedding failed: ${response.status} ${response.statusText}`
    );
  }

  const data = (await response.json()) as { embedding: number[] };
  const vector = data.embedding;

  if (cfg.normalize) {
    return normalizeVector(vector);
  }
  return vector;
}

// ─── SiliconFlow ─────────────────────────────────────────────────────
async function getSiliconFlowEmbedding(
  text: string,
  cfg: EmbeddingConfig
): Promise<number[]> {
  const apiKey = env.openaiApiKey; // 复用或单独配置
  const baseUrl = env.openaiBaseUrl || "https://api.siliconflow.cn/v1";

  const response = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,         // 如 "BAAI/bge-m3", "netease-youdao/bce-embedding-base_v1"
      input: text,
      encoding_format: "float",
    }),
  });

  if (!response.ok) {
    throw new Error(
      `SiliconFlow embedding failed: ${response.status} ${response.statusText}`
    );
  }

  const data = (await response.json()) as {
    data: Array<{ embedding: number[] }>;
  };
  const vector = data.data[0].embedding;

  if (cfg.normalize) {
    return normalizeVector(vector);
  }
  return vector;
}

// ─── Jina AI ─────────────────────────────────────────────────────────
async function getJinaEmbedding(
  text: string,
  cfg: EmbeddingConfig
): Promise<number[]> {
  const apiKey = env.openaiApiKey;
  const response = await fetch("https://api.jina.ai/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: cfg.model,         // 如 "jina-embeddings-v3"
      input: [text],
    }),
  });

  if (!response.ok) {
    throw new Error(
      `Jina embedding failed: ${response.status} ${response.statusText}`
    );
  }

  const data = (await response.json()) as {
    data: Array<{ embedding: number[] }>;
  };
  const vector = data.data[0].embedding;

  if (cfg.normalize) {
    return normalizeVector(vector);
  }
  return vector;
}

// ─── Utilities ───────────────────────────────────────────────────────

/** L2 归一化向量（确保余弦相似度计算正确） */
function normalizeVector(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
  if (norm === 0) return v;
  return v.map((x) => x / norm);
}

/**
 * 批量获取 embedding（用于 rerank 候选池）
 */
export async function getBatchEmbeddings(texts: string[]): Promise<number[][]> {
  return Promise.all(texts.map((t) => getEmbedding(t)));
}
