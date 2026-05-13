/**
 * Rerank 服务
 * 对检索结果做二次精排，提升相关性
 * 从配置文件读取模型信息
 */
import { env } from "./env";
import { getMemoryConfig } from "../config/memory";
import { fetchJsonWithRetry } from "./http";

export interface RerankCandidate {
  id: number;
  text: string;
  score: number; // 初排分数 (qdrant score)
}

export interface RerankResult {
  id: number;
  relevanceScore: number; // rerank 后的分数 0-1
}

/**
 * 对候选列表做重排序
 * @param query 查询文本
 * @param candidates 候选记忆列表
 * @returns 按 relevanceScore 降序排列的结果
 */
export async function rerankMemories(
  query: string,
  candidates: RerankCandidate[]
): Promise<RerankResult[]> {
  const cfg = getMemoryConfig().rerank;

  if (!cfg.enabled) {
    // 未启用 rerank，直接返回初排分数归一化后的结果
    return candidates.map((c) => ({
      id: c.id,
      relevanceScore: c.score,
    }));
  }

  switch (cfg.provider) {
    case "cohere":
      return cohereRerank(query, candidates, cfg.model);
    case "openai":
      return openaiRerank(query, candidates, cfg.model);
    case "siliconflow":
      return siliconFlowRerank(query, candidates, cfg.model);
    case "jina":
      return jinaRerank(query, candidates, cfg.model);
    default:
      // 未知 provider，fallback
      return candidates.map((c) => ({
        id: c.id,
        relevanceScore: c.score,
      }));
  }
}

// ─── Cohere Rerank ───────────────────────────────────────────────────
async function cohereRerank(
  query: string,
  candidates: RerankCandidate[],
  model: string
): Promise<RerankResult[]> {
  const apiKey = env.rerankApiKey;
  if (!apiKey) {
    throw new Error("Rerank API key not configured");
  }

  const data = await fetchJsonWithRetry<{
    results: Array<{ index: number; relevance_score: number }>;
  }>(
    "https://api.cohere.com/v2/rerank",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        query,
        documents: candidates.map((c) => c.text),
        top_n: candidates.length,
      }),
    },
    { timeoutMs: 15000, retries: 2 }
  );

  return data.results.map((r) => ({
    id: candidates[r.index].id,
    relevanceScore: r.relevance_score,
  }));
}

// ─── OpenAI Rerank (使用 GPT 打分) ──────────────────────────────────
async function openaiRerank(
  query: string,
  candidates: RerankCandidate[],
  model: string
): Promise<RerankResult[]> {
  // 使用 LLM 为每个候选打分
  if (!env.rerankApiKey) {
    throw new Error("Rerank API key not configured");
  }
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({
    apiKey: env.rerankApiKey,
    baseURL: env.rerankBaseUrl,
  });

  const scores = await Promise.all(
    candidates.map(async (c) => {
      try {
        const completion = await client.chat.completions.create({
          model,
          messages: [
            {
              role: "system",
              content:
                "Rate the relevance of the document to the query on a scale of 0.0 to 1.0. Respond with ONLY a number.",
            },
            {
              role: "user",
              content: `Query: ${query}\n\nDocument: ${c.text}`,
            },
          ],
          temperature: 0,
          max_tokens: 10,
        });
        const score = parseFloat(
          completion.choices[0].message.content || "0"
        );
        return { id: c.id, relevanceScore: isNaN(score) ? 0 : score };
      } catch {
        return { id: c.id, relevanceScore: c.score };
      }
    })
  );

  return scores.sort((a, b) => b.relevanceScore - a.relevanceScore);
}

// ─── SiliconFlow Rerank ──────────────────────────────────────────────
async function siliconFlowRerank(
  query: string,
  candidates: RerankCandidate[],
  model: string
): Promise<RerankResult[]> {
  const apiKey = env.rerankApiKey;
  const baseUrl = env.rerankBaseUrl || "https://api.siliconflow.cn/v1";
  if (!apiKey) {
    throw new Error("Rerank API key not configured");
  }

  const data = await fetchJsonWithRetry<{
    results: Array<{ index: number; relevance_score: number }>;
  }>(
    `${baseUrl}/rerank`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        query,
        documents: candidates.map((c) => ({ text: c.text })),
        top_n: candidates.length,
      }),
    },
    { timeoutMs: 15000, retries: 2 }
  );

  return data.results
    .map((r) => ({
      id: candidates[r.index].id,
      relevanceScore: r.relevance_score,
    }))
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
}

// ─── Jina Rerank ─────────────────────────────────────────────────────
async function jinaRerank(
  query: string,
  candidates: RerankCandidate[],
  model: string
): Promise<RerankResult[]> {
  const apiKey = env.rerankApiKey;
  if (!apiKey) {
    throw new Error("Rerank API key not configured");
  }

  const data = await fetchJsonWithRetry<{
    results: Array<{ index: number; relevance_score: number }>;
  }>(
    "https://api.jina.ai/v1/rerank",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        query,
        documents: candidates.map((c) => c.text),
        top_n: candidates.length,
      }),
    },
    { timeoutMs: 15000, retries: 2 }
  );

  return data.results
    .map((r) => ({
      id: candidates[r.index].id,
      relevanceScore: r.relevance_score,
    }))
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
}
