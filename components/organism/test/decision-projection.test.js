'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {decisions} = require('../src/decision-projection');
const crypto = require('node:crypto');
function project(root, refs) { return decisions(root, refs.map(pathname => ({path: pathname,
  sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(root, pathname))).digest('hex')}))); }
test('decision conflicts, replacements, uncertainty and provenance', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'decision-'));
  const put = (file, id, value, extra = '') => fs.writeFileSync(path.join(root, file),
    '# Decision\n- ID: ' + id + '\n- Key: database\n- Scope: app\n- Value: ' + value +
    '\n- Status: approved\n- Rationale: owner decision\n' + extra);
  try {
    put('a.md', 'a', 'sqlite'); put('b.md', 'b', 'postgres');
    let view = project(root, ['a.md', 'b.md']);
    assert.equal(view.conflicts.length, 1); assert.equal(view.current.length, 0);
    assert.match(view.conflicts[0].decisions[0].sha256, /^[a-f0-9]{64}$/);
    put('b.md', 'b', 'postgres', '- Supersedes: a\n');
    view = project(root, ['a.md', 'b.md']);
    assert.deepEqual(view.current.map(x => x.id), ['b']);
    put('b.md', 'b', 'sqlite');
    assert.equal(project(root, ['a.md', 'b.md']).conflicts.length, 0);
    put('b.md', 'a', 'sqlite');
    assert.equal(project(root, ['a.md', 'b.md']).current.length, 0);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

test('bounded conflicts and stale source', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'decision-bounds-'));
  try {
    const refs = [];
    for (let i = 0; i < 32; i++) {
      const name = i + '.md'; refs.push(name);
      fs.writeFileSync(path.join(root, name), '# Decision\n- ID: d' + i + '\n- Key: db\n- Scope: app\n- Value: v' + i + '\n- Status: approved\n- Rationale: owner\n');
    }
    const out = project(root, refs);
    assert.equal(out.conflicts.length, 1);
    assert.equal(out.conflicts[0].decisions.length, 32);
    assert.ok(Buffer.byteLength(JSON.stringify(out)) < 32768);
    assert.throws(() => decisions(root, [{path: refs[0], sha256: '0'.repeat(64)}]), /STALE_SOURCE/);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});
