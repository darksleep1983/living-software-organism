'use strict';

// Experimental, read-only workspace projection. Host names and scopes are
// logical identifiers. They are never resolved as network or filesystem paths.
const fs = require('node:fs');
const {confined, relative} = require('../src/paths');
const {sha} = require('../src/shared');

function requireValue(ok, code) {
  if (!ok) throw Object.assign(new Error(code), {code});
}

function record(value, keys) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => keys.includes(key)), 'WORKSPACE_FIELDS');
}

function id(value) {
  requireValue(typeof value === 'string' && /^[a-z][a-z0-9._-]{0,62}$/.test(value), 'WORKSPACE_ID');
  return value;
}

function read(root) {
  let data;
  try {
    const file = confined(root, 'lso.workspace.json');
    const before = fs.lstatSync(file);
    if (!before.isFile() || before.nlink !== 1 || before.size > 262144) throw new Error();
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    try {
      const current = fs.fstatSync(fd);
      if (current.ino !== before.ino || current.dev !== before.dev || current.nlink !== 1 ||
          !current.isFile() || current.size !== before.size) throw new Error();
      const bytes = Buffer.alloc(current.size + 1);
      const n = fs.readSync(fd, bytes, 0, bytes.length, 0);
      if (n !== current.size) throw new Error();
      data = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0,n)));
    } finally { fs.closeSync(fd); }
  } catch {
    requireValue(false, 'WORKSPACE_INPUT');
  }
  return validate(data);
}

function validate(data) {
  record(data, ['schemaVersion','nodes','links','claims']);
  requireValue(data.schemaVersion === 1, 'WORKSPACE_SCHEMA');
  const {nodes,links,claims = []} = data;
  requireValue(Array.isArray(nodes) && nodes.length && nodes.length <= 256 &&
    Array.isArray(links) && links.length <= 1024 && Array.isArray(claims) &&
    claims.length <= 128, 'WORKSPACE_LIMIT');
  const ids = new Set();
  for (const node of nodes) {
    record(node,['id','host','kind','standalone']);
    id(node.id);
    id(node.host);
    requireValue(!ids.has(node.id), 'WORKSPACE_DUPLICATE_ID');
    ids.add(node.id);
    requireValue(['project','service','tool'].includes(node.kind), 'WORKSPACE_KIND');
    requireValue(node.standalone === undefined || typeof node.standalone === 'boolean',
      'WORKSPACE_STANDALONE');
  }
  const pairs = new Set();
  const linked = new Set();
  for (const edge of links) {
    record(edge,['from','to','type']);
    requireValue(ids.has(edge.from) && ids.has(edge.to) && edge.from !== edge.to, 'WORKSPACE_LINK');
    requireValue(['required','optional','fallback','activation'].includes(edge.type), 'WORKSPACE_TYPE');
    const pair = edge.from + ':' + edge.to;
    requireValue(!pairs.has(pair), 'WORKSPACE_DUPLICATE_LINK');
    pairs.add(pair);
    linked.add(edge.from);
    linked.add(edge.to);
  }
  for (const node of nodes) {
    requireValue(!node.standalone || !linked.has(node.id), 'WORKSPACE_STANDALONE');
  }
  for (const claim of claims) {
    record(claim,['owner','node','scope']);
    id(claim.owner);
    requireValue(ids.has(claim.node) && typeof claim.scope === 'string' &&
      claim.scope.length <= 180 && /^[a-zA-Z0-9._/-]+$/.test(claim.scope), 'WORKSPACE_CLAIM');
    try { relative(claim.scope); } catch { requireValue(false, 'WORKSPACE_SCOPE'); }
  }
  return {schemaVersion:1,nodes,links,claims};
}

function conflicts(claims) {
  const found = [];
  for (let i=0; i<claims.length; i++) {
    for (let j=i+1; j<claims.length; j++) {
      const a = claims[i], b = claims[j];
      if (a.owner === b.owner || a.node !== b.node) continue;
      const x = a.scope.toLowerCase() + '/', y = b.scope.toLowerCase() + '/';
      if (x.startsWith(y) || y.startsWith(x)) {
        // Avoid exposing filenames in shared diagnostics.
        found.push({node:a.node,owners:[a.owner,b.owner],claimIndexes:[i,j]});
      }
    }
  }
  return found;
}

function inspect(data) {
  const {nodes,links,claims} = validate(data);
  const related = new Set(links.flatMap(e => [e.from,e.to]));
  const unlinked = nodes.filter(n => !n.standalone && !related.has(n.id)).map(n => n.id);
  const overlaps = conflicts(claims);
  return {
    result: unlinked.length || overlaps.length ? 'REVIEW' : 'OK',
    hosts: new Set(nodes.map(n => n.host)).size, nodes:nodes.length, links:links.length,
    unlinked, conflicts:overlaps
  };
}

// A required and a conditional path to the same consumer are different evidence.
// Keep a shortest example for each class. Cycles cannot re-enqueue the source.
function trace(data, start, reverse) {
  const {nodes,links} = validate(data);
  const edges = new Map(nodes.map(n => [n.id,[]]));
  requireValue(edges.has(start),'WORKSPACE_UNKNOWN_ID');
  for (const {from,to,type} of links) {
    edges.get(reverse ? to : from).push({id:reverse ? from : to,type});
  }
  const queue = [{id:start,conditional:false,route:[start],types:[]}];
  const seen = new Set([start+':true',start+':false']);
  for (const item of queue) {
    for (const edge of edges.get(item.id)) {
      const conditional = item.conditional || ['optional','fallback'].includes(edge.type);
      const key = edge.id + ':' + conditional;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({id:edge.id,conditional,route:[...item.route,edge.id],types:[...item.types,edge.type]});
    }
  }
  return queue.slice(1);
}

function html(data) {
  // All interpolated values are closed enums, strict IDs or integers. No scripts,
  // external requests, raw paths, or untrusted markup are included.
  const {nodes,links} = validate(data);
  const report = inspect(data);
  const anchor = key => '<a href="#n-'+key+'">'+key+'</a>';
  const list = (key,reverse) => {
    const rows = links.filter(e => (reverse ? e.to : e.from) === key)
      .map(e => '<li>'+anchor(reverse ? e.from : e.to)+' <small>'+e.type+'</small></li>');
    return rows.length ? '<ul>'+rows.join('')+'</ul>' : '<p>No declared links</p>';
  };
  return '<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;">'+
    '<title>Workspace dependencies</title><style>'+
    'body{font:16px/1.5 system-ui;color:#172e42;background:#f2f6fa;max-width:60rem;margin:auto;padding:1rem}'+
    'section{padding:1rem 1.4rem;margin:1rem 0;background:white;border-radius:1rem;scroll-margin:1rem}'+
    'section:target{outline:3px solid #08786d}nav a{display:inline-block;margin:.3rem .6rem .3rem 0}'+
    'div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(18rem,100%),1fr));gap:1rem}'+
    'a{color:#075e8b}h1,h2,h3{margin:.45rem 0}h3,small{color:#36576f}li,h2,a{overflow-wrap:anywhere}'+
    '</style><body><h1 id="index">Workspace dependencies</h1><p>'+report.nodes+' nodes · '+
    report.links+' links · '+report.hosts+' hosts · '+report.conflicts.length+' claim conflicts</p>'+
    '<p>Declared direct links only. Runtime availability is unknown.</p><nav>'+
    nodes.map(n => anchor(n.id)).join(' ')+'</nav>'+
    nodes.map(n => '<section id="n-'+n.id+'"><small>'+n.host+' · '+n.kind+
      (n.standalone ? ' · standalone' : report.unlinked.includes(n.id) ? ' · review' : '')+
      '</small><h2>'+n.id+'</h2><div><article><h3>Used by</h3>'+list(n.id,true)+
      '</article><article><h3>Depends on</h3>'+list(n.id,false)+
      '</article></div><a href="#index">All nodes</a></section>').join('')+'</body></html>\n';
}

function query(data, action, key) {
  const manifest = validate(data);
  const base = {schemaVersion:1,kind:'lso_workspace',action,authority:'DECLARATIONS_ONLY',
    runtime:'UNVERIFIED',manifestSha256:sha(manifest)};
  if (action === 'check') return {...base,...inspect(manifest)};
  if (action === 'list') return {...base,nodes:manifest.nodes,links:manifest.links};
  requireValue(action === 'impact' || action === 'uses','USAGE');
  return {...base,source:key,paths:trace(manifest,key,action === 'impact')};
}

module.exports = {read,validate,inspect,query,html};
