// Maintainer helper for the results library. Runs on Node 24+ directly:
//
//   node scripts/library.ts prompt <announcement.txt>
//       Prints the prompt to give a model for that announcement.
//
//   node scripts/library.ts add <announcement.txt> <reply.json>
//         --title "..." --model "..." [--via "..."] [--url "..."]
//         [--publisher "..."] [--product "..."] [--kind "Press release"]
//         [--published YYYY-MM-DD] [--captured YYYY-MM-DD]
//         [--fictional] [--reference] [--include-text]
//       Verifies the reply against the text and writes library/<id>.json.
//
// --include-text stores the full announcement in the library file. Use it
// only for fictional texts or texts you wrote yourself.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeReceipt, toLibraryEntry } from "../src/pipeline.ts";
import { fillPrompt } from "../src/prompt.ts";
import { rubric } from "../src/rubric.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [command, ...rest] = process.argv.slice(2);

function flag(name: string): string | undefined {
  const i = rest.indexOf(`--${name}`);
  return i === -1 ? undefined : rest[i + 1];
}
function has(name: string): boolean {
  return rest.includes(`--${name}`);
}
function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (command === "prompt") {
  const file = rest[0] ?? fail("Usage: library.ts prompt <announcement.txt>");
  const template = readFileSync(join(root, "prompts/check.v2.md"), "utf8");
  process.stdout.write(fillPrompt(template, rubric, readFileSync(file, "utf8")) + "\n");
} else if (command === "add") {
  const textFile = rest[0];
  const replyFile = rest[1];
  const title = flag("title");
  const model = flag("model");
  if (!textFile || !replyFile || !title || !model) {
    fail('Usage: library.ts add <announcement.txt> <reply.json> --title "..." --model "..."');
  }
  const text = readFileSync(textFile, "utf8");
  const result = await makeReceipt(text, readFileSync(replyFile, "utf8"), {
    publisher: flag("publisher") ?? "",
    product: flag("product") ?? "",
    kind: flag("kind") ?? "",
    publishedAt: flag("published") ?? "",
    title,
    model,
    via: flag("via") ?? "copy-paste",
    url: flag("url") ?? "",
    capturedAt: flag("captured") ?? "",
  });
  if (!result.ok) fail(`Reply rejected:\n- ${result.errors.join("\n- ")}`);
  const entry = toLibraryEntry(result.receipt, result.replyJson, {
    fictional: has("fictional"),
    reference: has("reference"),
    ...(has("include-text") ? { text } : {}),
  });
  const out = join(root, "library", `${entry.id}.json`);
  writeFileSync(out, JSON.stringify(entry, null, 2) + "\n");
  const k = result.receipt.checks;
  console.log(
    `Wrote ${out}\n${result.receipt.claims.length} claims; ${k.quotesChecked - k.quotesNotFound}/${k.quotesChecked} quotes found; ${k.verdictsDowngraded} downgraded; ${k.claimsDiscarded} discarded; ${k.wordingReplaced} reworded.`,
  );
} else {
  fail("Commands: prompt, add. See the comment at the top of scripts/library.ts.");
}
