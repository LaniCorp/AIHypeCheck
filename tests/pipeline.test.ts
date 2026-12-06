import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { receiptToMarkdown } from "../src/markdown.ts";
import { makeReceipt, toLibraryEntry } from "../src/pipeline.ts";
import { fillPrompt, rewordPrompt } from "../src/prompt.ts";
import { rubric } from "../src/rubric.ts";
import { TEXT, goodReply } from "./fixtures.ts";

const template = readFileSync(new URL("../prompts/check.v2.md", import.meta.url), "utf8");

// The "provider call" in these tests is a canned reply: the string a chat
// model would have sent back. No test talks to a model.
const mockedModelReply = "```json\n" + JSON.stringify(goodReply(), null, 2) + "\n```";
const info = { title: "Brightwell AI ships Lumen 2", url: "", capturedAt: "", model: "mock", via: "test" };

describe("prompt", () => {
  const prompt = fillPrompt(template, rubric, TEXT);

  it("contains the announcement and every test with its verdicts", () => {
    expect(prompt).toContain("50 million weekly users");
    for (const t of rubric.tests) {
      expect(prompt).toContain(`Test ${t.id}. ${t.name}`);
      for (const v of t.verdicts) expect(prompt).toContain(`"${v.label}"`);
    }
    expect(prompt).toContain(`"${rubric.cannotVerify}"`);
  });

  it("has no unfilled placeholders and no maintainer comment", () => {
    expect(prompt).not.toMatch(/\{\{[A-Z_]+\}\}/);
    expect(prompt.startsWith("<!--")).toBe(false);
  });

  it("does not expand $ sequences from the announcement", () => {
    expect(fillPrompt(template, rubric, "Revenue was $& and $1 million")).toContain(
      "Revenue was $& and $1 million",
    );
  });

  it("builds a follow-up that names the words", () => {
    expect(rewordPrompt(["hype", "spin"])).toContain('"hype", "spin"');
  });
});

describe("end to end with a mocked model reply", () => {
  it("makes a receipt", async () => {
    const r = await makeReceipt(TEXT, mockedModelReply, info);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.receipt.claims).toHaveLength(2);
    expect(r.receipt.stamp.inputSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.receipt.stamp.rubricVersion).toBe(rubric.version);
    expect(r.receipt.stamp.model).toBe("mock");
    expect(Number.isNaN(Date.parse(r.receipt.stamp.createdAt))).toBe(false);
  });

  it("reports a reply that is not JSON", async () => {
    const r = await makeReceipt(TEXT, "Sorry, I can't do that.", info);
    expect(r.ok).toBe(false);
  });

  it("reports a reply with the wrong shape", async () => {
    const r = await makeReceipt(TEXT, '{"claims": "none"}', info);
    expect(r.ok).toBe(false);
  });

  it("refuses to run without announcement text", async () => {
    const r = await makeReceipt("   ", mockedModelReply, info);
    expect(r.ok).toBe(false);
  });

  it("exports Markdown with the claims, verdicts and stamp", async () => {
    const r = await makeReceipt(TEXT, mockedModelReply, info);
    if (!r.ok) throw new Error("expected a receipt");
    const md = receiptToMarkdown(r.receipt);
    expect(md).toContain('"50 million weekly users"');
    expect(md).toContain("**Chosen or default?** Default");
    expect(md).toContain("Not stated: base for the 4x figure");
    expect(md).toContain(r.receipt.stamp.inputSha256);
    expect(md).toContain("self-reported");
  });

  it("packages a library file without the text unless asked", async () => {
    const r = await makeReceipt(TEXT, mockedModelReply, info);
    if (!r.ok) throw new Error("expected a receipt");
    const bare = toLibraryEntry(r.receipt, r.replyJson, { fictional: false });
    expect(bare.text).toBeUndefined();
    expect(bare.id).toBe("brightwell-ai-ships-lumen-2--mock");
    const full = toLibraryEntry(r.receipt, r.replyJson, { fictional: true, text: TEXT });
    expect(full.text).toBe(TEXT);
  });
});
