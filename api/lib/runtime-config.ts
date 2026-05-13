import { env } from "./env";
import { getMemoryConfig, getVectorDimensions } from "../config/memory";
import { COLLECTION_NAME } from "./qdrant";

function redact(value: string) {
  if (!value) return "unset";
  if (value.length <= 8) return "***";
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

function trimTrailingSlash(url: string) {
  return url.replace(/\/+$/, "");
}

export function getRuntimeConfigSummary() {
  const cfg = getMemoryConfig();
  return {
    embeddingProvider: cfg.embedding.provider,
    embeddingModel: cfg.embedding.model,
    embeddingBaseUrl: trimTrailingSlash(env.embeddingBaseUrl),
    rerankEnabled: cfg.rerank.enabled,
    rerankProvider: cfg.rerank.provider,
    rerankModel: cfg.rerank.model,
    rerankBaseUrl: trimTrailingSlash(env.rerankBaseUrl),
    llmModel: env.llmModel,
    llmBaseUrl: trimTrailingSlash(env.llmBaseUrl),
    qdrantUrl: trimTrailingSlash(env.qdrantUrl),
    collectionName: COLLECTION_NAME,
    vectorDimensions: getVectorDimensions(),
    dbConfigured: Boolean(env.databaseUrl),
    embeddingKey: redact(env.embeddingApiKey),
    rerankKey: redact(env.rerankApiKey),
    llmKey: redact(env.llmApiKey),
  };
}

export function logRuntimeConfig(prefix: string) {
  const info = getRuntimeConfigSummary();
  const content = [
    `[${prefix}] Runtime config`,
    `embedding: ${info.embeddingProvider}/${info.embeddingModel} @ ${info.embeddingBaseUrl}`,
    `rerank: ${info.rerankEnabled ? "on" : "off"} ${info.rerankProvider}/${info.rerankModel} @ ${info.rerankBaseUrl}`,
    `llm: ${info.llmModel} @ ${info.llmBaseUrl}`,
    `qdrant: ${info.qdrantUrl} collection=${info.collectionName} dim=${info.vectorDimensions}`,
    `dbConfigured=${info.dbConfigured} embeddingKey=${info.embeddingKey} rerankKey=${info.rerankKey} llmKey=${info.llmKey}`,
  ].join("\n");
  console.log(content);
}
