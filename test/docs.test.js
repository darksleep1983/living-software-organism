'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function markdownFiles(dir = root, relDir = '', out = []) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (['.git', '.project-corpus', '.lso-runtime', 'Backups', 'node_modules', 'coverage', 'HANDOFF.md', 'CHECKPOINT.md'].includes(entry.name)) continue;
    const rel = relDir ? relDir + '/' + entry.name : entry.name;
    if (entry.isDirectory()) markdownFiles(path.join(dir, entry.name), rel, out);
    else if (entry.name.endsWith('.md')) out.push(rel);
  }
  return out.sort();
}

function headingLevels(text) {
  const levels = [];
  let fenced = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\x60\x60\x60/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    const match = /^(#{1,6})\s+\S/.exec(line);
    if (match) levels.push(match[1].length);
  }
  return levels;
}

const pairs = [
  ['README.md', 'README.ru.md'],
  ['docs/getting-started.md', 'docs/getting-started.ru.md'],
  ['docs/productization.md', 'docs/productization.ru.md'],
  ['docs/handoff-walkthrough.md', 'docs/handoff-walkthrough.ru.md'],
  ['components/organism/README.md', 'components/organism/README.ru.md'],
  ['components/organism/docs/workspace.md', 'components/organism/docs/workspace.ru.md'],
  ['CHANGELOG.md', 'CHANGELOG.ru.md']
];

test('English and Russian guides keep the same heading structure', () => {
  for (const [en, ru] of pairs) {
    const a = headingLevels(read(en));
    const b = headingLevels(read(ru));
    assert(a[0] === 1 && b[0] === 1, en + ' / ' + ru + ' need an H1');
    assert.equal(a.filter(x => x === 1).length, 1, en + ' must have one H1');
    assert.equal(b.filter(x => x === 1).length, 1, ru + ' must have one H1');
    assert.deepEqual(b, a, 'heading structure differs: ' + en + ' vs ' + ru);
  }
});

test('public guides point to the five-minute two-agent walkthrough', () => {
  for (const file of ['README.md', 'README.ru.md', 'docs/getting-started.md', 'docs/getting-started.ru.md', 'components/organism/README.md', 'components/organism/README.ru.md']) {
    const text = read(file);
    const target = /ru\.md$/.test(file) ? 'handoff-walkthrough.ru.md' : 'handoff-walkthrough.md';
    assert(text.includes(target), file + ' must link to ' + target);
  }
  const walkthrough = read('docs/handoff-walkthrough.md');
  assert.match(walkthrough, /init notes-reader --dry-run/);
  assert.match(walkthrough, /context notes-reader --json/);
  assert.match(walkthrough, /separate session/i);
  assert.match(walkthrough, /do not claim checks you did not run/i);
});

test('superseded claims are removed and every public Markdown file is free of registry install references', () => {
  const all = markdownFiles();
  for (const file of all) {
    assert(!/\b(?:npm|npx|npmjs)(?:\b|\.)/i.test(read(file)), file + ' must not mention a registry install path');
  }
  for (const file of all.filter(rel => !rel.startsWith('components/project-corpus/'))) {
    const text = read(file);
    assert.doesNotMatch(text, /RC6 preview/i, file + ' contains a superseded RC name');
    assert.doesNotMatch(text, /Memory Doctor/i, file + ' mentions a removed private component');
  }
});


test('package and public documentation versions are synchronized', () => {
  const version = JSON.parse(read('components/organism/package.json')).version;
  assert.match(version, /^0\.1\.0-rc\.\d+$/);
  for (const file of ['docs/getting-started.md', 'docs/getting-started.ru.md', 'docs/productization.md', 'docs/productization.ru.md', 'docs/architecture.md', 'CHANGELOG.md', 'CHANGELOG.ru.md', 'tools/check.js', 'components/organism/scripts/check.js']) {
    assert(read(file).includes(version), file + ' must reference the package version ' + version);
  }
  for (const file of ['docs/getting-started.md', 'docs/getting-started.ru.md', 'docs/productization.md', 'docs/productization.ru.md', 'docs/architecture.md']) {
    assert(!read(file).includes('0.1.0-rc.8'), file + ' still names the previous candidate as current');
  }
});

test('public markdown links resolve in the working tree', () => {
  const broken = [];
  const link = /\[[^\]]*\]\(([^)]+)\)/g;
  for (const rel of markdownFiles()) {
    const file = path.join(root, rel);
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(link)) {
      const raw = match[1].trim().replace(/^<|>$/g, '');
      const target = raw.split('#', 1)[0];
      if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      if (!fs.existsSync(path.resolve(path.dirname(file), target))) broken.push(rel + ' -> ' + match[1]);
    }
  }
  assert.deepEqual(broken, []);
});
