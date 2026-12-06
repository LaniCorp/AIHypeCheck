// Made-up announcement from a fictional company, and a model reply for it.
// No real press releases or articles belong in the tests.

export const TEXT = `Brightwell AI ships Lumen 2

Lumen 2 now has 50 million weekly users, up 4x since spring.
The assistant is turned on for every Brightwell Notes account and cannot be switched off.
Lumen 2 is “30% faster” than Lumen 1 on our internal benchmark.
Revenue from Lumen reached $90 million in the quarter ended June 30.`;

export function goodReply(): unknown {
  return {
    claims: [
      {
        quote: "50 million weekly users",
        type: "adoption",
        unit: "weekly users",
        subject: "Lumen 2",
        about_ai: true,
        tests: [
          {
            test: 1,
            verdict: "Default",
            evidence: [
              "turned on for every Brightwell Notes account and cannot be switched off",
            ],
            missing: [],
          },
          {
            test: 3,
            verdict: "Partly defined",
            evidence: ["50 million weekly users"],
            missing: ["what counts as a user"],
          },
        ],
        questions: ["What does an account have to do in a week to count as a user?"],
      },
      {
        quote: "up 4x since spring",
        type: "adoption",
        unit: "x",
        tests: [
          {
            test: 3,
            verdict: "Undefined",
            evidence: ["up 4x since spring"],
            missing: ["base for the 4x figure"],
          },
        ],
        questions: ["What was the number in spring?"],
      },
    ],
  };
}

export const META = {
  publisher: "Brightwell AI",
  product: "Lumen 2",
  kind: "Press release",
  publishedAt: "2026-07-15",
  title: "Brightwell AI ships Lumen 2",
  url: "",
  capturedAt: "",
  model: "test-model",
  via: "test",
  promptVersion: "1",
  createdAt: "2026-01-01T00:00:00.000Z",
  inputSha256: "0".repeat(64),
  tool: "ai-hype-check test",
};
