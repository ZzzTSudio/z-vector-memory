import { describe, expect, it } from "vitest";
import {
  getMemoryConfig,
  patchMemoryConfig,
  scoreToCat,
} from "./memory";

describe("memory config defaults", () => {
  it("uses siliconflow + BAAI defaults", () => {
    const cfg = getMemoryConfig();
    expect(cfg.embedding.provider).toBe("siliconflow");
    expect(cfg.embedding.model).toBe("BAAI/bge-m3");
    expect(cfg.embedding.dimensions).toBe(1024);
    expect(cfg.rerank.enabled).toBe(true);
    expect(cfg.rerank.provider).toBe("siliconflow");
    expect(cfg.rerank.model).toBe("BAAI/bge-reranker-v2-m3");
  });

  it("supports partial patch updates", () => {
    const before = getMemoryConfig();
    patchMemoryConfig({
      retrieval: { layers: { deep: { threshold: 0.35 } } },
      scoring: { recallBoost: 9 },
    });
    const after = getMemoryConfig();
    expect(after.retrieval.layers.deep.threshold).toBe(0.35);
    expect(after.scoring.recallBoost).toBe(9);
    expect(after.retrieval.layers.middle.threshold).toBe(
      before.retrieval.layers.middle.threshold
    );
  });
});

describe("score to category", () => {
  it("maps score to deep/middle/shallow with thresholds", () => {
    expect(scoreToCat(80)).toBe("deep");
    expect(scoreToCat(55)).toBe("middle");
    expect(scoreToCat(20)).toBe("shallow");
  });
});
