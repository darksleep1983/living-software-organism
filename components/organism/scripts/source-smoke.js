'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const organism = path.resolve(__dirname, '..');
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'lso-source-'));
const extracted = path.join(workspace, 'Extracted Source');
try {
  fs.mkdirSync(extracted);
  for (const name of ['cli.js', 'package.json', 'lib', 'src', 'experimental', 'schemas', 'templates', 'examples']) {
    fs.cpSync(path.join(organism, name), path.join(extracted, name), { recursive: true });
  }
  const entry = path.join(extracted, 'cli.js');
  const invoke = args => {
    const run = spawnSync(process.execPath, [entry, ...args], {
      cwd: extracted, encoding: 'utf8', windowsHide: true, timeout: 30000
    });
    if (run.error) throw run.error;
    assert.equal(run.status, 0, run.stderr || run.stdout);
    return run.stdout;
  };
  assert(invoke(['--help']).includes('Usage: lso'));
  const sample=path.join(path.dirname(entry),'examples','workspace');
  const check=JSON.parse(invoke(['workspace','check',sample,'--json']));
  assert.equal(check.result,'OK');
  const impact=JSON.parse(invoke(['workspace','impact','catalog',sample,'--json']));
  assert(impact.paths.some(p=>p.id==='reader' && p.conditional));
  assert(invoke(['workspace','map',sample]).includes('href="#n-reader"'));
  const project = path.join(workspace, 'Consumer Project');
  fs.mkdirSync(project);
  fs.writeFileSync(path.join(project, 'package.json'), '{}');
  const dry=JSON.parse(invoke(['init',project,'--dry-run','--json']));assert.equal(dry.result,'NOT_APPLIED');assert(!fs.existsSync(path.join(project,'lso.config.json')));
  const applied=JSON.parse(invoke(['init',project,'--yes','--json']));assert.equal(applied.result,'INITIALIZED');
  const doctor=JSON.parse(invoke(['doctor',project,'--json']));assert.equal(doctor.homeostasis,'STABLE');
  assert.equal(JSON.parse(invoke(['status',project,'--json'])).homeostasis,'STABLE');
  assert.equal(JSON.parse(invoke(['context',project,'--json'])).kind,'lso_agent_context');
  assert(JSON.parse(invoke(['findings',project,'--json'])).every(f=>f.severity==='PASS'));
  const plan=JSON.parse(invoke(['recover','plan',project,'--json']));assert.equal(plan.commandsExecuted,false);assert.equal(plan.restore_authorized,false);assert.equal(plan.reacquisition,'UNPROVEN');
  const rehearsal=JSON.parse(invoke(['recover','rehearse',project,'--json']));assert.equal(rehearsal.result,'PASS');
  assert.equal(rehearsal.restore_authorized,false);
  console.log(JSON.stringify({ result: 'PASS', directSource: true, doctor: doctor.homeostasis, rehearsal: rehearsal.result }));
} finally {
  fs.rmSync(workspace, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
