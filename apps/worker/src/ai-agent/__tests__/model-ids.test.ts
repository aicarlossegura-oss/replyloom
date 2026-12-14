import { describe, expect, it } from "vitest";
import { normalizeModelId, normalizeClassifierModelId, ACTIVE_GENERATOR_MODEL } from "../config";

describe("normalizeModelId", () => {
  it("maps deprecated Llama 3.1 model ids to the active support-agent model", () => {
    expect(normalizeModelId("@cf/meta/infire-llama-3.1-8b-instruct")).toBe(
      ACTIVE_GENERATOR_MODEL
    );
    expect(normalizeModelId("@cf/meta/llama-3.1-8b-instruct")).toBe(
      ACTIVE_GENERATOR_MODEL
    );
  });

  it("leaves active and unrelated model ids unchanged", () => {
    expect(normalizeModelId("@cf/meta/llama-3.2-3b-instruct")).toBe(
      "@cf/meta/llama-3.2-3b-instruct"
    );
    expect(normalizeClassifierModelId("@cf/meta/llama-3.2-3b-instruct")).toBe("llama-3.1-8b-instant");
    expect(normalizeClassifierModelId("llama-3.1-8b-instant")).toBe("llama-3.1-8b-instant");
  });
});
