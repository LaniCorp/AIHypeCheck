// Checks that a parsed reply has the shape the prompt asks for. Written by
// hand so the tool has no runtime dependencies. Types are strict; counts are
// lenient (a fourth question is dropped, not treated as an error).

import { CLAIM_TYPES } from "./types.ts";
import type { ClaimType, ModelClaim, ModelReply, ModelTest } from "./types.ts";

export const MAX_QUESTIONS = 3;

export type ValidationResult =
  | { ok: true; value: ModelReply }
  | { ok: false; errors: string[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function stringList(
  v: unknown,
  path: string,
  errors: string[],
  required: boolean,
): string[] {
  if (v === undefined || v === null) {
    if (required) errors.push(`${path} is missing (expected a list of text).`);
    return [];
  }
  if (!Array.isArray(v)) {
    errors.push(`${path} must be a list of text.`);
    return [];
  }
  const out: string[] = [];
  v.forEach((item, i) => {
    if (typeof item !== "string") {
      errors.push(`${path}[${i}] must be text.`);
    } else if (item.trim().length > 0) {
      out.push(item);
    }
  });
  return out;
}

function validateTest(v: unknown, path: string, errors: string[]): ModelTest | null {
  if (!isRecord(v)) {
    errors.push(`${path} must be an object.`);
    return null;
  }
  const test = v["test"];
  if (typeof test !== "number" || !Number.isInteger(test)) {
    errors.push(`${path}.test must be a whole number (the test number).`);
  }
  const verdict = v["verdict"];
  if (typeof verdict !== "string" || verdict.trim().length === 0) {
    errors.push(`${path}.verdict must be text.`);
  }
  const evidence = stringList(v["evidence"], `${path}.evidence`, errors, true);
  const missing = stringList(v["missing"], `${path}.missing`, errors, false);
  if (typeof test !== "number" || typeof verdict !== "string") return null;
  return { test, verdict: verdict.trim(), evidence, missing };
}

function validateClaim(v: unknown, path: string, errors: string[]): ModelClaim | null {
  if (!isRecord(v)) {
    errors.push(`${path} must be an object.`);
    return null;
  }
  const quote = v["quote"];
  if (typeof quote !== "string" || quote.trim().length === 0) {
    errors.push(`${path}.quote must be non-empty text.`);
  }
  const type = v["type"];
  if (typeof type !== "string" || !CLAIM_TYPES.includes(type as ClaimType)) {
    errors.push(`${path}.type must be one of: ${CLAIM_TYPES.join(", ")}.`);
  }
  const unitRaw = v["unit"];
  if (unitRaw !== undefined && unitRaw !== null && typeof unitRaw !== "string") {
    errors.push(`${path}.unit must be text.`);
  }
  const subjectRaw = v["subject"];
  if (subjectRaw !== undefined && subjectRaw !== null && typeof subjectRaw !== "string") {
    errors.push(`${path}.subject must be text.`);
  }
  const aiRaw = v["about_ai"];
  if (aiRaw !== undefined && aiRaw !== null && typeof aiRaw !== "boolean") {
    errors.push(`${path}.about_ai must be true or false.`);
  }
  const tests: ModelTest[] = [];
  const testsRaw = v["tests"];
  if (!Array.isArray(testsRaw)) {
    errors.push(`${path}.tests must be a list.`);
  } else {
    testsRaw.forEach((t, i) => {
      const parsed = validateTest(t, `${path}.tests[${i}]`, errors);
      if (parsed) tests.push(parsed);
    });
  }
  const questions = stringList(
    v["questions"],
    `${path}.questions`,
    errors,
    false,
  ).slice(0, MAX_QUESTIONS);

  if (typeof quote !== "string" || typeof type !== "string") return null;
  return {
    quote,
    type: type as ClaimType,
    unit: typeof unitRaw === "string" ? unitRaw : "",
    subject: typeof subjectRaw === "string" ? subjectRaw : "",
    // Not labelled means not counted as an AI claim.
    aboutAi: aiRaw === true,
    tests,
    questions,
  };
}

export function validateReply(v: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(v)) {
    return { ok: false, errors: ["The reply must be one JSON object."] };
  }
  const claimsRaw = v["claims"];
  if (!Array.isArray(claimsRaw)) {
    return { ok: false, errors: ['The reply must have a "claims" list.'] };
  }
  const claims: ModelClaim[] = [];
  claimsRaw.forEach((c, i) => {
    const parsed = validateClaim(c, `claims[${i}]`, errors);
    if (parsed) claims.push(parsed);
  });
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { claims } };
}
