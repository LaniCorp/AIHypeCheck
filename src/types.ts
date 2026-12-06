// Shapes shared by the checks, the page and the library.

export type ClaimType = "adoption" | "performance" | "financial" | "other";
export const CLAIM_TYPES: readonly ClaimType[] = [
  "adoption",
  "performance",
  "financial",
  "other",
];

export type Tone = "stated" | "partial" | "absent" | "unverified";

// ---- Rubric (rubric/v1.json) ----

export interface RubricVerdict {
  label: string;
  tone: Tone;
}

export interface RubricTest {
  id: number;
  key: string;
  name: string;
  question: string;
  appliesTo: ClaimType[];
  verdicts: RubricVerdict[];
}

export interface Rubric {
  version: string;
  /** The verdict every test can return when the text gives no evidence. */
  cannotVerify: string;
  note: string;
  tones: Record<Tone, string>;
  tests: RubricTest[];
  rating: {
    note: string;
    /** Points a test result earns, by tone. "unverified" is left out of the score. */
    points: { stated: number; partial: number; absent: number };
    /** Highest first. A score at or above `min` gets the label. */
    bands: { min: number; label: string; tone: Tone }[];
  };
  neutral: {
    note: string;
    denyList: string[];
    fallbackMissing: string;
    fallbackQuestion: string;
  };
}

// ---- What the model returns (after validation) ----

export interface ModelTest {
  test: number;
  verdict: string;
  evidence: string[];
  missing: string[];
}

export interface ModelClaim {
  quote: string;
  type: ClaimType;
  unit: string;
  /** Product, model or business line the claim is about, as named in the text. */
  subject: string;
  /** The model's label: is this claim about AI? Not checkable by code. */
  aboutAi: boolean;
  tests: ModelTest[];
  questions: string[];
}

export interface ModelReply {
  claims: ModelClaim[];
}

// ---- The receipt: the model's reply after code has checked it ----

export type DowngradeReason =
  | "no_evidence"
  | "quote_not_found"
  | "unknown_verdict";

/** First and last paragraph a quote was found in, counted from 1. */
export type ParagraphRange = [number, number];

export interface ReceiptEvidence {
  quote: string;
  /** True when code found this quote in the source text. */
  found: boolean;
  /** Where code found it. Absent when not found. */
  paragraphs?: ParagraphRange;
}

export interface ReceiptTest {
  test: number;
  name: string;
  /** The verdict the receipt shows, after checks. */
  verdict: string;
  tone: Tone;
  /** The verdict the model gave, kept so a reader can see what changed. */
  modelVerdict: string;
  downgraded: boolean;
  reason?: DowngradeReason;
  evidence: ReceiptEvidence[];
  missing: string[];
}

export interface ReceiptClaim {
  quote: string;
  /** Where in the text code found the claim. */
  paragraphs: ParagraphRange;
  type: ClaimType;
  unit: string;
  /**
   * What the claim is about, in the announcement's own words. Empty when the
   * model named none or when the name it gave is not in the text.
   */
  subject: string;
  /**
   * Whether the model labelled the claim as being about AI. The AI Claim
   * Rating counts only these. A label, not something code can check.
   */
  aboutAi: boolean;
  tests: ReceiptTest[];
  questions: string[];
}

export const SOURCE_KINDS = [
  "Press release",
  "Blog post",
  "Earnings release",
  "Earnings call remarks",
  "Product page",
  "Other",
] as const;

export interface ReceiptSource {
  /** Who published the announcement: the company or organization. */
  publisher: string;
  /** The product, model or report the announcement is mainly about. */
  product: string;
  /** What kind of document it is, e.g. "Press release". */
  kind: string;
  /** Date the announcement was published (YYYY-MM-DD), if known. */
  publishedAt: string;
  /** Number of paragraphs in the text, so "paragraph 3" has a scale. */
  paragraphCount: number;
  title: string;
  /** Link to the original, when the reader gave one. */
  url: string;
  /** Date the text was copied from the source (YYYY-MM-DD), if known. */
  capturedAt: string;
  /** SHA-256 of the normalized text. See src/normalize.ts. */
  sha256: string;
  chars: number;
}

export interface ReceiptStamp {
  /** The model, as named by whoever ran it. Not verifiable by the page. */
  model: string;
  modelSelfReported: true;
  /** How the prompt reached the model, e.g. "copy-paste". */
  via: string;
  rubricVersion: string;
  promptVersion: string;
  createdAt: string;
  inputSha256: string;
  tool: string;
}

export interface ReceiptChecks {
  quotesChecked: number;
  quotesNotFound: number;
  verdictsDowngraded: number;
  /** Claims left out because their own quote was not in the text. */
  claimsDiscarded: number;
  /** Phrases replaced with neutral wording by the deny-list check. */
  wordingReplaced: number;
}

export interface Receipt {
  format: "ai-hype-check/1";
  source: ReceiptSource;
  claims: ReceiptClaim[];
  checks: ReceiptChecks;
  stamp: ReceiptStamp;
}

// ---- A library file: one run, shareable ----

export interface LibraryEntry {
  format: "ai-hype-check-library/1";
  id: string;
  /** True when the announcement is made up for demonstration. */
  fictional: boolean;
  /**
   * True for a made-up announcement written to show what a pass looks like.
   * The chart shows it as a reference row, apart from the real ones.
   */
  reference?: boolean;
  /**
   * The full announcement. Present only for fictional or self-written texts.
   * Real announcements are stored as link + hash, never as full text.
   */
  text?: string;
  /** The model's reply exactly as pasted back. */
  reply: unknown;
  receipt: Receipt;
}
