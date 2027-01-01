export const PAGE_SIZE = 100;
export const MAX_PAGES = 500;
export const NETWORK_BATCH_PAGES = 10;
// Only a user-started batch can invoke this decision. Unknown rate headers
// do not grant more than the explicit batch budget.
export function networkDecision({nextPage, remaining, attempted, canceled, failed}) {
  if (canceled) return 'stopped';
  if (failed) return 'error';
  if (nextPage === null) return 'finished';
  if (remaining === 0) return 'rate';
  if (attempted >= NETWORK_BATCH_PAGES) return 'batch';
  if (!Number.isInteger(nextPage)||nextPage<1||nextPage>MAX_PAGES) return 'error';
  return 'continue';
}
export const COMMIT_PAGE_SIZE = 20;

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const PAIR = /^([^/]+)\/([^/]+)$/;
const GITHUB_URL = /^https:\/\/github\.com\/([^/?#]+)\/([^/?#]+)\/?$/i;

export class InputError extends Error {}
export class DataError extends Error {}

export function parseRepository(input) {
  if (typeof input !== 'string') throw new InputError('Enter an owner/repository or a GitHub URL.');
  const value = input.trim();
  if (!value || value.length > 256) throw new InputError('Enter an owner/repository or a GitHub URL.');
  const url = GITHUB_URL.exec(value);
  const match = url || PAIR.exec(value);
  if (!match) throw new InputError('Use owner/repository or https://github.com/owner/repository.');
  const owner = match[1];
  const repo = url && match[2].endsWith('.git') ? match[2].slice(0, -4) : match[2];
  if (!OWNER.test(owner) || owner.includes('--') || !REPO.test(repo) || repo === '.' || repo === '..') {
    throw new InputError('That owner or repository name is not valid.');
  }
  return Object.freeze({ owner, repo, fullName: owner + '/' + repo });
}

// Sharing is a local navigation hint, never an API request or an authority.
// Accept only the exact canonical fragment emitted by the share action.
export function repositoryFromFragment(fragment) {
  if (typeof fragment !== 'string' || !fragment.startsWith('#repo=') || fragment.length > 148) return null;
  try {
    const encoded = fragment.slice(6);
    const decoded = decodeURIComponent(encoded);
    const ref = parseRepository(decoded);
    return ref.fullName === decoded && encodeURIComponent(decoded) === encoded ? ref : null;
  } catch { return null; }
}
export function repositoryShareUrl(address, input) {
  const ref = parseRepository(input);
  const url = new URL(address);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new InputError('Share links require an HTTP(S) page.');
  // Keep the deployed path, but never carry unrelated query parameters or hash.
  url.search = '';
  url.hash = '#repo=' + encodeURIComponent(ref.fullName);
  return url.href;
}

export function sameRepository(a, b) {
  return a.fullName.toLowerCase() === b.fullName.toLowerCase();
}

export function validBranch(value) {
  if (typeof value !== 'string' || !value || value.length > 255 ||
      value === '@' || value.startsWith('-') || value.endsWith('.') ||
      /[\x00-\x20\x7f~^:?*\\[]/.test(value) || value.includes('..') || value.includes('@{')) {
    return false;
  }
  if (value.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock'))) return false;
  try { encodeURIComponent(value); return true; } catch { return false; }
}

function repoSegment(ref) {
  const canonical = parseRepository(ref.fullName);
  if (canonical.owner !== ref.owner || canonical.repo !== ref.repo) throw new InputError('Invalid repository reference.');
  return encodeURIComponent(canonical.owner) + '/' + encodeURIComponent(canonical.repo);
}

export function repositoryUrl(ref) {
  return 'https://github.com/' + repoSegment(ref);
}
export function apiRepositoryUrl(ref) {
  return 'https://api.github.com/repos/' + repoSegment(ref);
}
export function apiForksUrl(ref, page) {
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGES) throw new InputError('Fork page limit exceeded.');
  return apiRepositoryUrl(ref) + '/forks?sort=stargazers&per_page=' + PAGE_SIZE + '&page=' + page;
}
function comparePath(upstream, fork) {
  if (!validBranch(upstream.defaultBranch) || !validBranch(fork.defaultBranch)) throw new DataError('A default branch is not usable.');
  repoSegment(upstream.ref);
  repoSegment(fork.ref);
  const base = encodeURIComponent(upstream.ref.owner + ':' + upstream.defaultBranch);
  const head = encodeURIComponent(fork.ref.owner + ':' + fork.defaultBranch);
  return '/compare/' + base + '...' + head;
}
export function compareWebUrl(upstream, fork) {
  return repositoryUrl(upstream.ref) + comparePath(upstream, fork);
}
export function compareApiUrl(upstream, fork) {
  return apiRepositoryUrl(upstream.ref) + comparePath(upstream, fork) + '?per_page=' + COMMIT_PAGE_SIZE + '&page=1';
}
export function commitWebUrl(ref, sha) {
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(sha)) throw new DataError('Invalid commit identity.');
  return repositoryUrl(ref) + '/commit/' + sha;
}
export const MAX_COMPARE_PAGES = 5;
export const FILE_PREVIEW_LIMIT = 30;
const FULL_SHA = /^[0-9a-f]{40}$/i;

// Select kind explicitly; do not interpret a branch that resembles a SHA.
export function refChoice(kind, value) {
  if (kind === 'default' && value === '') return Object.freeze({kind,value});
  if (kind === 'branch' && validBranch(value)) return Object.freeze({kind,value});
  if (kind === 'sha' && typeof value === 'string' && FULL_SHA.test(value))
    return Object.freeze({kind,value:value.toLowerCase()});
  throw new InputError('Choose a valid branch or a complete 40-character commit SHA.');
}
export function refResolutionUrl(repo, choice) {
  const checked = refChoice(choice.kind, choice.value);
  const value = checked.kind === 'default' ? repo.defaultBranch : checked.value;
  if (checked.kind !== 'sha' && !validBranch(value)) throw new DataError('Branch is not usable.');
  return apiRepositoryUrl(repo.ref) + (checked.kind === 'sha' ? '/git/commits/' : '/branches/') + encodeURIComponent(value);
}
export function resolvedRef(repo, choice, data) {
  const checked = refChoice(choice.kind,choice.value);
  const name = checked.kind === 'default' ? repo.defaultBranch : checked.value;
  const sha = checked.kind === 'sha' ? data?.sha : data?.commit?.sha;
  if (typeof sha !== 'string' || !FULL_SHA.test(sha) ||
      (checked.kind === 'sha' ? sha.toLowerCase() !== name : data?.name !== name))
    throw new DataError('GitHub returned a different branch or commit identity.');
  return Object.freeze({repoId:repo.id,repoName:repo.ref.fullName,kind:checked.kind,name,sha:sha.toLowerCase()});
}
function pinnedPath(upstream,fork,refs) {
  if (!directFork(upstream,fork) || refs.base.repoId !== upstream.id || refs.head.repoId !== fork.id ||
      refs.base.repoName.toLowerCase() !== upstream.ref.fullName.toLowerCase() ||
      refs.head.repoName.toLowerCase() !== fork.ref.fullName.toLowerCase() ||
      typeof refs.base.sha !== 'string' || typeof refs.head.sha !== 'string' ||
      !FULL_SHA.test(refs.base.sha) || !FULL_SHA.test(refs.head.sha))
    throw new DataError('Pinned comparison identity changed.');
  return '/compare/'+encodeURIComponent(upstream.ref.owner+':'+refs.base.sha)+'...'+encodeURIComponent(fork.ref.owner+':'+refs.head.sha);
}
export function pinnedApiUrl(upstream,fork,refs,page) {
  if (!Number.isInteger(page)||page<1||page>MAX_COMPARE_PAGES) throw new InputError('Comparison page limit exceeded.');
  return apiRepositoryUrl(upstream.ref)+pinnedPath(upstream,fork,refs)+'?per_page='+COMMIT_PAGE_SIZE+'&page='+page;
}
export function pinnedWebUrl(upstream,fork,refs) {
  return repositoryUrl(upstream.ref)+pinnedPath(upstream,fork,refs);
}

// The provider only reports changed files on its first comparison page;
// this is a bounded preview, not an authoritative changed-file total.
export function changedFilePreview(data) {
  if (!Array.isArray(data) || data.length > 300) return null;
  const paths = new Set();
  const files = [];
  for (const item of data) {
    if (!item || typeof item.filename !== 'string' || !item.filename || item.filename.length > 300 ||
        paths.has(item.filename) || !['added','removed','modified','renamed','copied','changed','unchanged'].includes(item.status) ||
        !natural(item.additions) || !natural(item.deletions)) return null;
    paths.add(item.filename);
    if (files.length < FILE_PREVIEW_LIMIT) files.push(Object.freeze({
      filename:item.filename,status:item.status,additions:item.additions,deletions:item.deletions
    }));
  }
  return Object.freeze({returned:data.length,files:Object.freeze(files)});
}

// Immutable refs plus unchanged provider counts and a complete page
// boundary are needed before offering another page. No Link is followed.
export function pinnedPage(data, refs, page, previous = null) {
  const incoming = normalizeComparison(data);
  if ((refs.base.sha===refs.head.sha)!==(incoming.status==='identical') ||
      incoming.commits.some(commit=>!FULL_SHA.test(commit.sha)))
    throw new DataError('Pinned SHA comparison status or commit identity is inconsistent.');
  if (typeof data.base_commit?.sha !== 'string' || data.base_commit.sha.toLowerCase() !== refs.base.sha ||
      !Number.isInteger(page) || page<1 || page>MAX_COMPARE_PAGES ||
      (page===1 ? previous!==null : !previous || previous.nextPage!==page ||
        previous.baseSha!==refs.base.sha || previous.headSha!==refs.head.sha))
    throw new DataError('Pinned comparison page identity or sequence mismatch.');
  if (previous && (previous.status!==incoming.status || previous.ahead!==incoming.ahead ||
      previous.behind!==incoming.behind || previous.totalCommits!==incoming.totalCommits))
    throw new DataError('Pinned comparison counts changed.');
  const prior = previous?.commits || [];
  const expected = Math.min(COMMIT_PAGE_SIZE,incoming.totalCommits-prior.length);
  if (incoming.commits.length > expected || (previous && incoming.commits.length !== expected))
    throw new DataError('Pinned comparison page size changed.');
  const seen = new Set(prior.map(commit=>commit.sha.toLowerCase()));
  if(incoming.commits.some(commit=>seen.has(commit.sha.toLowerCase()))) throw new DataError('Repeated commit across comparison pages.');
  const commits = Object.freeze([...prior,...incoming.commits]);
  const complete=commits.length===incoming.totalCommits;
  // BASE..HEAD is ahead-only, oldest first: BASE is excluded and HEAD
  // cannot occur until the final item of a complete nonempty comparison.
  if(commits.some(commit=>commit.sha.toLowerCase()===refs.base.sha))
    throw new DataError('Pinned base appears in ahead-only commits.');
  if(commits.some((commit,index)=>commit.sha.toLowerCase()===refs.head.sha&&(!complete||index!==commits.length-1)))
    throw new DataError('Pinned head appears before the complete final commit.');
  if(complete&&incoming.ahead>0&&commits.at(-1).sha.toLowerCase()!==refs.head.sha)
    throw new DataError('Complete comparison does not end at the pinned head.');
  return Object.freeze({...incoming,commits,page,complete,baseSha:refs.base.sha,headSha:refs.head.sha,
    nextPage:!complete&&incoming.commits.length===expected&&page<MAX_COMPARE_PAGES?page+1:null,
    capped:!complete&&page===MAX_COMPARE_PAGES});
}

export function comparisonExport(result, format) {
  if (!['json','md'].includes(format)) throw new InputError('Unknown export format.');
  const c=result.comparison, refs=result.refs;
  const report={
    observedAt:new Date(result.observedAt).toISOString(),
    lastPageAt:new Date(result.lastPageAt??result.observedAt).toISOString(),
    base:{repository:result.upstream.ref.fullName,id:result.upstream.id,kind:refs?.base.kind??'default',ref:refs?.base.name??result.upstream.defaultBranch,sha:refs?.base.sha??null},
    head:{repository:result.fork.ref.fullName,id:result.fork.id,kind:refs?.head.kind??'default',ref:refs?.head.name??result.fork.defaultBranch,sha:refs?.head.sha??null},
    status:c.status,ahead:c.ahead,behind:c.behind,totalCommits:c.totalCommits,
    commitPreview:{loaded:c.commits.length,limit:refs?MAX_COMPARE_PAGES*COMMIT_PAGE_SIZE:COMMIT_PAGE_SIZE,
      completeWithinReportedTotal:refs?c.complete:c.commits.length===c.totalCommits,pinned:Boolean(refs),
      pages:c.page??1,paginationBlocked:Boolean(result.pageBlocked),
      commits:c.commits.map(x=>({sha:x.sha,subject:x.subject,author:x.author,date:x.date}))},
    files:result.files===null?null:{returned:result.files.returned,limit:FILE_PREVIEW_LIMIT,
      exhaustive:false,preview:result.files.files},
    limits:'Public observed comparison only; no full history or file census guarantee.'
  };
  const json=JSON.stringify(report,null,2).replace(/[\u2028\u2029]/g,char=>'\\u'+char.charCodeAt(0).toString(16));
  return format==='json'?json+'\n':'# ForkLens comparison\n\nObserved public data (bounded; values quoted as JSON).\n\n'+json.split('\n').map(line=>'    '+line).join('\n')+'\n';
}

// A handoff is a local, self-declared byte/identity receipt, not independent
// provider proof. The downstream HOLD validator remains authoritative.
export function auditHandoffEligible(result, pending=false, blocked=false) {
  if (!result || pending || blocked || result.pageBlocked || !result.refs) return false;
  const {upstream,fork,refs,comparison}=result;
  return comparison.ahead>0 && comparison.commits.length>0 && upstream.id!==fork.id &&
    refs.base.sha!==refs.head.sha && /^[0-9a-f]{40}$/.test(refs.base.sha) && /^[0-9a-f]{40}$/.test(refs.head.sha);
}
export async function buildAuditHandoff(result, subtle=globalThis.crypto?.subtle) {
  if(!auditHandoffEligible(result)||!subtle)throw new DataError('A pinned additional-commit comparison and local SHA-256 are required.');
  const source=comparisonExport(result,'json');
  const report=JSON.parse(source);
  const bytes=new TextEncoder().encode(source);
  const digest=Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(!/^[0-9a-f]{64}$/.test(digest))throw new DataError('Local SHA-256 failed.');
  const identity=side=>({repository:side.repository,id:side.id,sha:side.sha});
  const manifest=JSON.stringify({schema:'forklens.audit-handoff.v1',sourceDigest:digest,
    base:identity(report.base),head:identity(report.head)},null,2)+'\n';
  return Object.freeze({source,manifest,digest});
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const safeText = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
function dateValue(value) {
  return timestamp(value) === null ? null : value;
}
function parseCanonical(value) {
  if (typeof value !== 'string' || !PAIR.test(value)) throw new DataError('Invalid repository identity returned by GitHub.');
  try {
    const parsed = parseRepository(value);
    if (parsed.fullName !== value) throw new Error();
    return parsed;
  } catch { throw new DataError('Invalid repository identity returned by GitHub.'); }
}

function sourceIdentity(value){
  if(value===undefined||value===null)return null;
  if(!isObject(value))throw new DataError('Invalid source repository identity.');
  const ref=parseCanonical(value.full_name);
  if((value.id!==undefined&&(!Number.isSafeInteger(value.id)||value.id<1))||
    (value.name!==undefined&&(typeof value.name!=='string'||value.name.toLowerCase()!==ref.repo.toLowerCase()))||
    (value.owner!==undefined&&(!isObject(value.owner)||typeof value.owner.login!=='string'||value.owner.login.toLowerCase()!==ref.owner.toLowerCase())))
    throw new DataError('Invalid source repository identity.');
  return Object.freeze({ref,id:value.id??null});
}
export function normalizeRepository(data, expectedRef) {
  if (!isObject(data) || data.private !== false || (data.visibility !== undefined && data.visibility !== 'public')) {
    throw new DataError('GitHub did not return a public repository.');
  }
  const ref = parseCanonical(data.full_name);
  if (!isObject(data.owner) || typeof data.owner.login !== 'string' || data.owner.login.toLowerCase() !== ref.owner.toLowerCase() ||
      typeof data.name !== 'string' || data.name.toLowerCase() !== ref.repo.toLowerCase() ||
      (expectedRef && !sameRepository(ref, expectedRef))) {
    throw new DataError('GitHub returned a different repository identity.');
  }
  if (!Number.isSafeInteger(data.id) || data.id < 1 || !validBranch(data.default_branch) ||
      !natural(data.stargazers_count) || !natural(data.forks_count) ||
      typeof data.archived !== 'boolean' || typeof data.fork !== 'boolean') {
    throw new DataError('Repository metadata is incomplete or invalid.');
  }
  let parent = null;
  if (data.parent !== undefined && data.parent !== null) {
    if (!isObject(data.parent)) throw new DataError('Invalid parent repository identity.');
    const parentRef = parseCanonical(data.parent.full_name);
    const parentId = data.parent.id;
    if ((parentId !== undefined && (!Number.isSafeInteger(parentId) || parentId < 1)) ||
        (data.parent.name !== undefined && (typeof data.parent.name !== 'string' ||
          data.parent.name.toLowerCase() !== parentRef.repo.toLowerCase())) ||
        (data.parent.owner !== undefined && (!isObject(data.parent.owner) ||
          typeof data.parent.owner.login !== 'string' ||
          data.parent.owner.login.toLowerCase() !== parentRef.owner.toLowerCase()))) {
      throw new DataError('Invalid parent repository identity.');
    }
    // A fork-list entry may omit lineage metadata. A supplied partial
    // parent never establishes lineage without its stable numeric ID.
    parent = Object.freeze({ ref: parentRef, id: parentId ?? null });
  }
  return Object.freeze({
    ref, id: data.id, isFork: data.fork, parent, source:sourceIdentity(data.source),
    defaultBranch: data.default_branch,
    description: safeText(data.description, 300),
    language: safeText(data.language, 60),
    stars: data.stargazers_count, forks: data.forks_count,
    pushedAt: dateValue(data.pushed_at), updatedAt: dateValue(data.updated_at),
    archived: data.archived
  });
}

export function directFork(upstream, fork) {
  return fork.isFork && fork.parent !== null && fork.parent.id === upstream.id &&
    sameRepository(upstream.ref, fork.parent.ref) &&
    !sameRepository(upstream.ref, fork.ref) && upstream.id !== fork.id;
}

// The parent establishes direct lineage; the source merely identifies a
// common root. A same-root candidate never receives comparison authority.
export function classifyForkLocator(upstream,candidate){
  const complete=x=>x!==null&&x!==undefined&&Number.isSafeInteger(x.id)&&x.id>0;
  const halfConflict=(a,b)=>complete(a)&&complete(b)&&((a.id===b.id)!==sameRepository(a.ref,b.ref));
  if(!candidate.isFork)return 'not_fork';
  if(sameForkIdentity(upstream,candidate)||halfConflict(upstream,candidate))return 'identity_conflict';
  const parent=candidate.parent,source=candidate.source,root=upstream.isFork?upstream.source:upstream;
  if(upstream.isFork&&complete(root)&&(sameForkIdentity(upstream,root)||halfConflict(upstream,root)))return 'identity_conflict';
  if(!complete(parent))return 'unknown_parent';
  if(sameForkIdentity(parent,candidate)||halfConflict(parent,candidate)||halfConflict(upstream,parent))return 'identity_conflict';
  if(complete(source)&&(sameForkIdentity(source,candidate)||halfConflict(source,candidate)||halfConflict(root,source)))
    return 'identity_conflict';
  if(directFork(upstream,candidate)){
    if(complete(root)&&source!==null&&source!==undefined&&(!complete(source)||!sameForkIdentity(root,source)))return 'source_conflict';
    return 'direct';
  }
  if(!complete(root)||!complete(source))return 'unknown_source';
  if(!sameForkIdentity(root,source))return 'different_root';
  return upstream.isFork?'same_root':'nested';
}

export function normalizeForkPage(data, upstream) {
  if (!Array.isArray(data) || data.length > PAGE_SIZE) throw new DataError('GitHub returned an invalid fork page.');
  const rows = [];
  let skipped = 0;
  for (const entry of data) {
    try {
      const fork = normalizeRepository(entry);
      if (!fork.isFork || sameRepository(fork.ref, upstream.ref) || fork.id === upstream.id ||
          (fork.parent !== null && !directFork(upstream, fork))) throw new DataError('Not a direct fork.');
      rows.push(fork);
    } catch (error) {
      if (!(error instanceof DataError)) throw error;
      skipped += 1;
    }
  }
  return { rows, skipped, rawCount: data.length };
}

// A canonical name and numeric ID form one observed identity. Exact pair
// duplicates are harmless; either half changing invalidates reconciliation.
export function sameForkIdentity(left,right){
  return left.id===right.id&&sameRepository(left.ref,right.ref);
}
export function forkIdentityConflict(existing,incoming){
  const byId=new Map(),byName=new Map();
  for(const row of [...existing,...incoming]){
    const name=row.ref.fullName.toLowerCase();
    if((byId.has(row.id)&&byId.get(row.id)!==name)||(byName.has(name)&&byName.get(name)!==row.id))return true;
    byId.set(row.id,name);byName.set(name,row.id);
  }
  return false;
}
export function mergeForks(existing, incoming) {
  const ids = new Set(existing.map(x => x.id));
  const names = new Set(existing.map(x => x.ref.fullName.toLowerCase()));
  const rows = existing.slice();
  let duplicates = 0;
  for (const fork of incoming) {
    const key = fork.ref.fullName.toLowerCase();
    if (ids.has(fork.id) || names.has(key)) { duplicates += 1; continue; }
    ids.add(fork.id);
    names.add(key);
    rows.push(fork);
  }
  return { rows, duplicates };
}

export function pagination(page, rawCount, hasLinkNext) {
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGES || !natural(rawCount) ||
      rawCount > PAGE_SIZE || typeof hasLinkNext !== 'boolean') throw new DataError('Invalid pagination state.');
  // Do not follow server-supplied links; only construct the next bounded page.
  // A full page may imply another page even if CORS hides the Link header.
  const possibleNext = hasLinkNext || rawCount === PAGE_SIZE;
  return { nextPage: possibleNext && page < MAX_PAGES ? page + 1 : null,
    capped: possibleNext && page === MAX_PAGES };
}

const nameCollator=new Intl.Collator('en',{sensitivity:'base'});
export function filterForks(rows, query, sort, activeOnly) {
  const needle = String(query).trim().toLowerCase();
  const visible = rows.filter(fork => (!activeOnly || !fork.archived) &&
    [fork.ref.fullName, fork.description, fork.language, fork.defaultBranch].some(value => value.toLowerCase().includes(needle)));
  const byName = (a, b) => nameCollator.compare(a.ref.fullName,b.ref.fullName);
  const byDate = key => (a, b) => {
    const left = timestamp(a[key]), right = timestamp(b[key]);
    if (left === null || right === null) return left === right ? byName(a,b) : left === null ? 1 : -1;
    return right - left || byName(a,b);
  };
  const comparators = {
    stars: (a, b) => b.stars - a.stars || byName(a, b),
    pushed: byDate('pushedAt'), updated: byDate('updatedAt'),
    forks: (a, b) => b.forks - a.forks || byName(a, b),
    name: byName
  };
  return visible.sort(comparators[sort] || comparators.stars);
}

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value)) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0,19) === value.slice(0,19) ? parsed : null;
}

export const RECENT_DAYS = 90;
const DAY_MS = 86_400_000;

// A single locally observed time per exploration makes the boundary stable.
// Missing, invalid or future dates are unknown, not evidence of inactivity.
function pushSignal(fork, now) {
  const pushed = timestamp(fork.pushedAt);
  if (!Number.isFinite(now) || pushed === null || pushed > now) return 'unknown';
  return now - pushed <= RECENT_DAYS * DAY_MS ? 'recent' : 'stale';
}
export function activitySignal(fork, now) {
  if (fork.archived) return 'archived';
  return pushSignal(fork,now);
}

export function comparisonObservation(upstream, fork, comparison, at, refs = null) {
  if (!Number.isFinite(at) || !directFork(upstream, fork) ||
      !Array.isArray(comparison.commits) || comparison.commits.length > COMMIT_PAGE_SIZE ||
      !natural(comparison.ahead) || !natural(comparison.behind) ||
      comparison.totalCommits !== comparison.ahead || comparison.commits.length > comparison.ahead ||
      comparison.commits.some(commit => commit.subject !== null &&
        (typeof commit.subject !== 'string' || !commit.subject || commit.subject.length > 300))) {
    throw new DataError('Comparison observation is not usable.');
  }
  return Object.freeze({
    forkId: fork.id, forkName: fork.ref.fullName, baseBranch: refs ? refs.base.name + ' @ ' + refs.base.sha.slice(0,7) : upstream.defaultBranch,
    headBranch: refs ? refs.head.name + ' @ ' + refs.head.sha.slice(0,7) : fork.defaultBranch, ahead: comparison.ahead, behind: comparison.behind, at,
    subjects: Object.freeze(comparison.commits.map(commit => commit.subject).filter(subject => subject !== null))
  });
}

export function observedComparison(row, observations) {
  const value = observations.get(row.id);
  return value && value.forkId === row.id && value.forkName.toLowerCase() === row.ref.fullName.toLowerCase() ? value : null;
}

export function promisingForks(rows, query, sort, hideArchived, hideStale, now, observations, commitQuery) {
  const needle = String(commitQuery).trim().toLowerCase();
  const visible = filterForks(rows, query, sort, hideArchived).filter(row => {
    if (hideStale && pushSignal(row, now) === 'stale') return false;
    const observed = observedComparison(row, observations);
    return !needle || (observed !== null && observed.subjects.some(subject => subject.toLowerCase().includes(needle)));
  });
  if (sort !== 'promising') return visible;
  const ranks = { recent:0, stale:1, unknown:2, archived:3 };
  // Compute calendar classifications once per row, not inside the sort.
  const rankByRow=new Map(visible.map(row=>[row,ranks[activitySignal(row,now)]]));
  return visible.sort((a,b) =>
    rankByRow.get(a) - rankByRow.get(b) ||
    b.stars - a.stars || nameCollator.compare(a.ref.fullName,b.ref.fullName));
}

// Revival is a shortlist, not proof that a project is maintained. It uses
// only retained public metadata and an explicitly requested, verified compare.
export const UPSTREAM_STALE_DAYS = 30;
export const UPSTREAM_STALE_OPTIONS = Object.freeze([30,60,90,180,365]);
// Require an exact allowed numeric value; malformed controls never widen scope.
export function revivalUpstream(upstream, now, staleDays=UPSTREAM_STALE_DAYS) {
  if (!upstream || !Number.isFinite(now) || !UPSTREAM_STALE_OPTIONS.includes(staleDays)) return 'unknown';
  if (upstream.archived === true) return 'archived';
  const upstreamPush = timestamp(upstream.pushedAt);
  if (upstreamPush === null || upstreamPush > now) return 'unknown';
  return now - upstreamPush > staleDays * DAY_MS ? 'stale' : 'active';
}
function recentFork(upstream,row,now) {
  return row.isFork === true && row.archived === false && row.id !== upstream.id &&
    !sameRepository(row.ref,upstream.ref) &&
    (row.parent === null || directFork(upstream,row)) && pushSignal(row,now)==='recent';
}
function candidate(upstream,row,now,staleDays) {
  return ['archived','stale'].includes(revivalUpstream(upstream,now,staleDays))&&recentFork(upstream,row,now);
}
// The client has already validated public identity, lineage, counts and refs.
// Receipt admission is independent of the local upstream inactivity filter;
// lowering or raising the filter never requires a new comparison.
// Only the default-branch comparison qualifies; custom refs stay ordinary
// comparisons. Keep the original export/subject-search receipt unchanged.
export function revivalObservation(result) {
  const {upstream,fork,comparison,observedAt:at,refs}=result;
  if (!directFork(upstream,fork) || !Number.isFinite(at) || !recentFork(upstream,fork,at) ||
      (refs && (refs.base.kind!=='default'||refs.head.kind!=='default'||
        refs.base.name!==upstream.defaultBranch||refs.head.name!==fork.defaultBranch)) ||
      !natural(comparison.ahead)||!natural(comparison.behind)||
      comparison.totalCommits!==comparison.ahead||!Array.isArray(comparison.commits)||
      comparison.commits.length>COMMIT_PAGE_SIZE||comparison.commits.length>comparison.ahead) return null;
  const seen=new Set();
  let latest=null, unknown=0;
  for (const commit of comparison.commits) {
    if(typeof commit.sha!=='string'||! /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(commit.sha)||seen.has(commit.sha.toLowerCase()))return null;
    seen.add(commit.sha.toLowerCase());
    const date=timestamp(commit.date);
    if(date===null||date>at){unknown++;continue;}
    if(latest===null||date>latest)latest=date;
  }
  return Object.freeze({upstreamId:upstream.id,upstreamName:upstream.ref.fullName,baseBranch:upstream.defaultBranch,
    forkId:fork.id,forkName:fork.ref.fullName,headBranch:fork.defaultBranch,at,
    ahead:comparison.ahead,behind:comparison.behind,loaded:comparison.commits.length,unknown,
    partial:comparison.commits.length!==comparison.ahead||unknown>0,latest});
}
export function revivalEvidence(upstream,row,now,observations,staleDays=UPSTREAM_STALE_DAYS) {
  const o=observations.get(row.id);
  if(!candidate(upstream,row,now,staleDays)||!o||!Number.isFinite(o.at)||o.at<now||
     o.upstreamId!==upstream.id||o.upstreamName.toLowerCase()!==upstream.ref.fullName.toLowerCase()||
     o.baseBranch!==upstream.defaultBranch||o.forkId!==row.id||
     o.forkName.toLowerCase()!==row.ref.fullName.toLowerCase()||o.headBranch!==row.defaultBranch)return null;
  const recent=o.ahead>0&&o.latest!==null&&o.latest<=o.at&&o.at-o.latest<=RECENT_DAYS*DAY_MS;
  return {...o,recent};
}
export function revivalForks(upstream,rows,query,hideArchived,hideStale,now,observations,commitQuery,receipts,blocked=false,staleDays=UPSTREAM_STALE_DAYS) {
  if(blocked||!['archived','stale'].includes(revivalUpstream(upstream,now,staleDays)))return [];
  const visible=promisingForks(rows,query,'pushed',hideArchived,hideStale,now,observations,commitQuery)
    .filter(row=>candidate(upstream,row,now,staleDays));
  const evidence=new Map(visible.map(row=>[row,revivalEvidence(upstream,row,now,receipts,staleDays)]));
  return visible.sort((a,b)=>Number(Boolean(evidence.get(b)?.recent))-Number(Boolean(evidence.get(a)?.recent))||
    timestamp(b.pushedAt)-timestamp(a.pushedAt)||nameCollator.compare(a.ref.fullName,b.ref.fullName));
}

export function observationSummary(rows, observations) {
  let compared=0,subjects=0;
  for(const row of rows){
    const value=observedComparison(row,observations);
    if(value){compared++;subjects+=value.subjects.length;}
  }
  return {compared,subjects};
}
// Single-entry projection memo. The app replaces row/observation references
// on every mutation; local paging/progress/focus need not sort all retained rows.
export function createForkProjection(){
  let previous=null,result=null;
  return (...args)=>{
    if(previous&&args.length===previous.length&&args.every((value,i)=>value===previous[i]))return result;
    const [rows,targeted,query,sort,hideArchived,hideStale,now,observations,commitQuery,upstream,receipts,blocked,staleDays]=args;
    const available=targeted.length?mergeForks(rows,targeted).rows:rows;
    result={available,rows:sort==='revival'?revivalForks(upstream,available,query,hideArchived,hideStale,now,observations,commitQuery,receipts,blocked,staleDays):promisingForks(available,query,sort,hideArchived,hideStale,now,observations,commitQuery),
      summary:observationSummary(available,observations)};
    previous=args;
    return result;
  };
}

export function normalizeComparison(data) {
  if (!isObject(data) || !natural(data.ahead_by) || !natural(data.behind_by) ||
      !natural(data.total_commits) || !Array.isArray(data.commits) || data.commits.length > COMMIT_PAGE_SIZE) {
    throw new DataError('GitHub returned incomplete comparison data.');
  }
  const expected = data.ahead_by > 0 ? (data.behind_by > 0 ? 'diverged' : 'ahead') :
    (data.behind_by > 0 ? 'behind' : 'identical');
  // BASE..HEAD contains precisely the commits that are ahead of BASE.
  // GitHub reports authority counts independently from the first page.
  // A nonempty subset may be truncated; it must not contradict the total.
  if (data.status !== expected || data.total_commits !== data.ahead_by ||
      data.commits.length > data.total_commits ||
      (data.ahead_by > 0 && data.commits.length === 0)) {
    throw new DataError('GitHub returned inconsistent comparison counts.');
  }
  const unique = new Set();
  const commits = data.commits.map(entry => {
    if (!isObject(entry) || typeof entry.sha !== 'string' ||
        !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(entry.sha) || unique.has(entry.sha.toLowerCase()) ||
        !isObject(entry.commit)) throw new DataError('GitHub returned invalid commit data.');
    unique.add(entry.sha.toLowerCase());
    const subject = safeText(entry.commit.message, 300).split(/\r?\n/)[0] || null;
    return Object.freeze({
      sha: entry.sha, subject, message: subject || 'Untitled commit',
      author: isObject(entry.author) ? safeText(entry.author.login, 80) : '',
      date: isObject(entry.commit.author) ? dateValue(entry.commit.author.date) : null
    });
  });
  return Object.freeze({
    status: expected, ahead: data.ahead_by, behind: data.behind_by,
    totalCommits: data.total_commits, commits
  });
}


/** A response may update UI only if both captured operation identities still match. */
export function isCurrent(generation, captured, compareGeneration = null, capturedCompare = null) {
  return generation === captured && compareGeneration === capturedCompare;
}
