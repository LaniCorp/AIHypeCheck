# Contributing

## Adding a run to the library

The library is the folder `library/`. Each file is one run: one announcement,
one model, the model's reply, and the claim review the checks produced. Anyone can
add one with a pull request.

1. Open the site, paste the announcement, and make a claim review the usual way.
   Fill in the title, the link to the original, the company or publisher, the
   product, the kind of document, the date it was published, and the model you
   used. A real announcement needs the publisher and the link; the tests refuse
   a file without them.
2. Under the claim review, choose **Save as → Library file**.
3. Put the downloaded file in `library/` without renaming it.
4. Run `npm test`. The tests check every library file.
5. Open a pull request.

### What a library file may contain

- **Use a frontier model.** The code checks that quotes are in the text; it
  cannot check a model's judgment. Run the prompt through the most capable
  model you have access to, and enter its name as your chat app shows it.
- **Real announcements: link and short quotes only.** Leave "Include the full
  text" unticked. The file then holds the link, the date you copied the text,
  a hash of the text, and the short quotes the claim review cites. The tests reject
  quotes longer than 300 characters in a file without its text. Do not add
  press releases or articles to this repository.
- **Fictional announcements, or text you wrote yourself:** tick "Include the
  full text". The tests then re-run the whole check on the file and require
  the stored claim review to match.

### What the tests check, and what they can't

For every file they check the format, that the verdicts come from the rubric,
and that the wording is neutral. For files that include their text they also
recompute the hash and rebuild the claim review from the text and the reply.

They cannot check that the model named in the file is the one that produced
the reply, which is why every claim review labels the model "self-reported". For a
file without its text they also cannot re-run the quote check; a reviewer can
do that by opening the link, pasting the text into the site, and confirming
the page reports a match with the library entry.

### What gets merged

A run is a record of what one model said about one text. It is not an
editorial statement, and the library is not a ranking. Maintainers merge runs
that pass the tests, come from a primary source (the company's own page), and
were made with the unmodified prompt. They may decline runs that look edited
by hand.

## Changing the rubric or the prompt

`rubric/v1.json` and `prompts/check.v2.md` are versioned because claim reviews
are stamped with the versions that produced them. A change that could alter a
verdict needs a new file (`v2`) and a version bump in `src/rubric.ts`, not an
edit in place. Fixing a typo that cannot change a verdict is fine in place.

## Code

```
npm install
npm run dev      # the site, with hot reload
npm test         # unit tests and the library checks
npm run build    # type check, then build to dist/
```

The tool has no runtime dependencies and makes no network requests. Please
keep both true: people paste unpublished text into it, and the short
dependency list is what makes it possible to audit.
