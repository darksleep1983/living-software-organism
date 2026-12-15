'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {MINIMUM, parseVersion, compatible, buildCandidates, selectPython} = require('../tools/python-runtime');

function fakeSpawn(responses) {
  const calls = [];
  const spawn = (command, args, options) => {
    calls.push({command, args, options});
    assert.equal(args.at(-2), '-c');
    const key = [command, ...args.slice(0, -2)].join(' ');
    const answer = responses[key];
    if (!answer) return {error: Object.assign(new Error('not found'), {code: 'ENOENT'}), status: null, stdout: '', stderr: ''};
    if (answer.error) return {error: answer.error, status: null, stdout: '', stderr: ''};
    return {status: answer.status ?? 0, stdout: answer.stdout ?? '', stderr: answer.stderr ?? '', error: undefined};
  };
  spawn.calls = calls;
  return spawn;
}

test('version parsing and minimum compatibility', () => {
  assert.equal(MINIMUM.join('.'), '3.11');
  assert.deepEqual(parseVersion('3.12\n'), {major: 3, minor: 12, text: '3.12'});
  assert.deepEqual(parseVersion('Python 3.13.5\r\nwarning ignored\r\n3.13\r\n'), {major: 3, minor: 13, text: '3.13'});
  assert.equal(parseVersion('not a version'), null);
  assert.equal(compatible({major: 3, minor: 10}), false);
  assert.equal(compatible({major: 3, minor: 11}), true);
  assert.equal(compatible({major: 4, minor: 0}), true);
});

test('candidate order follows PYTHON, python3, python and the Windows launcher', () => {
  assert.deepEqual(buildCandidates({}, 'linux').map(x => x.label), ['python3', 'python']);
  assert.deepEqual(buildCandidates({}, 'win32').map(x => x.label), ['python3', 'python', 'py -3']);
  assert.deepEqual(buildCandidates({PYTHON: '/opt/py with space/python'}, 'linux'), [{label: 'PYTHON=/opt/py with space/python', command: '/opt/py with space/python', args: [], explicit: true}]);
});

test('PYTHON from the environment has priority and is used verbatim', () => {
  const custom = '/opt/custom python/bin/python3.12';
  const spawn = fakeSpawn({[custom]: {stdout: '3.12\n'}});
  const selected = selectPython({env: {PYTHON: custom}, platform: 'linux', spawn});
  assert.equal(selected.command, custom);
  assert.deepEqual(selected.args, []);
  assert.equal(selected.version, '3.12');
  assert.deepEqual(spawn.calls.map(x => x.command), [custom]);
});

test('Linux falls back from missing or old python3 to a compatible python', () => {
  const spawn = fakeSpawn({'python3': {stdout: '3.10\n'}, 'python': {stdout: '3.12\n'}});
  const selected = selectPython({env: {}, platform: 'linux', spawn});
  assert.equal(selected.command, 'python');
  assert.equal(selected.version, '3.12');
  assert.deepEqual(selected.attempts, [{label: 'python3', reason: 'Python 3.10 is too old'}]);
  assert.deepEqual(spawn.calls.map(x => x.command), ['python3', 'python']);
});

test('Linux prefers python3 when it is compatible', () => {
  const spawn = fakeSpawn({'python3': {stdout: '3.11.9\n'}, 'python': {stdout: '3.12\n'}});
  const selected = selectPython({env: {}, platform: 'linux', spawn});
  assert.equal(selected.command, 'python3');
  assert.equal(selected.version, '3.11');
  assert.equal(spawn.calls.length, 1);
});

test('Windows uses py -3 after missing python3 and incompatible python', () => {
  const spawn = fakeSpawn({'python': {stdout: '3.9.13\n'}, 'py -3': {stdout: '3.12\n'}});
  const selected = selectPython({env: {}, platform: 'win32', spawn});
  assert.equal(selected.command, 'py');
  assert.deepEqual(selected.args, ['-3']);
  assert.equal(selected.label, 'py -3');
  assert.deepEqual(selected.attempts, [
    {label: 'python3', reason: 'not found'},
    {label: 'python', reason: 'Python 3.9 is too old'}
  ]);
  assert.equal(spawn.calls.length, 3);
  assert.deepEqual(spawn.calls[2].args.slice(0, 2), ['-3', '-c']);
});

test('missing interpreter reports every attempt and an actionable message', () => {
  const spawn = fakeSpawn({});
  assert.throws(() => selectPython({env: {}, platform: 'win32', spawn}), error => {
    assert.equal(error.code, 'PYTHON_NOT_FOUND');
    assert.match(error.message, /Python 3\.11 or newer/);
    assert.match(error.message, /python3: not found/);
    assert.match(error.message, /python: not found/);
    assert.match(error.message, /py -3: not found/);
    assert.match(error.message, /set PYTHON/);
    assert.equal(error.attempts.length, 3);
    return true;
  });
});

test('an explicit incompatible PYTHON fails without silently falling back', () => {
  const spawn = fakeSpawn({'/old/python': {stdout: '3.8\n'}, 'python3': {stdout: '3.12\n'}});
  assert.throws(() => selectPython({env: {PYTHON: '/old/python'}, platform: 'linux', spawn}), error => {
    assert.equal(error.code, 'PYTHON_NOT_FOUND');
    assert.match(error.message, /PYTHON is set explicitly/);
    assert.match(error.message, /PYTHON=\/old\/python: Python 3\.8 is too old/);
    assert.match(error.message, /unset it/);
    return true;
  });
  assert.deepEqual(spawn.calls.map(x => x.command), ['/old/python']);
});

test('broken and timed-out probes are described without hiding the next candidate', () => {
  const spawn = fakeSpawn({
    'python3': {status: 9009, stderr: 'Python was not found\r\nmore detail'},
    'python': {error: Object.assign(new Error('timed out'), {code: 'ETIMEDOUT'})},
    'py -3': {stdout: 'garbage'}
  });
  assert.throws(() => selectPython({env: {}, platform: 'win32', spawn}), error => {
    assert.deepEqual(error.attempts, [
      {label: 'python3', reason: 'version probe failed: Python was not found'},
      {label: 'python', reason: 'version probe timed out'},
      {label: 'py -3', reason: 'could not read Python version'}
    ]);
    return true;
  });
});
