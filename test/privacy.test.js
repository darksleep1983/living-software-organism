'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { scan, allowedEmail, checkCommits } = require('../tools/privacy');

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'privacy-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function git(dir, ...args) { return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
function write(dir, file, text) { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); }
test('archive scope, fixtures, ignored local state, detection and redaction', t => {
  const dir = temp(t);
  write(dir, 'test/cli.test.js', '/home/example/project/');
  write(dir, '.project-corpus/state/local.md', '/home/' + 'someone/private/');
  assert.deepEqual(scan(dir), {});
  write(dir, 'docs/readme.md', '/home/' + 'someone/private/');
  assert.deepEqual(scan(dir), { local_home: 1 });
  assert.deepEqual(scan(dir, ['private']), { local_term: 1, local_home: 1 });
});
test('git scope includes uncommitted changes and rejects tracked continuity', t => {
  const dir = temp(t); git(dir, 'init', '-q');
  write(dir, 'readme.md', 'clean'); git(dir, 'add', 'readme.md');
  write(dir, 'readme.md', '/home/' + 'someone/private/');
  assert.deepEqual(scan(dir), { local_home: 1 });
  write(dir, '.project-corpus/state/x.md', 'clean'); git(dir, 'add', '-f', '.project-corpus/state/x.md');
  assert.equal(scan(dir).tracked_local_continuity, 1);
});
test('metadata policy and full reachable history', t => {
  for (const email of ['123+account@users.noreply.github.com', 'noreply@github.com', 'test@example.com']) assert(allowedEmail(email));
  assert(!allowedEmail('test@' + 'invalid.test'));
  const dir = temp(t); git(dir, 'init', '-q'); git(dir, 'config', 'user.name', 'Test'); git(dir, 'config', 'user.email', 'test@example.com');
  write(dir, 'a', 'a'); git(dir, 'add', 'a'); git(dir, 'commit', '-qm', 'base'); const base = git(dir, 'rev-parse', 'HEAD');
  write(dir, 'a', 'b'); git(dir, 'commit', '-qam', 'next'); const head = git(dir, 'rev-parse', 'HEAD');
  const event = path.join(dir, 'event.json'); fs.writeFileSync(event, JSON.stringify({before:base, after:head}));
  const env = {GITHUB_ACTIONS:'true', GITHUB_EVENT_NAME:'push', GITHUB_EVENT_PATH:event};
  assert.deepEqual(checkCommits(dir, env), {checked:2, failures:0});
  git(dir, 'config', 'user.email', 'test@' + 'invalid.test'); write(dir, 'a', 'c'); git(dir, 'commit', '-qam', 'bad');
  fs.writeFileSync(event, JSON.stringify({before:base, after:git(dir, 'rev-parse', 'HEAD')}));
  assert.deepEqual(checkCommits(dir, env), {checked:3, failures:1});
  fs.writeFileSync(event, JSON.stringify({before:'0'.repeat(40), after:head, ref:'refs/tags/example'}));
  assert.deepEqual(checkCommits(dir, env), {checked:2, failures:0});
  fs.writeFileSync(event, JSON.stringify({before:git(dir, 'rev-parse', 'HEAD'), after:base}));
  assert.deepEqual(checkCommits(dir, env), {checked:1, failures:0});
  assert.deepEqual(checkCommits(dir, {}), {skipped:true});
});
test('ordinary email and token detection without exposing matches', t => {
  const dir = temp(t);
  write(dir, 'fixture.md', 'sample@example.invalid');
  assert.deepEqual(scan(dir), {});
  write(dir, 'fixture.md', 'test@' + 'invalid.test ' + 'npm_' + 'A'.repeat(20) + ' sk-' + 'B'.repeat(20));
  assert.deepEqual(scan(dir), { email: 1, npm_token: 1, api_key: 1 });
});
test('commit message and shallow repository checks', t => {
  const dir = temp(t); git(dir, 'init', '-q'); git(dir, 'config', 'user.name', 'Test'); git(dir, 'config', 'user.email', 'test@example.com');
  write(dir, 'a', 'a'); git(dir, 'add', 'a'); git(dir, 'commit', '-qm', 'contact test@' + 'invalid.test');
  const event = path.join(dir, 'event.json'); fs.writeFileSync(event, JSON.stringify({after:git(dir, 'rev-parse', 'HEAD')}));
  const env = {GITHUB_ACTIONS:'true', GITHUB_EVENT_NAME:'push', GITHUB_EVENT_PATH:event};
  assert.deepEqual(checkCommits(dir, env), {checked:1, failures:1});
  fs.writeFileSync(path.join(dir, '.git', 'shallow'), git(dir, 'rev-parse', 'HEAD') + '\n');
  assert.throws(() => checkCommits(dir, env), /CI_SHALLOW_REPOSITORY/);
});
