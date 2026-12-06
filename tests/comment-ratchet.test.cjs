"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  checkRepo,
  checkSourceAgainstRatchet,
  countNonDirectiveComments,
} = require("../scripts/comment-ratchet.cjs");

test("comment ratchet accepts tool directives, URLs, and regex literals", () => {
  const js = [
    "#!/usr/bin/env node",
    "// eslint-disable-next-line no-console",
    "const url = 'https://example.com//not-a-comment';",
    "const re = /https:\\/\\/example/g;",
  ].join("\n");
  assert.deepEqual(countNonDirectiveComments("new.cjs", js), { comments: 0, lines: 0 });

  const py = [
    "#!/usr/bin/env python3",
    "# coding: utf-8",
    "x = '# not a comment'  # noqa: F401",
  ].join("\n");
  assert.deepEqual(countNonDirectiveComments("new.py", py), { comments: 0, lines: 0 });
});

test("comment ratchet rejects new files and multi-line growth of one-line budgets", () => {
  assert.equal(
    checkSourceAgainstRatchet("fresh.cjs", "// unbudgeted\nmodule.exports = 1;\n", {}).length,
    2,
  );
  const oneLine = "// single invariant\nmodule.exports = 1;\n";
  assert.deepEqual(checkSourceAgainstRatchet("kept.cjs", oneLine, { "kept.cjs": 1 }), []);

  const twoLines = "// line one\n// line two\nmodule.exports = 1;\n";
  const errs = checkSourceAgainstRatchet("kept.cjs", twoLines, { "kept.cjs": 1 });
  assert.equal(errs.length, 1);
  assert.match(errs[0], /lines exceed ratchet limit 1/);
});

test("comment ratchet scans inline script/style comments and ignores application/json scripts", () => {
  const html = [
    "<!-- banner -->",
    "<style>/* css */</style>",
    '<script id="board-data" type="application/json">{"url":"https://example.com//x"}</script>',
    "<script>// js\n</script>",
  ].join("\n");
  assert.deepEqual(countNonDirectiveComments("board.html", html), { comments: 3, lines: 3 });
});

test("repository passes the checked-in comment ratchet", () => {
  assert.deepEqual(checkRepo(), []);
});
