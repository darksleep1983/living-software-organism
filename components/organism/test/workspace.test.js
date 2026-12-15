'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const workspace = require('../experimental/workspace');
const example = path.join(__dirname,'../examples/workspace');
const data = () => workspace.read(example);
const run = (...args) => spawnSync(process.execPath,[path.join(__dirname,'../cli.js'),'workspace',...args],{encoding:'utf8',timeout:8000});
function temporary(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'workspace-test-')));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  return root;
}

test('reads the packaged example without requiring a project runtime', () => {
  const a = data();
  assert.equal(workspace.inspect(a).result,'OK');
  assert.equal(workspace.inspect(a).hosts,2);
  assert.deepEqual(workspace.query(a,'uses','reader').paths.map(p => p.id),['indexer','preview','catalog']);
  const list = JSON.parse(run('list',example,'--json').stdout);
  assert.equal(list.nodes.length,5);
  assert.equal(list.runtime,'UNVERIFIED');
  assert(!('claims' in list));
});

test('direction, conditional paths, cycles and multiple independent routes', () => {
  const a = data();
  a.links.push({from:'reader',to:'catalog',type:'required'},
    {from:'catalog',to:'reader',type:'optional'});
  const result = workspace.query(a,'impact','catalog');
  assert.deepEqual(result.paths.filter(p=>p.id==='reader').map(p=>p.conditional),[false,true]);
  assert(!result.paths.some(p => p.id==='catalog'));
  assert(result.paths.length<=2*a.nodes.length);
  assert.deepEqual(result,workspace.query(a,'impact','catalog'));
  assert.deepEqual(workspace.query(a,'impact','notes').paths,[]);
});

test('dangling, duplicate and contradictory declarations fail fast', () => {
  for (const change of [
    a => a.nodes.push(a.nodes[0]), a => a.links.push(a.links[0]),
    a => a.links[0].to='unknown', a => a.links[0].type='execute',
    a => a.nodes[0].standalone=true, a => a.links[0].to='reader',
    a => a.nodes[0].host='https://invalid.example', a => a.schemaVersion=2,
    a => a.nodes[0].id='<script>', a => a.unexpected=true,
    a => a.claims[0].scope='../etc', a => a.claims[0].scope='dir/NUL.txt',
    a => a.claims[0].scope='path:extra', a => a.claims[0].node='unknown',
    a => a.claims = Array(129).fill(a.claims[0])
  ]) {
    const a=data();
    change(a);
    assert.throws(()=>workspace.validate(a),/WORKSPACE/);
  }
  assert.throws(()=>workspace.query(data(),'uses','unknown'),/UNKNOWN_ID/);
});

test('overlap follows path components, not text prefixes, and reports no file names', () => {
  const a=data();
  const claim={node:'reader',owner:'peer',scope:'SRC/UI/menu.js'};
  a.claims.push(claim);
  const review = workspace.inspect(a);
  assert.equal(review.result,'REVIEW');
  assert.deepEqual(review.conflicts,[{node:'reader',owners:['editor','peer'],claimIndexes:[0,2]}]);
  assert(!JSON.stringify(review).includes('menu.js'));
  claim.scope='src/ui-extra';
  assert.equal(workspace.inspect(a).conflicts.length,0);
  claim.scope='src/ui';
  assert.equal(workspace.inspect(a).conflicts.length,1);
  claim.node='indexer';
  assert.equal(workspace.inspect(a).conflicts.length,0);
});

test('review exits 1 and leaves the manifest and its directory untouched', t => {
  const root=temporary(t);
  const file=path.join(root,'lso.workspace.json');
  const a=data();
  delete a.nodes[4].standalone;
  const bytes=JSON.stringify(a);
  fs.writeFileSync(file,bytes);
  const result=run('check',root,'--json');
  assert.equal(result.status,1);
  assert.deepEqual(JSON.parse(result.stdout).unlinked,['notes']);
  assert.equal(fs.readFileSync(file,'utf8'),bytes);
  assert.deepEqual(fs.readdirSync(root),['lso.workspace.json']);
  assert.equal(run('check',root,'--yes').status,2);
  assert.equal(run('map',root,'--json').status,2);
});

test('missing, malformed and oversized inputs fail without exposing contents', t => {
  const root=temporary(t);
  const file=path.join(root,'lso.workspace.json');
  for (const input of [null,'{invalid-example',Buffer.alloc(262145)]) {
    if (input!==null) fs.writeFileSync(file,input);
    const result=run('check',root,'--json');
    assert.equal(result.status,1);
    assert.equal(JSON.parse(result.stdout).error.code,'WORKSPACE_INPUT');
    assert(!result.stdout.includes('invalid-example'));
    assert(!result.stdout.includes(root));
  }
});

test('rejects linked input files', t => {
  const root=temporary(t);
  const target=path.join(root,'fixture.json');
  const file=path.join(root,'lso.workspace.json');
  fs.writeFileSync(target,JSON.stringify(data()));
  fs.linkSync(target,file);
  assert.throws(()=>workspace.read(root),/WORKSPACE_INPUT/);
  if (process.platform !== 'win32') {
    fs.unlinkSync(file);
    fs.symlinkSync(target,file);
    assert.throws(()=>workspace.read(root),/WORKSPACE_INPUT/);
  }
});

test('offline HTML has local navigation only and no claim details', () => {
  const page=run('map',example);
  assert.equal(page.status,0);
  assert.match(page.stdout,/href="#n-reader"/);
  assert.match(page.stdout,/id="n-catalog"/);
  assert.doesNotMatch(page.stdout,/<script|https?:|src\/ui|editor|reviewer|src=/i);
  assert.match(run('impact','catalog',example).stdout,/conditional.*reader/);
});
