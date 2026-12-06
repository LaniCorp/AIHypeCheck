// Checks every file in /library. This is the gate a contributed result has
// to pass: a pull request that adds a file runs these tests.

import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inputHash } from "../src/hash.ts";
import { compileDenyList, findDenied } from "../src/neutral.ts";
import { rubric } from "../src/rubric.ts";
import { validateReply } from "../src/validate.ts";
import { buildReceipt } from "../src/verify.ts";
import { SOURCE_KINDS } from "../src/types.ts";
import type { LibraryEntry } from "../src/types.ts";

/** Real announcements are stored as short quotes, never long passages. */
const MAX_QUOTE_CHARS = 300;

const dir = new URL("../library/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const matcher = compileDenyList(rubric.neutral.denyList);

describe("library", () => {
  it("has at least one run", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  describe.each(files)("%s", (file) => {
    const entry = JSON.parse(readFileSync(new URL(file, dir), "utf8")) as LibraryEntry;
    const receipt = entry.receipt;

    it("has the expected format and a file name that matches its id", () => {
      expect(entry.format).toBe("ai-hype-check-library/1");
      expect(receipt.format).toBe("ai-hype-check/1");
      expect(file).toBe(`${entry.id}.json`);
      expect(receipt.stamp.inputSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(receipt.source.title.length).toBeGreaterThan(0);
      expect(receipt.stamp.model.length).toBeGreaterThan(0);
    });

    it("carries a reply with the right shape", () => {
      expect(validateReply(entry.reply).ok).toBe(true);
    });

    it("uses only verdicts from the rubric", () => {
      for (const c of receipt.claims) {
        for (const t of c.tests) {
          const def = rubric.tests.find((d) => d.id === t.test);
          expect(def, `test ${t.test}`).toBeDefined();
          const allowed = [...(def?.verdicts.map((v) => v.label) ?? []), rubric.cannotVerify];
          expect(allowed).toContain(t.verdict);
        }
      }
    });

    it("uses neutral wording", () => {
      for (const c of receipt.claims) {
        for (const phrase of [...c.questions, ...c.tests.flatMap((t) => t.missing)]) {
          expect(findDenied(phrase, matcher), phrase).toEqual([]);
        }
      }
    });

    it("has a source link, or is marked fictional, or includes its text", () => {
      const hasLink = /^https?:\/\//.test(receipt.source.url);
      expect(hasLink || entry.fictional || entry.text !== undefined).toBe(true);
    });

    it("is made up and carries its text if it is a reference example", () => {
      if (entry.reference) {
        expect(entry.fictional).toBe(true);
        expect(entry.text).toBeDefined();
      }
    });

    it("says who published it, and links to it unless it is fictional", () => {
      expect(receipt.source.publisher.length).toBeGreaterThan(0);
      if (receipt.source.kind) expect(SOURCE_KINDS).toContain(receipt.source.kind);
      if (!entry.fictional) expect(receipt.source.url).toMatch(/^https?:\/\//);
    });

    it("says where in the text each quote is", () => {
      const n = receipt.source.paragraphCount;
      const inRange = (p: [number, number] | undefined): void => {
        expect(p).toBeDefined();
        if (!p) return;
        expect(p[0]).toBeGreaterThanOrEqual(1);
        expect(p[1]).toBeGreaterThanOrEqual(p[0]);
        expect(p[1]).toBeLessThanOrEqual(n);
      };
      for (const c of receipt.claims) {
        inRange(c.paragraphs);
        for (const t of c.tests) for (const e of t.evidence) if (e.found) inRange(e.paragraphs);
      }
    });

    if (entry.text !== undefined) {
      const text = entry.text;
      it("has a hash that matches its text", async () => {
        expect(await inputHash(text)).toBe(receipt.stamp.inputSha256);
      });

      it("has a receipt that the checks reproduce from its text and reply", () => {
        const valid = validateReply(entry.reply);
        if (!valid.ok) throw new Error("reply is invalid");
        const rebuilt = buildReceipt(text, valid.value, rubric, {
          publisher: receipt.source.publisher,
          product: receipt.source.product,
          kind: receipt.source.kind,
          publishedAt: receipt.source.publishedAt,
          title: receipt.source.title,
          url: receipt.source.url,
          capturedAt: receipt.source.capturedAt,
          model: receipt.stamp.model,
          via: receipt.stamp.via,
          promptVersion: receipt.stamp.promptVersion,
          createdAt: receipt.stamp.createdAt,
          inputSha256: receipt.stamp.inputSha256,
          tool: receipt.stamp.tool,
        }).receipt;
        expect(rebuilt).toEqual(receipt);
      });
    } else {
      it("keeps quotes short, since the full text is not stored", () => {
        expect(entry.fictional).toBe(false);
        for (const c of receipt.claims) {
          expect(c.quote.length).toBeLessThanOrEqual(MAX_QUOTE_CHARS);
          for (const t of c.tests) {
            for (const e of t.evidence) expect(e.quote.length).toBeLessThanOrEqual(MAX_QUOTE_CHARS);
          }
        }
      });
    }
  });
});
