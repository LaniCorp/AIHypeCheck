// Builds the text a reader copies into their own AI chat. Pure functions: the
// template is passed in, so the same code runs in the page and in scripts.

import type { Rubric } from "./types.ts";

/** The five tests, written out the way the prompt presents them. */
export function rubricForPrompt(rubric: Rubric): string {
  return rubric.tests
    .map((t) => {
      const verdicts = [...t.verdicts.map((v) => v.label), rubric.cannotVerify]
        .map((v) => `"${v}"`)
        .join(", ");
      return [
        `**Test ${t.id}. ${t.name}** ${t.question}`,
        `Usually relevant to: ${t.appliesTo.join(", ")} claims.`,
        `Verdicts: ${verdicts}.`,
      ].join("\n");
    })
    .join("\n\n");
}

export function fillPrompt(
  template: string,
  rubric: Rubric,
  announcement: string,
): string {
  return (
    template
      // the version marker on the first line is for maintainers
      .replace(/^<!--[\s\S]*?-->\s*/, "")
      .replace("{{RUBRIC}}", () => rubricForPrompt(rubric))
      .replace("{{ANNOUNCEMENT}}", () => announcement.trim())
      .trim()
  );
}

/**
 * A second message for the same chat, used when the reply contained wording
 * the receipt does not print. Optional: the receipt already replaced those
 * phrases with neutral placeholders.
 */
export function rewordPrompt(deniedWords: readonly string[]): string {
  return [
    `Some of the "missing" and "questions" text in your reply used words that assign intent (${deniedWords.map((w) => `"${w}"`).join(", ")}).`,
    "Rewrite those phrases so they only describe what is or is not defined or stated, and send the complete JSON again with everything else unchanged.",
  ].join(" ");
}
