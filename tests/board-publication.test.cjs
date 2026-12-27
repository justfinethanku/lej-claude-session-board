const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'board-publication-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const template = path.join(dir, 'template.html');
  const input = path.join(dir, 'board.json');
  const output = path.join(dir, 'board.html');
  fs.writeFileSync(template, '<script type="application/json" id="board-data"></script>');
  function build(boardId, command = ['scripts/build_local.py']) {
    fs.writeFileSync(input, JSON.stringify({ boardId, manager: 'Manager', sessions: [], groups: [] }));
    return spawnSync('python3', [...command, template, output, '--data', input], {
      cwd: path.resolve(__dirname, '..'), encoding: 'utf8', timeout: 10000
    });
  }
  function publish(boardId) {
    const result = build(boardId);
    assert.equal(result.status, 0, result.stderr);
    const page = fs.readFileSync(output, 'utf8');
    assert.ok(page.includes(boardId), 'a fresh reader sees ' + boardId);
    return page;
  }
  const previous = publish('previous-board');
  return { dir, output, previous, build, publish };
}

test('a reader already loading the board finishes the old page across a successful refresh', t => {
  const f = fixture(t);
  const reader = fs.openSync(f.output, 'r');
  try {
    const updated = f.publish('updated-board');
    assert.ok(!updated.includes('previous-board'));
    assert.equal(fs.readFileSync(reader, 'utf8'), f.previous, 'the open reader keeps its original snapshot');
  } finally {
    fs.closeSync(reader);
  }
});

test('a failed final replacement keeps the last board intact and allows a clean retry', t => {
  const f = fixture(t);
  const files = fs.readdirSync(f.dir).sort();
  const result = f.build('updated-board', ['-c', `
import runpy
from unittest.mock import patch
with patch("os.replace", side_effect=OSError("simulated replacement failure")):
    runpy.run_path("scripts/build_local.py", run_name="__main__")
`]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /simulated replacement failure/);
  assert.doesNotMatch(result.stdout, /wrote/);
  assert.ok(fs.existsSync(f.output), 'failed replacement removed the last usable board');
  assert.equal(fs.readFileSync(f.output, 'utf8'), f.previous);
  assert.deepEqual(fs.readdirSync(f.dir).sort(), files);
  f.publish('updated-board');
});
