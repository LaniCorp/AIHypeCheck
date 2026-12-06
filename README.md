# AI Hype Check

### [Use it now: lanicorp.github.io/AIHypeCheck](https://lanicorp.github.io/AIHypeCheck/)

Nothing to install and no account. It runs in your browser.

[![AI Hype Check: the AI Claim Rating chart, one row per announcement. Click to open the live page.](docs/screenshot.png)](https://lanicorp.github.io/AIHypeCheck/)

**[Open the live page](https://lanicorp.github.io/AIHypeCheck/)** to browse the reviews or run your own.

Paste an AI announcement, run it through your own AI chat, and get a claim review:
which numbers are defined, which aren't, and which can't be checked.

"2 billion monthly users" for a feature that can't be turned off. "Daily users
up 5x" with no base. AI Hype Check doesn't tell you whether a number is true. It
tells you whether the announcement says enough for anyone to know what the
number means, and it shows the exact words it relied on.

It is a companion to [InversionGap](https://github.com/LaniCorp/InversionGap)
and follows the same idea: anyone can rerun it.

## As announced vs. as it should be

A big number can come from a feature nobody chose. If an assistant runs on
every incoming email whether or not the account holder wants it, "uses per day"
counts the email, not the interest. One claim, written both ways (the company
and the numbers are invented):

| | As announced | As it should be |
|---|---|---|
| Claim | "2.4 billion AI uses per day" | "310 million people chose to use the assistant at least once in the week of March 3. It is off unless the account holder turns it on. Automatic runs on incoming email are not counted. Same definition as last quarter, when it was 240 million." |
| Chosen or default? | Unclear | Chosen |
| What's counted? | Undefined | Defined |
| Same definition as before? | Can't verify | Same |

The second version is not a smaller claim. It is one a reader can check,
compare with last quarter and hold the company to.

Companies already write numbers this way where a regulator requires it. A real
example, from [Meta's annual report for 2025](https://www.sec.gov/Archives/edgar/data/1326801/000162828026003942/meta-20251231.htm),
of a user count for its apps (not an AI figure):

> "We define a daily active person as a registered and logged-in user of
> Facebook, Instagram, Messenger, and/or WhatsApp (collectively, our "Family" of
> products) who visited at least one of these Family products through a mobile
> device application or using a web or mobile browser on a given day."

The same report says how far off the count may be: "we estimate that such
margin generally will be approximately 3% of our worldwide DAP."

The library includes one announcement we wrote ourselves so that every number
comes with its definition
([`examples/fictional/quillon-assist-defined-figures.txt`](examples/fictional/quillon-assist-defined-figures.txt)).
It went through the same prompt and checks as the real ones and sits at the top
of the chart as a reference row, labelled as made up. It is there to show that
the top of the scale is reachable.

**Scoring high is easy.** Our example reached 93 by adding a sentence or two
to each number. Companies already write definitions like these where a
regulator requires it, as the Meta example shows. So why not in the
announcement? We can't see anyone's reasons, but the incentives are not hard
to list:

- A bigger, looser number makes a better headline.
- A defined number can be compared with last quarter and with competitors.
- A defined number is a commitment that can later be checked.
- No rule requires definitions in a press release, and few others provide them.

One fair caveat: writing the definition is easy, measuring is not always. A
company may not have a clean count of who chose a feature. Saying so would
also be a definition.

Each chart row also carries one question a reader could put to the company. It
comes from the AI claim with the most left undefined, picked by code.

## How it works

1. **Paste the announcement** into the page.
2. **Copy the prompt** the page builds and paste it into any AI chat you
   already use. No API key, no account.
3. **Paste the model's reply back.**
4. **The page checks the reply and prints the claim review.** Save it as PNG,
   Markdown or JSON.

Step 4 is the part that matters. The model proposes; code decides what gets
printed:

- **Every quote is looked up in your text.** A verdict is kept only if every
  quote given as evidence appears in the text, after evening out whitespace,
  quote marks and dashes. Otherwise it becomes "Can't verify", and the claim review
  shows what the model said and why it was changed.
- **A claim that isn't in the text is left out.** If the model lists a claim
  whose quote can't be found, the claim is dropped and counted.
- **No evidence means "Can't verify".** A verdict with no quote is never
  printed as given.
- **Wording stays neutral.** Verdicts describe definitions and verifiability,
  never intent. Anything the model writes is checked against a deny-list
  (words like "misleading" or "deceptive"); a phrase that trips it is replaced
  with a neutral sentence, and the page offers a follow-up prompt if you want
  the model to rephrase.
- **Every claim review is stamped** with the model you named, the rubric and prompt
  versions, the time, and a SHA-256 hash of the text.

## The five tests

The rubric is [`rubric/v1.json`](rubric/v1.json). A model applies only the
tests relevant to each claim, and any test can return "Can't verify".

| # | Test | Asks | Verdicts |
|---|---|---|---|
| 1 | Chosen or default? | Did people opt in, or is it on by default, bundled, or impossible to turn off? | Chosen / Default / Unclear |
| 2 | New, or a new name? | Is it a new capability, or a renamed or rebundled product, or a new front door to an existing one? | New / Renamed / Unclear |
| 3 | What's counted? | Seats or people? Paying or using? Cumulative or current? Over what time window? For growth figures, what's the base? | Defined / Partly defined / Undefined |
| 4 | Same definition as before? | Did the metric's scope change, for example because products merged or were bundled? | Same / Changed |
| 5 | Can it be rerun? | For performance claims: is there a config, is there code, and are the unfavorable results published too? | Reproducible / Partly / Not reproducible |

Each claim also gets one to three "questions to ask": plain questions a reader
could put to the company.

## The library

The **Library** tab holds runs that have already been made, so you can see
input, model reply and claim review without running anything. Runs are grouped by
announcement, so you can compare how different models handled the same text.
If you paste a text that matches a library entry, the page tells you.

The bundled runs use made-up announcements from a fictional company
([`examples/fictional/`](examples/fictional)). They were produced by running
the prompt through Claude Fable 5.2 in Claude Code and are labelled that way on
each claim review.

Every claim review says where its material came from: the company or publisher,
the product, the kind of document, the date published and the link, as entered
by whoever made the run. Each claim names the product it is about (kept only
if the text uses that name) and each quote carries the paragraph it was found
in, counted by code from the pasted text.

A long claim review opens on the ten claims with the most left open, with a bar
showing how all its test results split. The order is counted by code from the
verdicts (see `src/rank.ts`), not chosen by a model, and one button shows every
claim in the order of the announcement. The PNG is a short summary with the
top five; the Markdown and JSON exports always hold everything.

You can add your own runs with a pull request; see
[CONTRIBUTING.md](CONTRIBUTING.md). Real announcements are stored as a link, a
hash and short quotes, never as full text. The library is a record of runs,
not a ranking of companies.

The library opens with the **AI Claim Rating**: one row per real announcement
with a score from 0 to 100 for how well it defines its own AI numbers, highest
first. Only claims the model labelled as about AI count. Each test on a claim
earns 1 point if the answer is defined in the text, half if partly and none if
not; tests the text gives no way to answer are left out. A claim's score is
the average of its tests and the rating is the average of the claims. The
points and the bands ("Mostly defined", "Mixed", "Mostly undefined") are in
`rubric/v1.json` and the arithmetic is in `src/rating.ts`. A rating is one
document as read by one model. It compares announcements, not companies, and
says nothing about whether a number is true.

## Privacy

- **The page makes no network requests.** Its Content-Security-Policy, in
  [`index.html`](index.html), sets `connect-src 'none'`: the browser itself
  refuses any request the page might try to make.
- **Your text goes only where you paste it:** the AI chat you choose.
- **No backend, no analytics, no accounts, no cookies.** Nothing is stored
  between visits.
- **No runtime dependencies.** The code that runs in your browser is the code
  in `src/`. The only packages are build and test tools.

## What a claim review can and can't tell you

- It judges the text you pasted and nothing else. A number can be well defined
  in a footnote or filing you didn't paste.
- "Defined" is not "true", and "Undefined" is not "false".
- The model name on the stamp is whatever was typed in. The page can't confirm
  it.
- Two runs of the same model can differ. The stamp records what ran so a run
  can be repeated, not so it can be reproduced word for word.
- Chat apps add their own instructions and may search the web. The prompt
  tells the model to use only the text, and the quote check enforces it for
  evidence, but a chat app is a less controlled setting than a direct API call.

## Run it locally

Needs Node 24 or later.

```
npm install
npm run dev
```

`npm test` runs the unit tests and the library checks. `npm run build` type
checks and writes a static site to `dist/`, which can be hosted anywhere;
[`.github/workflows/pages.yml`](.github/workflows/pages.yml) publishes it to
GitHub Pages.

## Layout

| Path | What it holds |
|---|---|
| `rubric/v1.json` | The five tests, their verdicts, and the deny-list |
| `prompts/check.v2.md` | The prompt, with placeholders for the rubric and the text |
| `src/normalize.ts`, `src/verify.ts` | The quote check and the downgrade rules |
| `src/validate.ts`, `src/parse.ts` | Reading and validating the model's reply |
| `src/neutral.ts` | The neutral-wording check |
| `src/ui/` | The claim review card and the PNG export |
| `library/` | Runs, one JSON file each |
| `examples/fictional/` | Made-up announcements used by the library and the tests |
| `scripts/library.ts` | Command-line helper for building a prompt or a library file |
| `tests/` | Unit tests; model replies are canned, no test calls a model |

## Adding a model provider

Version 1 has no providers: the copy-and-paste route works with every chat
assistant and needs no key. A direct API mode (bring your own key, or a local
model) is a possible later addition. It would plug in at one point:
`makeReceipt(text, rawReply, info)` in [`src/pipeline.ts`](src/pipeline.ts)
takes the model's reply as a string, however it was obtained. A provider is a
function that sends the built prompt and returns that string. It would also
need its API host added to `connect-src` in `index.html`, which is deliberate:
the list of places the page can talk to stays readable in one line.

## License

MIT. See [LICENSE](LICENSE).
