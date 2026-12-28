import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRepository, validBranch, repositoryUrl, apiRepositoryUrl, apiForksUrl,
  compareApiUrl, compareWebUrl, commitWebUrl, normalizeRepository, normalizeForkPage,
  mergeForks, pagination, filterForks, directFork, normalizeComparison, InputError, DataError
} from '../src/core.mjs';
import { repository, fork, comparison } from './fixtures.mjs';

test('strict canonical repository input and optional URL clone suffix', () => {
  for (const input of ['acme/widgets',' https://github.com/acme/widgets/ ','https://github.com/acme/widgets.git']) {
    assert.deepEqual(parseRepository(input), {owner:'acme',repo:'widgets',fullName:'acme/widgets'});
  }
  assert.equal(parseRepository('a/.github').repo,'.github');
  assert.equal(parseRepository('a'.repeat(39)+'/'+ 'r'.repeat(100)).repo.length,100);
  for (const input of ['',null,'a/'.concat('x'.repeat(101)), 'a'.repeat(40)+'/r','-a/r','a-/r','a--b/r',
      'a/b/c','a/.','a/..','a/b?x','https://github.com/acme/widgets/issues',
      'https://github.com.evil.invalid/acme/widgets','http://github.com/acme/widgets',
      'https://user@github.com/acme/widgets','https://github.com:443/acme/widgets',
      'https://github.com/acme/%2e%2e','https://github.com/acme/widgets#x',
      'https://github.com/acme/widgets?x','https://github.com/acme/widgets\\x','javascript:acme/widgets']) {
    assert.throws(() => parseRepository(input), InputError, String(input));
  }
});
test('default ref validity and encoded cross-fork links', () => {
  for (const name of ['main','release/2026','v2.1','feature/tiếng-Việt','x%y']) assert.equal(validBranch(name),true,name);
  for (const name of ['',null,'@','-topic','a..b','a:b','a b','a?b','a*b','a[b','a\\b','a@{b','a//b','/a','a/','a/.hidden','a/name.lock','a.','a\nb','\ud800']) {
    assert.equal(validBranch(name),false,String(name));
  }
  const upstream = normalizeRepository(repository('acme/widgets',{ default_branch:'release/2026' }));
  const target = normalizeRepository(fork('forker/widgets',{ default_branch:'topic/v2' }));
  assert.equal(repositoryUrl(upstream.ref),'https://github.com/acme/widgets');
  assert.equal(apiRepositoryUrl(upstream.ref),'https://api.github.com/repos/acme/widgets');
  assert.equal(apiForksUrl(upstream.ref,5),'https://api.github.com/repos/acme/widgets/forks?sort=stargazers&per_page=100&page=5');
  assert.throws(() => apiForksUrl(upstream.ref,501),InputError);
  const expected = '/compare/acme%3Arelease%2F2026...forker%3Atopic%2Fv2';
  assert.equal(compareApiUrl(upstream,target),'https://api.github.com/repos/acme/widgets'+expected+'?per_page=20&page=1');
  assert.equal(compareWebUrl(upstream,target),'https://github.com/acme/widgets'+expected);
  assert.equal(commitWebUrl(target.ref,'a'.repeat(40)),'https://github.com/forker/widgets/commit/'+'a'.repeat(40));
  assert.throws(() => commitWebUrl(target.ref,'../../foo'),DataError);
});
test('public canonical identity and safe normalized data', () => {
  const upstream=normalizeRepository(repository('Acme/Widgets'),parseRepository('acme/widgets'));
  assert.equal(upstream.ref.fullName,'Acme/Widgets');
  for (const overrides of [{private:true},{visibility:'internal'},{id:0},{name:'different'},
      {owner:{login:'different'}},{default_branch:'a..b'},{stargazers_count:-1},{archived:'no'}]) {
    assert.throws(() => normalizeRepository(repository('acme/widgets',overrides)),DataError);
  }
  assert.throws(() => normalizeRepository(repository('acme/widgets'),parseRepository('other/widgets')),DataError);
  const target=normalizeRepository(fork('forker/widgets',{description:'<img src=x onerror=alert(1)>',html_url:'https://evil.invalid/'}));
  assert.equal(target.description,'<img src=x onerror=alert(1)>');
  assert.equal(repositoryUrl(target.ref),'https://github.com/forker/widgets');
  assert.equal(directFork(upstream,target),true);
  assert.deepEqual(target.parent,{id:1,ref:parseRepository('acme/widgets')});
  for (const parent of [
    undefined, null, {full_name:'acme/widgets'}, {id:9,full_name:'acme/widgets'},
    {id:1,full_name:'elsewhere/widgets'}
  ]) {
    assert.equal(directFork(upstream,normalizeRepository(fork('other/widgets',{parent}))),false);
  }
  for (const parent of [
    {id:'1',full_name:'acme/widgets'}, {id:1},
    {id:1,full_name:'acme/widgets',name:'other'},
    {id:1,full_name:'acme/widgets',owner:{login:'other'}}
  ]) {
    assert.throws(() => normalizeRepository(fork('other/widgets',{parent})),DataError);
  }
});
test('fork page normalization, duplicate identity and bounded pagination', () => {
  const upstream=normalizeRepository(repository('acme/widgets'));
  const result=normalizeForkPage([fork('forker/widgets'),fork('private/widgets',{private:true}),
    fork('wrong/widgets',{fork:false}),fork('other/widgets',{id:3,parent:{full_name:'other/parent'}}),
    fork('second/widgets',{id:4,parent:undefined})],upstream);
  assert.equal(result.rawCount,5);
  assert.equal(result.skipped,3);
  assert.equal(result.rows.length,2);
  assert.equal(result.rows[1].parent,null);
  const lineagePage=normalizeForkPage([
    fork('good/widgets',{id:6,parent:{id:1,full_name:'ACME/WIDGETS'}}),
    fork('missing/widgets',{id:7,parent:{full_name:'acme/widgets'}}),
    fork('wrongid/widgets',{id:8,parent:{id:9,full_name:'acme/widgets'}}),
    fork('omitted/widgets',{id:9,parent:undefined})
  ],upstream);
  assert.deepEqual(lineagePage.rows.map(x=>x.id),[6,9]);
  assert.equal(lineagePage.skipped,2);
  const duplicateName=normalizeRepository(fork('FORKER/WIDGETS',{id:99}));
  const merged=mergeForks(result.rows,[duplicateName,normalizeRepository(fork('renamed/widgets',{id:2})),
    normalizeRepository(fork('third/widgets',{id:5}))]);
  assert.equal(merged.duplicates,2);
  assert.equal(merged.rows.length,3);
  assert.deepEqual(pagination(1,100,false),{nextPage:2,capped:false});
  assert.deepEqual(pagination(1,9,true),{nextPage:2,capped:false});
  assert.deepEqual(pagination(500,100,true),{nextPage:null,capped:true});
  assert.deepEqual(pagination(500,0,false),{nextPage:null,capped:false});
  assert.throws(() => pagination(501,1,true),DataError);
});
test('loaded-only sort and filters do not mutate original list', () => {
  const rows=[
    normalizeRepository(fork('zeta/widgets',{id:2,stargazers_count:2,description:'Ocean',archived:true})),
    normalizeRepository(fork('alpha/widgets',{id:3,stargazers_count:10,language:'Python',pushed_at:'2026-01-03T00:00:00Z'})),
    normalizeRepository(fork('beta/widgets',{id:4,stargazers_count:10,language:'Python',pushed_at:null}))
  ];
  assert.deepEqual(filterForks(rows,'','stars',false).map(x=>x.ref.owner),['alpha','beta','zeta']);
  assert.deepEqual(filterForks(rows,'python','pushed',true).map(x=>x.ref.owner),['alpha','beta']);
  assert.deepEqual(filterForks(rows,'ocean','name',true),[]);
  assert.equal(rows[0].ref.owner,'zeta');
});
test('comparison authoritative status/counts and commit metadata', () => {
  const result=normalizeComparison(comparison());
  assert.deepEqual([result.status,result.ahead,result.behind,result.totalCommits],['diverged',2,1,2]);
  assert.equal(result.commits[0].message,'First commit');
  assert.equal(result.commits[1].author,'');
  for (const overrides of [{status:'ahead'},{ahead_by:-1},{behind_by:Infinity},{total_commits:0},
      {commits:[{sha:'wrong',commit:{message:'x'}}]},{commits:[comparison().commits[0],comparison().commits[0]]}]) {
    assert.throws(() => normalizeComparison(comparison(overrides)),DataError);
  }
});

test('comparison preserves provider totals and refuses contradictory first-page subsets', () => {
  const entries=Array.from({length:20},(_,i)=>({sha:i.toString(16).padStart(40,'0'),commit:{message:'Fixture '+i}}));
  const valid=[
    {ahead_by:0,behind_by:0,status:'identical',total_commits:0,commits:[]},
    {ahead_by:0,behind_by:2,status:'behind',total_commits:0,commits:[]},
    {ahead_by:25,behind_by:0,status:'ahead',total_commits:25,commits:entries},
    {ahead_by:100,behind_by:2,status:'diverged',total_commits:100,commits:entries.slice(0,1)}
  ];
  for (const row of valid) {
    const result=normalizeComparison(row);
    assert.equal(result.ahead,row.ahead_by);
    assert.equal(result.behind,row.behind_by);
    assert.equal(result.totalCommits,row.total_commits);
    assert.equal(result.commits.length,row.commits.length);
  }
  for (const row of [
    {ahead_by:0,behind_by:0,status:'identical',total_commits:1,commits:entries.slice(0,1)},
    {ahead_by:0,behind_by:2,status:'behind',total_commits:1,commits:[]},
    {ahead_by:0,behind_by:0,status:'identical',total_commits:0,commits:entries.slice(0,1)},
    {ahead_by:2,behind_by:0,status:'ahead',total_commits:1,commits:entries.slice(0,1)},
    {ahead_by:2,behind_by:0,status:'ahead',total_commits:3,commits:entries.slice(0,1)},
    {ahead_by:2,behind_by:1,status:'diverged',total_commits:2,commits:[]},
    {ahead_by:1,behind_by:0,status:'ahead',total_commits:1,commits:entries.slice(0,2)},
    {ahead_by:25,behind_by:0,status:'ahead',total_commits:25,commits:[...entries,{sha:'f'.repeat(40),commit:{message:'Beyond cap'}}]}
  ]) assert.throws(() => normalizeComparison(row),DataError);
});

test('local sort orders break ties by name and put unknown dates last', () => {
  const early = '2026-01-01T00:00:00Z', late = '2026-01-02T00:00:00Z';
  const rows = [
    ['alpha', 2, 8, null, early],
    ['bravo', 9, 3, early, null],
    ['charlie', 2, 5, late, late],
    ['delta', 9, 8, late, null],
    ['echo', 5, 1, null, late]
  ].map(([owner, stars, forks, pushed, updated], index) => normalizeRepository(fork(owner + '/widgets', {
    id: index + 2, stargazers_count: stars, forks_count: forks,
    pushed_at: pushed, updated_at: updated, archived: owner === 'bravo'
  })));

  const cases = [
    ['stars', false, ['bravo', 'delta', 'echo', 'alpha', 'charlie']],
    ['forks', false, ['alpha', 'delta', 'charlie', 'bravo', 'echo']],
    ['pushed', false, ['charlie', 'delta', 'bravo', 'alpha', 'echo']],
    ['updated', false, ['charlie', 'echo', 'alpha', 'bravo', 'delta']],
    ['name', false, ['alpha', 'bravo', 'charlie', 'delta', 'echo']],
    ['stars', true, ['delta', 'echo', 'alpha', 'charlie']]
  ];
  for (const input of [rows, [...rows].reverse(), [rows[3], rows[0], rows[4], rows[2], rows[1]]]) {
    const before = structuredClone(input);
    for (const [sort, hideArchived, expected] of cases) {
      const result = filterForks(input, '', sort, hideArchived);
      assert.deepEqual(result.map(row => row.ref.fullName), expected.map(owner => owner + '/widgets'), sort);
      assert.deepEqual(input, before, sort + ' mutated input');
    }
  }
});
