import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as actual from '../src/core.mjs';
import {repository,fork} from '../tests/fixtures.mjs';

const now=Date.UTC(2027,0,1), day=86400000;
const iso=ms=>new Date(ms).toISOString();
const choices=[30,60,90,180,365];
const rawUp=(age,archived=false)=>repository('acme/widgets',{archived,pushed_at:age===null?null:iso(now-age)});
const empty=new Map();
function verify(api){
  let worlds=0,misses=0,fp=0,fn=0,positives=0;
  const expect=(got,want)=>{
    worlds++; if(got!==want){misses++;if(typeof want==='boolean'){if(got)fp++;else fn++;}}
    if(want===true)positives++;
  };
  const u=age=>api.normalizeRepository(rawUp(age));
  const recent=api.normalizeRepository(fork('quiet/widgets',{id:2,pushed_at:iso(now-day),stargazers_count:0}));
  const popular=api.normalizeRepository(fork('popular/widgets',{id:3,pushed_at:iso(now),stargazers_count:999}));
  const old=api.normalizeRepository(fork('old/widgets',{id:4,pushed_at:iso(now-91*day)}));
  const rows=[popular,recent,old];
  const shortlist=(up,days,receipts=empty)=>api.revivalForks(up,rows,'',false,false,now,empty,'',receipts,false,days);
  expect(api.UPSTREAM_STALE_DAYS,30);
  expect(JSON.stringify(api.UPSTREAM_STALE_OPTIONS),JSON.stringify(choices));
  expect(Object.isFrozen(api.UPSTREAM_STALE_OPTIONS),true);
  // Independent literal boundary relation: for each threshold, the last
  // instant at/below the threshold is active; the first millisecond older is stale.
  for(const days of choices){
    for(const [offset,expected] of [[-1,'active'],[0,'active'],[1,'stale']]){
      const up=u(days*day+offset);
      expect(api.revivalUpstream(up,now,days),expected);
      expect(shortlist(up,days).length>0,expected==='stale');
    }
    for(const [up,expected] of [
      [u(null),'unknown'],[u(-day),'unknown'],[api.normalizeRepository(rawUp(null,true)),'archived'],
      [api.normalizeRepository(rawUp(-day,true)),'archived']
    ]){
      expect(api.revivalUpstream(up,now,days),expected);
      expect(shortlist(up,days).length>0,expected==='archived');
    }
    expect(api.revivalUpstream(u(days*day+1),NaN,days),'unknown');
  }
  for(const invalid of [0,29,31,366,NaN,Infinity,'30','030','30.0',null,{},true]){
    expect(api.revivalUpstream(u(400*day),now,invalid),'unknown');
    expect(shortlist(u(400*day),invalid).length,0);
    expect(shortlist(api.normalizeRepository(rawUp(null,true)),invalid).length,0);
  }
  expect(api.revivalUpstream(u(31*day),now),'stale');
  expect(api.revivalUpstream(u(30*day),now),'active');
  const actualCase=u(70*day+1);
  const providerCompare=(up,f=recent)=>({upstream:up,fork:f,observedAt:now,refs:null,
    comparison:api.normalizeComparison({status:'ahead',ahead_by:1,behind_by:0,total_commits:1,
      commits:[{sha:'a'.repeat(40),commit:{message:'Synthetic',author:{date:iso(now-day)}}}]})});
  const receipt=api.revivalObservation(providerCompare(actualCase));
  expect(Boolean(receipt),true);
  // Compare receipts admitted even while the upstream is active at every threshold.
  const active=u(day);
  expect(Boolean(api.revivalObservation(providerCompare(active))),true);
  expect(Boolean(api.revivalObservation(providerCompare(u(null)))),true);
  if(receipt){
    const receipts=new Map([[recent.id,receipt]]);
    const project=api.createForkProjection();
    const projected=days=>project(rows,[],'','revival',false,false,now,empty,'',actualCase,receipts,false,days).rows;
    for(const [days,rank] of [[90,''],[30,'2,3'],[365,''],[60,'2,3'],[180,''],[30,'2,3']]){
      expect(shortlist(actualCase,days,receipts).map(x=>x.id).join(','),rank);
      expect(projected(days).map(x=>x.id).join(','),rank);
      expect(Boolean(api.revivalEvidence(actualCase,recent,now,receipts,days)?.recent),rank!=='');
    }
    const targeted=[];
    const args=days=>[rows,targeted,'','revival',false,false,now,empty,'',actualCase,receipts,false,days];
    const first=project(...args(30));expect(project(...args(30))===first,true);
    expect(project(...args(90))===first,false);
    expect(project(...args(90)).rows.length,0);
    expect(project(...args(30)).rows.map(x=>x.id).join(','),'2,3');
    expect(project(rows,targeted,'','promising',false,false,now,empty,'',actualCase,receipts,false,365).rows.length,3);
    for(const days of choices){
      expect(api.revivalEvidence({...actualCase,id:999},recent,now,receipts,days),null);
      expect(api.revivalEvidence(actualCase,{...recent,defaultBranch:'different'},now,receipts,days),null);
      expect(api.revivalEvidence(actualCase,recent,now+1,receipts,days),null);
      expect(api.revivalForks(actualCase,rows,'',false,false,now,empty,'',receipts,true,days).length,0);
    }
    expect(shortlist(actualCase,null,receipts).length,0);
    expect(shortlist(actualCase,30,empty).map(x=>x.id).join(','),'3,2');
  }
  return {worlds,misses,fp,fn,positives};
}
const outcome=verify(actual);
assert.equal(outcome.misses,0); assert.ok(outcome.positives>0);
const code=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
const mutants=[
  ['UPSTREAM_STALE_DAYS = 30','UPSTREAM_STALE_DAYS = 180'],
  ['[30,60,90,180,365]','[30,60,90,180]'],
  ['|| !UPSTREAM_STALE_OPTIONS.includes(staleDays)',''],
  ['upstreamPush > now','false'],
  ['now - upstreamPush > staleDays * DAY_MS','now - upstreamPush >= staleDays * DAY_MS'],
  ['now - upstreamPush > staleDays * DAY_MS','now - upstreamPush > 180 * DAY_MS'],
  ['!recentFork(upstream,fork,at)','!candidate(upstream,fork,at,90)'],
  ['candidate(upstream,row,now,staleDays)||!o','candidate(upstream,row,now,180)||!o'],
  ['revivalUpstream(upstream,now,staleDays)))return [];','revivalUpstream(upstream,now,365)))return [];'],
  ['commitQuery,receipts,blocked,staleDays):promisingForks','commitQuery,receipts,blocked,30):promisingForks'],
  ['args.every((value,i)=>value===previous[i])','args.every((value,i)=>i===12||value===previous[i])']
];
for(const [before,after] of mutants){
  assert.equal(code.split(before).length,2,before);
  const changed=await import('data:text/javascript;base64,'+Buffer.from(code.replace(before,after)).toString('base64'));
  assert.ok(verify(changed).misses>0,'surviving mutant: '+before);
}
console.log('Revival threshold PASS '+JSON.stringify(outcome)+'; '+mutants.length+'/'+mutants.length+' actual source mutants detected.');