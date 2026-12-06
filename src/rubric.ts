import rubricV1 from "../rubric/v1.json" with { type: "json" };
import type { Rubric } from "./types.ts";

export const rubric = rubricV1 as Rubric;

/** Version of prompts/check.v2.md. Bump together with the file name. */
export const PROMPT_VERSION = "2";

export const TOOL = "ai-hype-check 0.1.0";
