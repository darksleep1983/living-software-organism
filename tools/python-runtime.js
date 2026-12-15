'use strict';

const { spawnSync } = require('node:child_process');

const MINIMUM = [3, 11];
const VERSION_PROBE = 'import sys; print("%d.%d" % sys.version_info[:2])';

function parseVersion(text) {
  const lines = String(text || '').trim().split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (const line of lines.reverse()) {
    const match = /^(\d+)\.(\d+)(?:\.\d+)?$/.exec(line);
    if (match) return { major: Number(match[1]), minor: Number(match[2]), text: match[1] + '.' + match[2] };
  }
  return null;
}

function compatible(version) {
  if (!version) return false;
  return version.major > MINIMUM[0] || (version.major === MINIMUM[0] && version.minor >= MINIMUM[1]);
}

function buildCandidates(env, platform) {
  const explicit = typeof env.PYTHON === 'string' ? env.PYTHON.trim() : '';
  if (explicit) {
    return [{ label: 'PYTHON=' + explicit, command: env.PYTHON, args: [], explicit: true }];
  }
  const candidates = [
    { label: 'python3', command: 'python3', args: [], explicit: false },
    { label: 'python', command: 'python', args: [], explicit: false }
  ];
  if (platform === 'win32') {
    candidates.push({ label: 'py -3', command: 'py', args: ['-3'], explicit: false });
  }
  return candidates;
}

function probe(candidate, { env, spawn }) {
  const result = spawn(candidate.command, [...candidate.args, '-c', VERSION_PROBE], {
    encoding: 'utf8',
    env,
    shell: false,
    timeout: 10000,
    windowsHide: true
  });
  if (result.error) {
    const code = result.error.code;
    return { ok: false, reason: code === 'ENOENT' ? 'not found' : (code === 'ETIMEDOUT' ? 'version probe timed out' : 'could not start (' + (code || 'error') + ')') };
  }
  if (result.status !== 0) {
    const detail = String(result.stderr || result.stdout || '').trim().split(/\r?\n/)[0];
    return { ok: false, reason: 'version probe failed' + (detail ? ': ' + detail.slice(0, 160) : '') };
  }
  const version = parseVersion(result.stdout);
  if (!version) return { ok: false, reason: 'could not read Python version' };
  if (!compatible(version)) return { ok: false, version: version.text, reason: 'Python ' + version.text + ' is too old' };
  return { ok: true, version: version.text };
}

function unavailableMessage(attempts, explicit) {
  const lines = ['No compatible Python interpreter found. Project Corpus requires Python ' + MINIMUM[0] + '.' + MINIMUM[1] + ' or newer (for example 3.11 or 3.12).'];
  if (explicit) lines.push('PYTHON is set explicitly, so automatic fallback is disabled.');
  lines.push('Tried:');
  for (const attempt of attempts) lines.push('  ' + attempt.label + ': ' + attempt.reason);
  lines.push(explicit ? 'Point PYTHON to a compatible interpreter or unset it and retry.' : 'Install Python ' + MINIMUM[0] + '.' + MINIMUM[1] + '+ or set PYTHON to a compatible interpreter.');
  return lines.join('\n');
}

function selectPython({ env = process.env, platform = process.platform, spawn = spawnSync } = {}) {
  const candidates = buildCandidates(env, platform);
  const attempts = [];
  for (const candidate of candidates) {
    const checked = probe(candidate, { env, spawn });
    if (checked.ok) {
      return { command: candidate.command, args: [...candidate.args], label: candidate.label, version: checked.version, attempts };
    }
    attempts.push({ label: candidate.label, reason: checked.reason });
  }
  const error = new Error(unavailableMessage(attempts, candidates[0].explicit));
  error.code = 'PYTHON_NOT_FOUND';
  error.attempts = attempts;
  throw error;
}

module.exports = { MINIMUM, VERSION_PROBE, parseVersion, compatible, buildCandidates, probe, selectPython };
