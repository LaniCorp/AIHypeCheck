import { describe, expect, it } from "vitest";
import { compileDenyList, findDenied } from "../src/neutral.ts";
import { rubric } from "../src/rubric.ts";
import { validateReply } from "../src/validate.ts";
import { buildReceipt } from "../src/verify.ts";
import type { ModelReply } from "../src/types.ts";
import { META, TEXT, goodReply } from "./fixtures.ts";

function reply(mutate?: (r: ModelReply) => void): ModelReply {
  const v = validateReply(goodReply());
  if (!v.ok) throw new Error("fixture is invalid");
  mutate?.(v.value);
  return v.value;
}

describe("verification", () => {
  it("keeps verdicts whose quotes are in the text", () => {
    const { receipt } = buildReceipt(TEXT, reply(), rubric, META);
    expect(receipt.claims).toHaveLength(2);
    const [t1, t3] = receipt.claims[0]!.tests;
    expect(t1!.verdict).toBe("Default");
    expect(t1!.tone).toBe("stated");
    expect(t1!.downgraded).toBe(false);
    expect(t3!.verdict).toBe("Partly defined");
    expect(receipt.checks.verdictsDowngraded).toBe(0);
    expect(receipt.checks.quotesNotFound).toBe(0);
  });

  it("downgrades a verdict whose evidence is not in the text", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => {
        r.claims[0]!.tests[0]!.evidence = ["users must opt in from settings"];
        r.claims[0]!.tests[0]!.verdict = "Chosen";
      }),
      rubric,
      META,
    );
    const t = receipt.claims[0]!.tests[0]!;
    expect(t.verdict).toBe("Can't verify");
    expect(t.tone).toBe("unverified");
    expect(t.modelVerdict).toBe("Chosen");
    expect(t.reason).toBe("quote_not_found");
    expect(t.evidence[0]!.found).toBe(false);
    expect(receipt.checks.verdictsDowngraded).toBe(1);
  });

  it("downgrades when only one of several quotes is missing", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => r.claims[0]!.tests[1]!.evidence.push("counted once per person")),
      rubric,
      META,
    );
    expect(receipt.claims[0]!.tests[1]!.verdict).toBe("Can't verify");
  });

  it("downgrades a verdict given with no evidence", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => (r.claims[1]!.tests[0]!.evidence = [])),
      rubric,
      META,
    );
    const t = receipt.claims[1]!.tests[0]!;
    expect(t.verdict).toBe("Can't verify");
    expect(t.reason).toBe("no_evidence");
  });

  it("downgrades a verdict the test does not allow", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => (r.claims[1]!.tests[0]!.verdict = "Suspicious")),
      rubric,
      META,
    );
    const t = receipt.claims[1]!.tests[0]!;
    expect(t.verdict).toBe("Can't verify");
    expect(t.reason).toBe("unknown_verdict");
  });

  it("does not let a verdict from one test be used on another", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => (r.claims[1]!.tests[0]!.verdict = "Reproducible")), // a test 5 verdict on test 3
      rubric,
      META,
    );
    expect(receipt.claims[1]!.tests[0]!.verdict).toBe("Can't verify");
  });

  it('leaves "Can\'t verify" alone and does not count it as a downgrade', () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => {
        r.claims[1]!.tests[0]!.verdict = "can't verify";
        r.claims[1]!.tests[0]!.evidence = [];
      }),
      rubric,
      META,
    );
    const t = receipt.claims[1]!.tests[0]!;
    expect(t.verdict).toBe("Can't verify");
    expect(t.downgraded).toBe(false);
    expect(receipt.checks.verdictsDowngraded).toBe(0);
  });

  it("matches verdict labels regardless of case", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => (r.claims[1]!.tests[0]!.verdict = "undefined")),
      rubric,
      META,
    );
    expect(receipt.claims[1]!.tests[0]!.verdict).toBe("Undefined");
  });

  it("leaves out a claim whose own quote is not in the text", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => (r.claims[1]!.quote = "up 9x since spring")),
      rubric,
      META,
    );
    expect(receipt.claims).toHaveLength(1);
    expect(receipt.checks.claimsDiscarded).toBe(1);
  });

  it("drops a test number the rubric does not have", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => (r.claims[1]!.tests[0]!.test = 9)),
      rubric,
      META,
    );
    expect(receipt.claims[1]!.tests).toHaveLength(0);
  });

  it("stamps the receipt", () => {
    const { receipt } = buildReceipt(TEXT, reply(), rubric, META);
    expect(receipt.stamp).toMatchObject({
      model: "test-model",
      modelSelfReported: true,
      rubricVersion: rubric.version,
      promptVersion: "1",
      createdAt: META.createdAt,
      inputSha256: META.inputSha256,
    });
    expect(receipt.source.sha256).toBe(META.inputSha256);
  });
});

describe("neutral wording", () => {
  const matcher = compileDenyList(rubric.neutral.denyList);

  it.each([
    ["This figure is misleading.", "misleading"],
    ["The company is being deceptive about seats.", "deceptive"],
    ["They are lying about the base.", "lying"],
    ["An inflated number.", "inflated"],
    ["Why did you cherry-pick this benchmark?", "cherry-pick"],
    ["MISLEADING", "misleading"],
  ])("flags %j", (text, word) => {
    expect(findDenied(text, matcher)).toContain(word);
  });

  it.each([
    "The time window is not stated.",
    "What is the base for the 5x figure?",
    "Is a user counted once per account or once per person?",
    "The belief that usage doubled is not sourced.", // contains "lie" inside a word
    "Which clients were included?", // contains "lie" inside a word
    "Is the feature on by default?",
  ])("allows %j", (text) => {
    expect(findDenied(text, matcher)).toEqual([]);
  });

  it("replaces a loaded phrase with the neutral fallback and reports the word", () => {
    const { receipt, deniedWords } = buildReceipt(
      TEXT,
      reply((r) => {
        r.claims[0]!.tests[1]!.missing = ["a misleading definition of user"];
        r.claims[0]!.questions = ["Why is the company being deceptive?", "What counts as a user?"];
      }),
      rubric,
      META,
    );
    const claim = receipt.claims[0]!;
    expect(claim.tests[1]!.missing).toEqual([rubric.neutral.fallbackMissing]);
    expect(claim.questions).toEqual([rubric.neutral.fallbackQuestion, "What counts as a user?"]);
    expect(receipt.checks.wordingReplaced).toBe(2);
    expect(deniedWords).toEqual(["deceptive", "misleading"]);
  });

  it("never prints a denied word in any model-written field", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => {
        for (const c of r.claims) {
          c.questions = ["Is this a scam?", "Is this hype?"];
          for (const t of c.tests) t.missing = ["dishonest framing", "spin"];
        }
      }),
      rubric,
      META,
    );
    const written = receipt.claims.flatMap((c) => [
      ...c.questions,
      ...c.tests.flatMap((t) => [t.verdict, ...t.missing]),
    ]);
    for (const phrase of written) expect(findDenied(phrase, matcher)).toEqual([]);
  });

  it("does not touch a verbatim quote that contains a denied word", () => {
    const text = "Our rivals call this misleading, but usage is up 3x.";
    const v = validateReply({
      claims: [
        {
          quote: "Our rivals call this misleading, but usage is up 3x",
          type: "adoption",
          unit: "x",
          tests: [{ test: 3, verdict: "Undefined", evidence: ["usage is up 3x"], missing: ["base"] }],
          questions: [],
        },
      ],
    });
    if (!v.ok) throw new Error("invalid");
    const { receipt, deniedWords } = buildReceipt(text, v.value, rubric, META);
    expect(receipt.claims[0]!.quote).toContain("misleading");
    expect(deniedWords).toEqual([]);
  });

  it("the fallback sentences and the rubric's own verdicts pass the deny-list", () => {
    const own = [
      rubric.neutral.fallbackMissing,
      rubric.neutral.fallbackQuestion,
      rubric.cannotVerify,
      ...rubric.tests.flatMap((t) => t.verdicts.map((x) => x.label)),
    ];
    for (const phrase of own) expect(findDenied(phrase, matcher)).toEqual([]);
  });
});
