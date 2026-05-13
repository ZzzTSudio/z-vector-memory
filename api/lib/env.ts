import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? "";
}

function optional(name: string): string {
  return process.env[name] ?? "";
}

export const env = {
  appId: required("APP_ID"),
  appSecret: required("APP_SECRET"),
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: required("DATABASE_URL"),
  qdrantUrl: optional("QDRANT_URL") || "http://localhost:6333",
  qdrantApiKey: optional("QDRANT_API_KEY"),

  // Shared OpenAI-compatible defaults
  openaiApiKey: optional("OPENAI_API_KEY"),
  openaiBaseUrl: optional("OPENAI_BASE_URL") || "https://api.openai.com/v1",

  // Embedding credentials/endpoints (fallback to shared OPENAI_*)
  embeddingApiKey: optional("EMBEDDING_API_KEY") || optional("OPENAI_API_KEY"),
  embeddingBaseUrl:
    optional("EMBEDDING_BASE_URL") ||
    optional("OPENAI_BASE_URL") ||
    "https://api.openai.com/v1",

  // Rerank credentials/endpoints (fallback to shared OPENAI_*)
  rerankApiKey:
    optional("RERANK_API_KEY") ||
    optional("EMBEDDING_API_KEY") ||
    optional("OPENAI_API_KEY"),
  rerankBaseUrl:
    optional("RERANK_BASE_URL") ||
    optional("EMBEDDING_BASE_URL") ||
    optional("OPENAI_BASE_URL") ||
    "https://api.openai.com/v1",

  // LLM refinement/merge (fallback to shared OPENAI_*)
  llmApiKey: optional("LLM_API_KEY") || optional("OPENAI_API_KEY"),
  llmBaseUrl:
    optional("LLM_BASE_URL") ||
    optional("OPENAI_BASE_URL") ||
    "https://api.openai.com/v1",
  llmModel: optional("LLM_MODEL") || "gpt-4o-mini",
};
