import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as actual from '../src/core.mjs';
import {repository,fork} from '../tests/fixtures.mjs';

const now=Date.UTC(2026,6,1);
const date=days=>new Date(now-days*86400000).toISOString();
const ups=[
  [true,null,'archived',true],[false,date(181),'stale',true],
  [false,date(180),'active',false],[false,date(0),'active',false],
  [false,null,'unknown',false],[false,date(-1),'unknown',false],
  [false,'2026-02-30T00:00:00Z','unknown',false]
];
const pushes=[
  [false,date(0),true],[false,date(90),true],[false,date(91),false],
  [false,null,false],[false,date(-1),false],[true,date(0),false]
];
const upstream=(api,archived,pushed_at)=>api.normalizeRepository(repository('acme/widgets',{archived,pushed_at}));
const row=(api,id,archived,pushed_at,stars=0,extra={})=>api.normalizeRepository(fork('fixture'+id+'/widgets',{id,archived,pushed_at,stargazers_count:stars,...extra}));
const compare=(api,u,r,dates,ahead=dates.length,behind=0,extra={})=>{
  const status=ahead?behind?'diverged':'ahead':behind?'behind':'identical';
  const c=api.normalizeComparison({status,ahead_by:ahead,behind_by:behind,total_commits:ahead,
    commits:dates.map((date,i)=>({sha:(i+1).toString(16).padStart(40,'0'),commit:{message:'Fixture',author:{date}}}))});
  return {upstream:u,fork:r,comparison:c,observedAt:now,refs:null,...extra};
};
const empty=new Map();
const filter=(api,u,rows,receipts=empty,blocked=false)=>api.revivalForks(u,rows,'',false,false,now,empty,'',receipts,blocked);
function verify(api){
  let misses=0,fp=0,fn=0,worlds=0,positives=0;
  const check=(got,want)=>{worlds++;if(got!==want){misses++;if(typeof want==='boolean'){if(got)fp++;else fn++;}}if(want===true)positives++;};
  for(const [ua,ud,status,eligible] of ups){
    const u=upstream(api,ua,ud);
    check(api.revivalUpstream(u,now),status);
    for(const [fa,fd,recent] of pushes){
      const r=row(api,2,fa,fd);
      for(const blocked of [false,true])check(filter(api,u,[r],empty,blocked).length===1,eligible&&recent&&!blocked);
    }
  }
  const u=upstream(api,true,null),a=row(api,2,false,date(1),0),b=row(api,3,false,date(0),999),c=row(api,4,false,date(1),500);
  const evidence=[
    [[],0,0,false,false,null],[[],0,1,false,false,null],
    [[date(90)],1,0,true,false,now-90*86400000],
    [[date(91)],1,0,false,false,now-91*86400000],
    [[date(-1)],1,0,false,true,null],[[null],1,0,false,true,null],
    [[date(1),null],2,1,true,true,now-86400000],
    [[date(91),date(2)],5,1,true,true,now-2*86400000],
    [[date(100)],4,0,false,true,now-100*86400000]
  ];
  for(const [dates,ahead,behind,recent,partial,latest] of evidence){
    const o=api.revivalObservation(compare(api,u,a,dates,ahead,behind));
    check(Boolean(o),true);
    if(!o)continue;
    check(o.partial,partial);check(o.latest,latest);
    check(Boolean(api.revivalEvidence(u,a,now,new Map([[a.id,o]]))?.recent),recent);
  }
  const o=api.revivalObservation(compare(api,u,a,[date(1)],1,2));
  if(o){
    const map=new Map([[a.id,o]]);
    check(filter(api,u,[c,b,a],map).map(x=>x.id).join(','),'2,3,4');
    check(filter(api,u,[c,b,a]).map(x=>x.id).join(','),'3,2,4');
    check(api.revivalEvidence(u,a,now,new Map([[a.id,{...o,at:now-1}]])),null);
    for(const modified of [
      {...o,upstreamId:999},{...o,upstreamName:'wrong/widgets'},{...o,baseBranch:'other'},
      {...o,forkId:999},{...o,forkName:'wrong/widgets'},{...o,headBranch:'other'}
    ])check(api.revivalEvidence(u,a,now,new Map([[a.id,modified]])),null);
    check(api.revivalEvidence(u,{...a,archived:true},now,map),null);
    check(api.revivalObservation(compare(api,u,a,[date(1)],1,0,{refs:{base:{kind:'branch',name:'main'},head:{kind:'default',name:'main'}}})),null);
    check(api.revivalObservation(compare(api,u,{...a,parent:null},[date(1)])),null);
    check(api.revivalObservation(compare(api,u,{...a,archived:true},[date(1)])),null);
    const invalid=compare(api,u,a,[date(1),date(2)]);
    check(api.revivalObservation({...invalid,comparison:{...invalid.comparison,commits:[invalid.comparison.commits[0],invalid.comparison.commits[0]]}}),null);
    check(api.revivalObservation({...invalid,comparison:{...invalid.comparison,totalCommits:999}}),null);
    check(filter(api,u,[{...a,parent:{id:999,ref:u.ref}}]).length,0);
    check(filter(api,u,[{...a,isFork:false,parent:null}]).length,0);
  }else misses++;
  check(filter(api,u,[a,b,c],empty,true).length,0);
  return {misses,fp,fn,worlds,positives};
}
const result=verify(actual);
assert.equal(result.misses,0);
assert.ok(result.positives>0);
const source=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
const mutants=[
  ["now - upstreamPush > UPSTREAM_STALE_DAYS","now - upstreamPush >= UPSTREAM_STALE_DAYS"],
  ["upstreamPush === null || upstreamPush > now","upstreamPush === null"],
  ["row.archived === false && row.id","row.id"],
  ["(row.parent === null || directFork(upstream,row))","true"],
  ["row.isFork === true && row.archived","row.archived"],
  ["|| !candidate(upstream,fork,at)",""],
  ["refs.base.kind!=='default'||",""],
  ["date===null||date>at","date===null"],
  ["comparison.commits.length!==comparison.ahead||unknown>0","comparison.commits.length!==comparison.ahead"],
  ["o.at<now||",""],
  ["o.upstreamId!==upstream.id||",""],
  ["o.forkName.toLowerCase()!==row.ref.fullName.toLowerCase()||",""],
  ["Number(Boolean(evidence.get(b)?.recent))-Number(Boolean(evidence.get(a)?.recent))||",""],
  ["||seen.has(commit.sha.toLowerCase()))return null","||false)return null"],
  ["if(blocked||!['archived','stale']","if(!['archived','stale']"]
];
for(const [before,after] of mutants){
  assert.equal(source.split(before).length,2,before);
  const subject=await import('data:text/javascript;base64,'+Buffer.from(source.replace(before,after)).toString('base64'));
  assert.ok(verify(subject).misses>0,'surviving mutation: '+before);
}
console.log('Revival Finder PASS '+JSON.stringify(result)+'; '+mutants.length+'/'+mutants.length+' actual source mutants detected.');