import { QdrantClient } from "@qdrant/js-client-rest";
import { env } from "./env";
import { getVectorDimensions } from "../config/memory";

const qdrantClient = new QdrantClient({
  url: env.qdrantUrl,
  apiKey: env.qdrantApiKey || undefined,
});

export const COLLECTION_NAME = "agent_memories";

/**
 * Initialize Qdrant collection for agent memories
 * Creates collection with proper configuration if not exists
 */
export async function initQdrantCollection() {
  try {
    const collections = await qdrantClient.getCollections();
    const exists = collections.collections.some(
      (c) => c.name === COLLECTION_NAME
    );

    if (!exists) {
      await qdrantClient.createCollection(COLLECTION_NAME, {
        vectors: {
          size: getVectorDimensions(),
          distance: "Cosine",
        },
        optimizers_config: {
          default_segment_number: 2,
        },
        replication_factor: 1,
      });

      // Create payload indexes for efficient filtering
      await qdrantClient.createPayloadIndex(COLLECTION_NAME, {
        field_name: "agent_id",
        field_schema: "keyword",
      });
      await qdrantClient.createPayloadIndex(COLLECTION_NAME, {
        field_name: "memory_cat",
        field_schema: "keyword",
      });
      await qdrantClient.createPayloadIndex(COLLECTION_NAME, {
        field_name: "memory_coef",
        field_schema: "integer",
      });

      console.log("[Qdrant] Collection 'agent_memories' created successfully");
    } else {
      const info = await qdrantClient.getCollection(COLLECTION_NAME);
      const actualSize = typeof info.config?.params?.vectors === "object"
        && "size" in info.config.params.vectors
        ? info.config.params.vectors.size
        : undefined;
      const expectedSize = getVectorDimensions();
      if (actualSize !== undefined && actualSize !== expectedSize) {
        throw new Error(
          `Qdrant collection vector size mismatch: expected=${expectedSize}, actual=${actualSize}. ` +
            "Please recreate collection 'agent_memories' or align embedding dimensions."
        );
      }
      console.log(
        `[Qdrant] Collection '${COLLECTION_NAME}' already exists (vector size: ${actualSize ?? "unknown"})`
      );
    }
  } catch (error) {
    console.error("[Qdrant] Failed to initialize collection:", error);
    throw error;
  }
}

/**
 * Upsert a memory vector into Qdrant
 */
export async function upsertMemoryVector(
  id: string,
  vector: number[],
  payload: {
    agent_id: string;
    memory_cat: string;
    memory_coef: number;
    memory_mysql_id: number;
    core_summary: string;
  }
) {
  return qdrantClient.upsert(COLLECTION_NAME, {
    points: [
      {
        id,
        vector,
        payload,
      },
    ],
  });
}

/**
 * Search memories with category filter
 */
export async function searchMemoriesByCat(
  agentId: string,
  vector: number[],
  memoryCat: string,
  limit: number,
  scoreThreshold?: number
) {
  return qdrantClient.search(COLLECTION_NAME, {
    vector,
    limit,
    score_threshold: scoreThreshold ?? 0.0,
    filter: {
      must: [
        { key: "agent_id", match: { value: agentId } },
        { key: "memory_cat", match: { value: memoryCat } },
      ],
    },
    with_payload: true,
    with_vector: false,
  });
}

/**
 * Search all memories for an agent (no category filter)
 */
export async function searchAllMemories(
  agentId: string,
  vector: number[],
  limit: number,
  scoreThreshold?: number
) {
  return qdrantClient.search(COLLECTION_NAME, {
    vector,
    limit,
    score_threshold: scoreThreshold ?? 0.0,
    filter: {
      must: [{ key: "agent_id", match: { value: agentId } }],
    },
    with_payload: true,
    with_vector: false,
  });
}

/**
 * Find similar memory vectors (for merge detection)
 */
export async function findSimilarVector(
  agentId: string,
  vector: number[],
  threshold: number = 0.85
) {
  const results = await qdrantClient.search(COLLECTION_NAME, {
    vector,
    limit: 1,
    score_threshold: threshold,
    filter: {
      must: [{ key: "agent_id", match: { value: agentId } }],
    },
    with_payload: true,
    with_vector: false,
  });
  return results.length > 0 ? results[0] : null;
}

/**
 * Update memory category and coefficient in Qdrant
 */
export async function updateMemoryMeta(
  qdrantId: string,
  updates: { memory_cat?: string; memory_coef?: number }
) {
  return qdrantClient.setPayload(COLLECTION_NAME, {
    points: [qdrantId],
    payload: updates,
  });
}

/**
 * Delete a memory vector from Qdrant
 */
export async function deleteMemoryVector(qdrantId: string) {
  return qdrantClient.delete(COLLECTION_NAME, {
    points: [qdrantId],
  });
}

/**
 * Get memory statistics for an agent
 */
export async function getAgentMemoryStats(agentId: string) {
  const result = await qdrantClient.scroll(COLLECTION_NAME, {
    filter: {
      must: [{ key: "agent_id", match: { value: agentId } }],
    },
    limit: 10000,
    with_payload: true,
    with_vector: false,
  });

  const stats = {
    total: result.points.length,
    deep: 0,
    middle: 0,
    shallow: 0,
    avgCoef: 0,
  };

  let totalCoef = 0;
  for (const point of result.points) {
    const cat = point.payload?.memory_cat as string;
    const coef = point.payload?.memory_coef as number;
    if (cat === "deep") stats.deep++;
    else if (cat === "middle") stats.middle++;
    else if (cat === "shallow") stats.shallow++;
    totalCoef += coef;
  }

  stats.avgCoef = stats.total > 0 ? Math.round(totalCoef / stats.total) : 0;
  return stats;
}

export { qdrantClient };
