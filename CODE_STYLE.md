# Code style

Keep this a straightforward static site. Readability changes should not change
lottery calculations, draw eligibility, snapshot publication, request ordering,
or the site's appearance.

## Formatting

Run `npm run format` to format handwritten JavaScript, HTML, CSS, and tests.
Run `npm run format:check` to check them without edits. Prettier is pinned as a
development dependency; visitors download no formatter code. Python uses four
spaces and is checked separately when changing the workbook reader.

Generated files in `dist/data`, ticket assets, workbooks, and dependencies are
excluded. Do not prettify generated snapshots: their compact bytes and versioned
filenames are part of the data-publication contract.

Mark embedded HTML templates with `/* HTML */` so the formatter can indent the
markup. Build complete user-visible labels before inserting them, and use
`escapeHtml` for values that can contain text supplied from outside the code.

## Names and structure

- Use descriptive names such as `selectedPools`, `fetchJson`, and `matchCounts`.
  Short loop indices and chart coordinates are fine when their meaning is clear.
- Keep imports at the top and preserve the existing named ES module exports.
- Give validation, rendering, event binding, and data loading separate functions.
  Extract a helper when it clarifies an actual responsibility, not merely to
  shorten a file or introduce an abstraction.
- Prefer explicit loops and branches over deeply nested conditional expressions.
  Keep established fast paths and caches; do not replace them just for style.
- Explain why with comments: descending dynamic-programming updates, lazy index
  creation, failure eviction, stale-request guards, and manifest-last publication
  deserve explanations. Obvious assignments do not.

## Verification

Run `npm test` and `npm run format:check` after changes. Rendering edits also need
browser checks of both pages, narrow layouts, keyboard-accessible controls,
number highlighting, and chart/table behavior. Use the calculation benchmark
for parity and indicative timings, not as a page-loading speed guarantee.

## References

- [Prettier: consistent formatting](https://prettier.io/docs/)
- [Google JavaScript style guide: naming, comments, and structure](https://google.github.io/styleguide/jsguide.html)
- [Google HTML/CSS style guide](https://google.github.io/styleguide/htmlcssguide.html)
- [MDN: JavaScript modules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)

These are guidance, not a wholesale rules migration. Google's JavaScript guide
is no longer updated; this cleanup does not introduce TypeScript or Closure tools.
