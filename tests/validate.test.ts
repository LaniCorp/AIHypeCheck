import { describe, expect, it } from "vitest";
import { extractJson } from "../src/parse.ts";
import { validateReply } from "../src/validate.ts";
import { goodReply } from "./fixtures.ts";

describe("finding the JSON in a chat reply", () => {
  const json = JSON.stringify(goodReply());

  it("accepts bare JSON", () => {
    expect(extractJson(json).ok).toBe(true);
  });

  it("accepts JSON in a code fence", () => {
    expect(extractJson("```json\n" + json + "\n```").ok).toBe(true);
  });

  it("accepts JSON with a sentence before and after", () => {
    expect(extractJson(`Here is the receipt:\n${json}\nLet me know if you need more.`).ok).toBe(true);
  });

  it("reports a cut-off reply", () => {
    const r = extractJson(json.slice(0, json.length - 40) + "}");
    expect(r.ok).toBe(false);
  });

  it("reports a reply with no JSON", () => {
    const r = extractJson("I can't help with that.");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("No JSON object");
  });

  it("reports an empty reply", () => {
    expect(extractJson("  ").ok).toBe(false);
  });
});

describe("schema validation", () => {
  it("accepts a well-formed reply", () => {
    const r = validateReply(goodReply());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.claims).toHaveLength(2);
  });

  it("accepts an empty claims list", () => {
    expect(validateReply({ claims: [] }).ok).toBe(true);
  });

  it("rejects a reply that is not an object", () => {
    expect(validateReply([1, 2]).ok).toBe(false);
    expect(validateReply("text").ok).toBe(false);
    expect(validateReply(null).ok).toBe(false);
  });

  it("rejects a reply without a claims list", () => {
    expect(validateReply({ results: [] }).ok).toBe(false);
  });

  it("rejects an unknown claim type and names the path", () => {
    const r = validateReply({
      claims: [{ quote: "x", type: "marketing", unit: "", tests: [], questions: [] }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain("claims[0].type");
  });

  it("rejects a missing quote", () => {
    const r = validateReply({ claims: [{ type: "other", tests: [], questions: [] }] });
    expect(r.ok).toBe(false);
  });

  it("rejects a test without an evidence list", () => {
    const r = validateReply({
      claims: [
        { quote: "x", type: "other", unit: "", tests: [{ test: 3, verdict: "Defined" }], questions: [] },
      ],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("evidence");
  });

  it("rejects a test number that is not a whole number", () => {
    const r = validateReply({
      claims: [
        {
          quote: "x",
          type: "other",
          unit: "",
          tests: [{ test: "three", verdict: "Defined", evidence: [] }],
          questions: [],
        },
      ],
    });
    expect(r.ok).toBe(false);
  });

  it("rejects evidence that is not text", () => {
    const r = validateReply({
      claims: [
        {
          quote: "x",
          type: "other",
          unit: "",
          tests: [{ test: 3, verdict: "Defined", evidence: [42] }],
          questions: [],
        },
      ],
    });
    expect(r.ok).toBe(false);
  });

  it("keeps at most three questions", () => {
    const r = validateReply({
      claims: [
        { quote: "x", type: "other", unit: "", tests: [], questions: ["a?", "b?", "c?", "d?", "e?"] },
      ],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.claims[0]?.questions).toEqual(["a?", "b?", "c?"]);
  });

  it("treats a missing unit and missing list as empty", () => {
    const r = validateReply({
      claims: [
        { quote: "x", type: "other", tests: [{ test: 2, verdict: "New", evidence: ["x"] }] },
      ],
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.claims[0]?.unit).toBe("");
      expect(r.value.claims[0]?.tests[0]?.missing).toEqual([]);
    }
  });
});
