import OpenAI from "openai";
import { env } from "./env";

let _llmClient: OpenAI | null = null;
function getLlmClient() {
  if (!env.llmApiKey) return null;
  if (!_llmClient) {
    _llmClient = new OpenAI({
      apiKey: env.llmApiKey,
      baseURL: env.llmBaseUrl,
    });
  }
  return _llmClient;
}

/**
 * Generate text embedding using OpenAI
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const client = getLlmClient();
  if (!client) {
    throw new Error("LLM API key not configured");
  }

  const response = await client.embeddings.create({
    model: "text-embedding-3-small",
    input: text,
    encoding_format: "float",
  });

  return response.data[0].embedding;
}

/**
 * Refine raw text into core memory points using LLM
 */
export async function refineCoreContent(
  rawText: string
): Promise<{ corePoints: string[]; summary: string }> {
  const client = getLlmClient();
  if (!client) {
    // Fallback: use simple sentence splitting if no API key
    const sentences = rawText
      .split(/[。！？.!?]/)
      .filter((s) => s.trim().length > 10)
      .slice(0, 5);
    return {
      corePoints: sentences.length > 0 ? sentences : [rawText.slice(0, 200)],
      summary: rawText.slice(0, 300),
    };
  }

  try {
    const response = await client.chat.completions.create({
      model: env.llmModel,
      messages: [
        {
          role: "system",
          content: `You are a memory refinement expert for AI agents. 
Your task is to extract core knowledge points from the given text.
Rules:
1. Distill into 1-3 concise core memory points (max 100 chars each)
2. Each point must be self-contained and preserve key entities
3. Also provide a one-sentence summary
4. Output in JSON format: {"corePoints": ["point1", "point2"], "summary": "brief summary"}
5. Respond in the same language as the input text`,
        },
        {
          role: "user",
          content: rawText,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    });

    try {
      const result = JSON.parse(response.choices[0].message.content || "{}");
      return {
        corePoints: result.corePoints || [rawText.slice(0, 200)],
        summary: result.summary || rawText.slice(0, 300),
      };
    } catch {
      return {
        corePoints: [rawText.slice(0, 200)],
        summary: rawText.slice(0, 300),
      };
    }
  } catch {
    const sentences = rawText
      .split(/[。！？.!?]/)
      .filter((s) => s.trim().length > 10)
      .slice(0, 5);
    return {
      corePoints: sentences.length > 0 ? sentences : [rawText.slice(0, 200)],
      summary: rawText.slice(0, 300),
    };
  }
}

/**
 * Expand existing memory with new knowledge
 */
export async function expandMemory(
  existingCore: string,
  existingFull: string,
  newContent: string
): Promise<{ newCore: string; newFull: string }> {
  const client = getLlmClient();
  if (!client) {
    // Fallback: simple concatenation
    return {
      newCore: existingCore + "; " + newContent.slice(0, 100),
      newFull: existingFull + "\n\n[Extended with]:\n" + newContent,
    };
  }

  try {
    const response = await client.chat.completions.create({
      model: env.llmModel,
      messages: [
        {
          role: "system",
          content: `You are a memory expansion expert. Merge new knowledge into existing memory seamlessly.
Rules:
1. Preserve all existing information
2. Integrate new knowledge naturally, removing redundancy
3. Output JSON: {"newCore": "updated core (concise)", "newFull": "updated full text"}
4. Respond in the same language as the input`,
        },
        {
          role: "user",
          content: `Existing core: ${existingCore}\n\nExisting full text: ${existingFull}\n\nNew content to integrate: ${newContent}`,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    });

    try {
      const result = JSON.parse(response.choices[0].message.content || "{}");
      return {
        newCore: result.newCore || existingCore,
        newFull: result.newFull || existingFull + "\n" + newContent,
      };
    } catch {
      return {
        newCore: existingCore + "; " + newContent.slice(0, 100),
        newFull: existingFull + "\n\n[Extended with]:\n" + newContent,
      };
    }
  } catch {
    return {
      newCore: existingCore + "; " + newContent.slice(0, 100),
      newFull: existingFull + "\n\n[Extended with]:\n" + newContent,
    };
  }
}

/**
 * Check if a new memory is similar enough to merge with existing
 */
export async function shouldMergeMemories(
  existingCore: string,
  newContent: string
): Promise<{ shouldMerge: boolean; reason: string }> {
  const client = getLlmClient();
  if (!client) {
    return { shouldMerge: false, reason: "No API key for semantic check" };
  }

  try {
    const response = await client.chat.completions.create({
      model: env.llmModel,
      messages: [
        {
          role: "system",
          content: `Determine if the new content should be merged with the existing memory.
Consider: Are they about the same topic/entity? Would combining them create a richer memory?
Output JSON: {"shouldMerge": true/false, "reason": "brief explanation"}`,
        },
        {
          role: "user",
          content: `Existing memory: ${existingCore}\n\nNew content: ${newContent}`,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.2,
    });

    try {
      const result = JSON.parse(response.choices[0].message.content || "{}");
      return {
        shouldMerge: result.shouldMerge ?? false,
        reason: result.reason || "",
      };
    } catch {
      return { shouldMerge: false, reason: "Parse error" };
    }
  } catch {
    return { shouldMerge: false, reason: "LLM request failed" };
  }
}
