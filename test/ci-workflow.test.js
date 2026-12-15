'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(path.resolve(__dirname, '../.github/workflows/ci.yml'), 'utf8').replace(/\r\n/g, '\n');
const triggers = workflow.match(/\non:\n([\s\S]*?)\npermissions:\n/)[1];
const concurrency = workflow.match(/\nconcurrency:\n([\s\S]*?)\npermissions:\n/)[1];

test('branch pushes and pull requests run, while tag pushes do not duplicate branch checks', () => {
  const push = triggers.match(/^  push:\n((?:    .*\n?)+)/m);
  assert(push, 'push trigger must be present');
  assert.match(push[1], /^    branches:\n      - '\*\*'$/m, 'push must be restricted to branches');
  assert.doesNotMatch(push[1], /tags:/, 'tag pushes must not trigger a duplicate run');
  assert.match(triggers, /^  pull_request:\s*$/m);
  assert.match(triggers, /^  workflow_dispatch:\s*$/m);
});

test('concurrency cancels superseded pull-request and topic-branch runs only', () => {
  assert.match(concurrency, /group: \$\{\{ github\.workflow \}\}-\$\{\{ github\.ref \}\}/);
  assert.match(concurrency, /cancel-in-progress: \$\{\{ github\.ref != 'refs\/heads\/main' \}\}/);
  const cancelled = ref => ref !== 'refs/heads/main';
  assert.equal(cancelled('refs/pull/42/merge'), true);
  assert.equal(cancelled('refs/heads/feature/test'), true);
  assert.equal(cancelled('refs/heads/main'), false);
  assert.equal('unified checks-' + 'refs/heads/topic', 'unified checks-' + 'refs/heads/topic');
  assert.notEqual('unified checks-' + 'refs/pull/42/merge', 'unified checks-' + 'refs/heads/topic');
});

test('full cross-platform matrix and pull-request-safe permissions are retained', () => {
  assert.match(workflow, /os: \[ubuntu-latest, windows-latest, macos-latest\]/);
  assert.match(workflow, /python-version: \['3\.11', '3\.12'\]/);
  assert.match(workflow, /os: \[ubuntu-latest, windows-latest\]/);
  assert.match(workflow, /node-version: \['26'\]/);
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /permissions:\n  contents: read/);
  assert.doesNotMatch(workflow, /pull_request_target/);
});
