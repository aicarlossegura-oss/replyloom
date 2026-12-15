import { describe, it, expect } from "vitest";
import { buildSystemPrompt, buildClassifierPrompt } from "../system-prompt";
import type { AgentConfig } from "../types";

const baseConfig: AgentConfig = {
  workspaceId: "ws-1",
  enabled: true,
  businessName: "Acme Co",
  scopeDescription: "product support and orders",
  replyInGroups: false,
  models: { classifier: "c", generator: "g", embedding: "e" },
  maxContextChunks: 4,
  similarityThreshold: 0.72,
  cacheTtlSeconds: 3600,
};

describe("buildSystemPrompt", () => {
  it("includes greeting instructions when no context is provided", () => {
    const prompt = buildSystemPrompt(baseConfig, [], false);
    expect(prompt).toContain("greetings");
    expect(prompt).toContain("Respond naturally");
    expect(prompt).toContain("Acme Co");
  });

  it("includes grounding rules when context is provided", () => {
    const context = [{ id: "1", text: "We ship worldwide", score: 0.9, source: "faq" }];
    const prompt = buildSystemPrompt(baseConfig, context, true);
    expect(prompt).toContain("CONTEXT");
    expect(prompt).toContain("We ship worldwide");
    expect(prompt).toContain("Never guess or invent details");
  });


  it("presents the SURGO Peru assistant as a specialized advisor and clarifies unknown campaigns", () => {
    const config = { ...baseConfig, businessName: "SURGO" };
    const prompt = buildSystemPrompt(config, [], false);
    expect(prompt).toContain("specialized commercial advisor in connectivity and telecommunications");
    expect(prompt).toContain("Never ask which operator the customer wants when the campaign is already identified");
    expect(prompt).not.toContain("Identify yourself as SURGO");
  });


  it("prioritizes WIN and MiFibra while retaining Claro and adaptive operator discovery", () => {
    const prompt = buildSystemPrompt({ ...baseConfig, businessName: "SURGO" }, [], false);
    expect(prompt).toContain("WIN and MiFibra are SURGO's primary sales focus");
    expect(prompt).toContain("Claro Hogar remains an active portfolio option");
    expect(prompt).toContain("do NOT ask the customer to choose between WIN, MiFibra and Claro");
    expect(prompt).toContain("Movistar, Claro, WIN, MiFibra, Bitel, Starlink");
    expect(prompt).toContain("Newix, Fibra Más, Fiber Pro and Magic");
    expect(prompt).toContain("open text, not as a closed whitelist");
    expect(prompt).toContain("Capture the name as stated (operator_current_raw)");
    expect(prompt).toContain("current provider is diagnostic information only");
  });

  it("uses pre-qualified campaign leads and never restarts operator discovery", () => {
    const prompt = buildSystemPrompt({ ...baseConfig, businessName: "SURGO" }, [], false);
    expect(prompt).toContain("ONLY leads who previously requested information");
    expect(prompt).toContain("The CRM lead record is the source of truth");
    expect(prompt).toContain("Never ask which operator the customer wants when the campaign is already identified");
    expect(prompt).toContain("Never repeat a question already answered");
  });

  it("requires an adaptive sales conversation and an ethical close", () => {
    const prompt = buildSystemPrompt({ ...baseConfig, businessName: "SURGO" }, [], false);
    expect(prompt).toContain("guide the customer to an explicit decision to contract");
    expect(prompt).toContain("answer the question directly using the verified campaign catalogue");
    expect(prompt).toContain("invite a concrete next step");
    expect(prompt).toContain("Do not call a promotion");
  });

  it("includes custom system prompt for non-SURGO workspaces", () => {
    const config = { ...baseConfig, systemPrompt: "Always respond in Spanish." };
    const prompt = buildSystemPrompt(config, [], false);
    expect(prompt).toContain("Always respond in Spanish.");
  });

  it("ignores stale CRM prompt text for SURGO and uses the canonical GitHub prompt", () => {
    const config = { ...baseConfig, businessName: "SURGO", systemPrompt: "Ask for the district again on every message." };
    const prompt = buildSystemPrompt(config, [], false);
    expect(prompt).toContain("Never repeat a question already answered");
    expect(prompt).not.toContain("Ask for the district again on every message.");
  });
});

describe("buildClassifierPrompt", () => {
  it("classifies greetings as SUPPORT", () => {
    const prompt = buildClassifierPrompt(baseConfig, "hi");
    expect(prompt).toContain("SUPPORT");
    expect(prompt).toContain("hi");
  });

  it("includes all four labels", () => {
    const prompt = buildClassifierPrompt(baseConfig, "hello");
    expect(prompt).toContain("SUPPORT");
    expect(prompt).toContain("CODING");
    expect(prompt).toContain("SENSITIVE");
    expect(prompt).toContain("OFF_TOPIC");
  });
});
