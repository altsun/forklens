import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as actual from '../src/core.mjs';
import { repository, fork } from '../tests/fixtures.mjs';

// Independent literal domains: expected validity is assigned before invoking
// the subject, not by repeating its regex or inspecting its output.
const owners = [
  ['a',true], ['Acme',true], ['a-b',true], ['a'.repeat(39),true],
  ['-acme',false], ['acme-',false], ['a--b',false], ['a_b',false],
  ['a.b',false], ['a'.repeat(40),false], ['é',false], ['a@b',false]
];
const repos = [
  ['r',true], ['.github',true], ['foo.bar',true], ['foo-bar_2',true],
  ['x'.repeat(100),true], ['.',false], ['..',false], ['a b',false],
  ['x'.repeat(101),false], ['%2e%2e',false], ['foo?x',false], ['foo#x',false]
];
const wrappers = [
  [(o,r)=>o+'/'+r,true], [(o,r)=>'https://github.com/'+o+'/'+r,true],
  [(o,r)=>'https://github.com/'+o+'/'+r+'/',true],
  [(o,r)=>'https://github.com/'+o+'/'+r+'.git',true],
  [(o,r)=>'http://github.com/'+o+'/'+r,false],
  [(o,r)=>'https://github.com.evil.invalid/'+o+'/'+r,false],
  [(o,r)=>'https://github.com/'+o+'/'+r+'/issues',false],
  [(o,r)=>'https://user@github.com/'+o+'/'+r,false],
  [(o,r)=>'https://github.com:443/'+o+'/'+r,false]
];

const parserWorlds=[];
for (const [owner,ownerOk] of owners) for (const [repo,repoOk] of repos) for (const [wrap,siteOk] of wrappers) {
  parserWorlds.push({input:wrap(owner,repo),owner,repo,expected:ownerOk&&repoOk&&siteOk});
}
function parserFailures(subject) {
  let differences=0, accepted=0;
  for (const world of parserWorlds) {
    let ref;
    try { ref=subject.parseRepository(world.input); }
    catch (error) { if (!(error instanceof subject.InputError)) throw error; }
    if (ref) {
      accepted+=1;
      if (!world.expected || ref.owner!==world.owner || ref.repo!==world.repo) { differences+=1;continue; }
      const api=new URL(subject.apiRepositoryUrl(ref));
      const web=new URL(subject.repositoryUrl(ref));
      if (api.origin!=='https://api.github.com'||web.origin!=='https://github.com'||
          decodeURIComponent(api.pathname)!=='/repos/'+world.owner+'/'+world.repo||
          decodeURIComponent(web.pathname)!=='/'+world.owner+'/'+world.repo||
          api.username||api.password||api.hash||api.search||web.username||web.password||web.hash||web.search) differences+=1;
    } else if (world.expected) differences+=1;
  }
  return {differences,accepted};
}

// Independent table (rows raw lengths 0/1/99/100, columns absent/present Link).
const table=[[false,true],[false,true],[false,true],[true,true]];
const pageWorlds=[];
for (const p of [1,2,3,4,500]) for (const [i,n] of [0,1,99,100].entries()) for (const link of [false,true]) {
  const more=table[i][Number(link)];
  pageWorlds.push({p,n,link,expected:{nextPage:more&&p!==500?p+1:null,capped:more&&p===500}});
}
function paginationFailures(subject) {
  let differences=0;
  for (const w of pageWorlds) {
    const got=subject.pagination(w.p,w.n,w.link);
    if (got.nextPage!==w.expected.nextPage||got.capped!==w.expected.capped) differences+=1;
  }
  return differences;
}

// Literal independent count/status and preview-subset table. Positive
// first-page witnesses may be bounded/truncated; authoritative count is
// never inferred from the returned array.
const aheadDomain=[0,1,2,20,21,25];
const behindDomain=[0,1,2];
const lengthDomain=[0,1,2,19,20,21];
const totalDomain=[0,1,2,20,21,25];
const statusRows=[
  ['identical','behind','behind'],
  ['ahead','diverged','diverged'],
  ['ahead','diverged','diverged'],
  ['ahead','diverged','diverged'],
  ['ahead','diverged','diverged'],
  ['ahead','diverged','diverged']
];
const allowedLengths=[
  [0], [1], [1,2], [1,2,19,20], [1,2,19,20], [1,2,19,20]
];
const commits=Array.from({length:21},(_,i)=>({
  sha:i.toString(16).padStart(40,'0'),commit:{message:'Synthetic '+i}
}));
const compareWorlds=[];
for (const [i,a] of aheadDomain.entries()) for (const [j,b] of behindDomain.entries()) {
  for (const status of ['identical','ahead','behind','diverged']) for (const total of totalDomain) for (const n of lengthDomain) {
    compareWorlds.push({
      data:{ahead_by:a,behind_by:b,total_commits:total,status,commits:commits.slice(0,n)},
      expected:status===statusRows[i][j]&&total===a&&allowedLengths[i].includes(n)
    });
  }
}
function comparisonFailures(subject) {
  let differences=0;
  for (const w of compareWorlds) {
    let got;
    try { got=subject.normalizeComparison(w.data); }
    catch(error){if(!(error instanceof subject.DataError))throw error;}
    if (!!got!==w.expected || (got&&(got.status!==w.data.status||got.ahead!==w.data.ahead_by||
         got.behind!==w.data.behind_by||got.totalCommits!==w.data.total_commits||
         got.commits.length!==w.data.commits.length))) differences+=1;
  }
  return differences;
}

// Reference operation identity oracle: an explicit diagonal table, plus the
// product of independent upstream/compare identity dimensions.
const diagonal=[[true,false,false],[false,true,false],[false,false,true]];
function generationFailures(subject) {
  let failures=0, listAccept=0, compareAccept=0;
  for (let a=0;a<3;a++) for (let b=0;b<3;b++) {
    const expected=diagonal[a][b];
    const admitted=subject.isCurrent(a,b);
    if (admitted!==expected) failures+=1;
    if (admitted) listAccept+=1;
    for(let c=0;c<3;c++)for(let d=0;d<3;d++){
      const result=subject.isCurrent(a,b,c,d);
      if(result!==(expected&&diagonal[c][d]))failures+=1;
      if(result)compareAccept+=1;
    }
  }
  return {failures,listAccept,compareAccept};
}
function lineageFailures(subject) {
  const u=subject.normalizeRepository(repository('acme/widgets'));
  // Known parent identity is the tuple (canonical full_name, numeric id).
  // Missing parent in a list is allowed, but absent/partial/contradictory
  // detail must not authorize comparison. These literal result pairs are
  // independent of the implementation's representation.
  const children=[
    [fork('forker/widgets'),true,true],
    [fork('forker/widgets',{parent:{id:1,full_name:'ACME/WIDGETS'}}),true,true],
    [fork('forker/widgets',{parent:{id:1,full_name:'other/widgets'}}),false,false],
    [fork('forker/widgets',{parent:{id:99,full_name:'acme/widgets'}}),false,false],
    [fork('forker/widgets',{parent:{full_name:'acme/widgets'}}),false,false],
    [fork('forker/widgets',{parent:{id:'1',full_name:'acme/widgets'}}),false,false],
    [fork('forker/widgets',{parent:undefined}),false,true],
    [fork('forker/widgets',{parent:null}),false,true],
    [fork('forker/widgets',{parent:{id:1,full_name:'acme/widgets',name:'other'}}),false,false],
    [fork('forker/widgets',{parent:{id:1,full_name:'acme/widgets',owner:{login:'other'}}}),false,false],
    [fork('forker/widgets',{fork:false}),false,false],
    [fork('acme/widgets',{id:1}),false,false],
    [fork('forker/widgets',{id:1}),false,false]
  ];
  let differences=0;
  for (const [raw,directExpected,listExpected] of children) {
    let direct=false;
    try { direct=subject.directFork(u,subject.normalizeRepository(raw)); }
    catch(error){if(!(error instanceof subject.DataError))throw error;}
    const listed=subject.normalizeForkPage([raw],u).rows.length===1;
    if(direct!==directExpected||listed!==listExpected)differences+=1;
  }
  return differences;
}
function mergeFailures(subject) {
  const first=subject.normalizeRepository(fork('one/widgets',{id:2}));
  const incoming=[
    subject.normalizeRepository(fork('ONE/WIDGETS',{id:9})),
    subject.normalizeRepository(fork('renamed/widgets',{id:2})),
    subject.normalizeRepository(fork('new/widgets',{id:10}))
  ];
  const result=subject.mergeForks([first],incoming);
  return result.rows.map(x=>x.id).join(',')==='2,10'&&result.duplicates===2?0:1;
}

const p=parserFailures(actual), g=generationFailures(actual);
assert.equal(p.differences,0);
assert.equal(p.accepted,80); // 4 valid owners × 5 valid repos × 4 valid wrappers
assert.equal(paginationFailures(actual),0);
assert.equal(pageWorlds.filter(x=>x.expected.nextPage!==null).length,20);
assert.equal(pageWorlds.filter(x=>x.expected.capped).length,5);
assert.equal(comparisonFailures(actual),0);
assert.equal(compareWorlds.length,2592);
assert.equal(compareWorlds.filter(x=>x.expected).length,48);
assert.deepEqual(g,{failures:0,listAccept:3,compareAccept:9});
assert.equal(lineageFailures(actual),0);
assert.equal(mergeFailures(actual),0);

// Mutants modify actual source in memory, instantiate an independent module,
// and must produce an observed semantic counterexample (no disk writes).
const source=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
const controls=[
  ['host widening','github\\.com','[^/]+',s=>parserFailures(s).differences],
  ['dot path admission'," || repo === '.' || repo === '..'",'',s=>parserFailures(s).differences],
  ['page cap removed','possibleNext && page < MAX_PAGES','possibleNext',paginationFailures],
  ['status inconsistency admitted','data.status !== expected || ','',comparisonFailures],
  ['stale compare admitted','generation === captured && compareGeneration === capturedCompare','generation === captured || compareGeneration === capturedCompare',s=>generationFailures(s).failures],
  ['lineage name unchecked','sameRepository(upstream.ref, fork.parent.ref) &&','',lineageFailures],
  ['lineage numeric ID unchecked','fork.parent.id === upstream.id &&\n    ','',lineageFailures],
  ['provider total mismatch admitted','data.total_commits !== data.ahead_by ||\n      ','',comparisonFailures],
  ['empty positive first page admitted',' ||\n      (data.ahead_by > 0 && data.commits.length === 0)','',comparisonFailures],
  ['subset exceeds total admitted','data.commits.length > data.total_commits ||\n      ','',comparisonFailures],
  ['comparison page cap removed',' || data.commits.length > COMMIT_PAGE_SIZE','',comparisonFailures],
  ['duplicate name unchecked',' || names.has(key)','',mergeFailures]
];
for(const [label,old,replacement,detect] of controls){
  assert.equal(source.split(old).length,2,label+' mutation must target exactly one occurrence');
  const changed=source.replace(old,replacement);
  const module=await import('data:text/javascript;base64,'+Buffer.from(changed).toString('base64'));
  assert.ok(detect(module)>0,label+' must yield a semantic counterexample');
}
console.log('PASS: '+parserWorlds.length+' parser/origin worlds ('+p.accepted+' accept); '+pageWorlds.length+
  ' pagination worlds (20 continue, 5 capped); '+compareWorlds.length+' comparison worlds (48 accept); '+
  '90 generation worlds (3 list/9 compare admits); 13 lineage pairs and 3 duplicate witnesses; '+controls.length+'/'+controls.length+' actual source mutants detected.');

await import('./share-check.mjs');

await import('./pages-release-check.mjs');

await import('./pages-recheck.mjs');

await import('./promising-check.mjs');

await import('./precise-check.mjs');

await import('./network-check.mjs');

await import('./scale-locator-check.mjs');

await import('./rate-check.mjs');

await import("./handoff-check.mjs");

await import('./revival-check.mjs');

await import('./revival-threshold-check.mjs');
