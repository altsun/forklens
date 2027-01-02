import { parseRepository, repositoryUrl, compareWebUrl, commitWebUrl, mergeForks,
  createForkProjection, activitySignal, comparisonObservation, observedComparison, RECENT_DAYS,
  revivalUpstream, revivalObservation, revivalEvidence, UPSTREAM_STALE_OPTIONS,
  isCurrent, MAX_PAGES, PAGE_SIZE, NETWORK_BATCH_PAGES, networkDecision, classifyForkLocator, sameForkIdentity, forkIdentityConflict, repositoryFromFragment, repositoryShareUrl, refChoice, pinnedWebUrl, comparisonExport, MAX_COMPARE_PAGES, DataError, auditHandoffEligible, buildAuditHandoff } from './core.mjs';
import { createGitHubClient, LineageConflictError, rateDecision } from './github.mjs';

const $ = id => document.getElementById(id);
const els = Object.fromEntries([
  'repo-form','repository','search','example','share','share-output','share-url','share-status','search-status','search-error','workspace',
  'repo-link','repo-description','upstream-stars','upstream-forks','upstream-branch','loaded-count',
  'filter','sort','revival-threshold','revival-threshold-field','active-only','hide-stale','commit-filter','reset-filters','observed-status','ranking-status','fork-status','fork-error','fork-list','fork-empty','load-more',
  'page-status','result-prev','result-next','result-status','network-search','network-stop','network-status','owner-lookup','owner-status','locator-link','compare-panel','compare-placeholder','compare-status','compare-error',
  'compare-result','compare-cancel','base-name','base-branch','head-name','head-branch','compare-state','ahead','behind',
  'compare-link','commits-count','commit-list','rate-status','base-kind','head-kind','base-ref','head-ref',
  'pin-defaults','compare-again','compare-more','compare-page-status','compare-page-error','commit-scope',
  'compare-files','file-count','file-scope','export-md','export-json','compare-source-time','precise-controls',
  'handoff-prepare','handoff-source','handoff-manifest','handoff-status'
].map(id => [id, $(id)]));
const client = createGitHubClient();
const RESULT_PAGE_SIZE=200;
const projectForks=createForkProjection();
const numbers = new Intl.NumberFormat('en');
const dates = new Intl.DateTimeFormat('en', { dateStyle:'medium', timeZone:'UTC' });
const state = {
  generation: 0, compareGeneration: 0, listController: null, compareController: null,
  upstream: null, rows: [], nextPage: null, capped: false, skipped: 0,
  duplicates: 0, page: 0, loading: false, selected: null, observedAt: null, observations: new Map(), revivalReceipts: new Map(),
  comparison: null, compareLoading: false, scan: null, targeted: [], networkStatus: "", ownerStatus: "", locatorRef: null, resultPage: 0, identityBlocked: false
};

function text(el, value) { el.textContent = String(value); }
function setError(el, message = '') { text(el, message); el.hidden = !message; }
function element(tag, content, className) {
  const el = document.createElement(tag);
  if (content !== undefined) text(el, content);
  if (className) el.className = className;
  return el;
}
function externalLink(label, url) {
  const el = element('a', label);
  el.href = url;
  el.target = '_blank';
  el.rel = 'noopener noreferrer';
  return el;
}
function updateRate(rate) {
  if(!rate){
    text(els['rate-status'],'GitHub public API · latest request budget unknown (no usable response).');
    return;
  }
  const disposition=rateDecision(rate,Date.now());
  const remaining=rate.remaining===null?'Remaining unknown':'Last reported '+numbers.format(rate.remaining)+' remaining';
  const iso=ms=>Number.isFinite(new Date(ms).getTime())?new Date(ms).toISOString():null;
  const reset=rate.reset===null?null:iso(rate.reset*1000);
  const retry=rate.retryAt===null?null:iso(rate.retryAt);
  const observed=iso(rate.observedAt);
  const detail={wait:'Known limit active as of this check; wait and retry explicitly.',expired:'Reported reset/retry time passed; next explicit request rechecks.',
    zero:'Zero reported; reset unknown. Retry explicitly later.',unknown:'No reliable remaining budget.',available:'Public budget is shared and may change.'};
  text(els['rate-status'],'GitHub public API · '+remaining+(observed?' · observed '+observed:'')+
    (reset?' · reset '+reset:'')+(retry?' · retry after '+retry:'')+' · '+(detail[disposition]||detail.unknown));
}
function handleError(error, el) {
  if (error?.name === 'AbortError') return;
  if(error&&Object.hasOwn(error,'rate'))updateRate(error.rate);
  setError(el, error instanceof Error ? error.message : 'An unexpected error occurred.');
}

function dateLabel(value) {
  return value ? dates.format(new Date(value)) : 'Unknown';
}
let shareGeneration = 0;
function clearShare() {
  shareGeneration += 1;
  els['share-output'].hidden = true;
  els['share-url'].value = '';
  text(els['share-status'], '');
}
async function shareRepository() {
  clearShare();
  const generation = shareGeneration;
  let url;
  try { url = repositoryShareUrl(location.href, els.repository.value); }
  catch (error) { text(els['share-status'], error.message); els.repository.focus(); return; }
  els['share-url'].value = url;
  els['share-output'].hidden = false;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(url);
    if (generation === shareGeneration) text(els['share-status'], 'Share link copied.');
  } catch {
    if (generation === shareGeneration) {
      text(els['share-status'], 'Clipboard unavailable. Select and copy the displayed link.');
      els['share-url'].focus();
      els['share-url'].select();
    }
  }
}
function prefillFragment() {
  clearShare();
  if (!location.hash || location.hash === '#main') return;
  const ref = repositoryFromFragment(location.hash);
  if (!ref) {
    text(els['share-status'], 'This share link is invalid. Enter a valid public repository.');
    return;
  }
  resetExploration();
  els.repository.value = ref.fullName;
  text(els['share-status'], 'Repository prefilled from a share link. Select Explore forks to start.');
}
function resetCompare() {
  state.compareController?.abort();
  state.compareGeneration += 1;
  state.compareController = null;
  state.selected = null;
  state.comparison = null;
  state.compareLoading = false;
  for(const side of ['base','head']){els[side+'-kind'].value='default';els[side+'-ref'].value='';els[side+'-ref'].disabled=true;}
  els['pin-defaults'].checked=false;
  els['precise-controls'].open=false;
  els['compare-again'].disabled = true;
  els['compare-more'].hidden = true;
  els['compare-cancel'].hidden=true;
  setError(els['compare-page-error']);
  els['compare-panel'].setAttribute('aria-busy', 'false');
  els['compare-placeholder'].hidden = false;
  els['compare-result'].hidden = true;
  text(els['compare-status'], '');
  setError(els['compare-error']);
  els['compare-link'].removeAttribute('href');
  els['commit-list'].replaceChildren();
}
function renderRepo() {
  const repo = state.upstream;
  text(els['repo-link'], repo.ref.fullName);
  els['repo-link'].href = repositoryUrl(repo.ref);
  text(els['repo-description'], repo.description || 'No description provided.');
  text(els['upstream-stars'], numbers.format(repo.stars));
  text(els['upstream-forks'], numbers.format(repo.forks));
  text(els['upstream-branch'], repo.defaultBranch);
  els.workspace.hidden = false;
}
function renderForks() {
  const focused = document.activeElement;
  const focusKey = focused instanceof HTMLElement ? focused.dataset.forkKey : null;
  const revival=els.sort.value==='revival';
  // Only exact values emitted by the fixed native select are accepted.
  const staleDays=UPSTREAM_STALE_OPTIONS.find(days=>String(days)===els['revival-threshold'].value);
  const threshold=staleDays??null;
  els['revival-threshold-field'].hidden=!revival;
  els['revival-threshold'].disabled=!revival;
  const {available,rows,summary}=projectForks(state.rows,state.targeted,els.filter.value,els.sort.value,
    els['active-only'].checked,els['hide-stale'].checked,state.observedAt,state.observations,els['commit-filter'].value,state.upstream,state.revivalReceipts,state.identityBlocked,threshold);
  const lastPage=Math.max(0,Math.ceil(rows.length/RESULT_PAGE_SIZE)-1);
  state.resultPage=Math.min(state.resultPage,lastPage);
  const first=state.resultPage*RESULT_PAGE_SIZE;
  const visible=rows.slice(first,first+RESULT_PAGE_SIZE);
  els['result-prev'].hidden=state.resultPage===0;
  els['result-next'].hidden=state.resultPage>=lastPage;
  text(els['result-status'],rows.length?'Results '+(first+1)+'–'+(first+visible.length)+' of '+numbers.format(rows.length)+' matches (all retained metadata searched).':'');

  text(els['observed-status'], summary.compared + ' of ' + available.length + (state.targeted.length?' listed forks compared':' loaded forks compared') + ' · ' +
    summary.subjects + ' available observed first-page subjects · first 20 / 300 chars each max; no uninspected history searched.');
  const upstreamSignal=revivalUpstream(state.upstream,state.observedAt,threshold);
  text(els['ranking-status'], revival && threshold===null ? 'Choose a supported upstream inactivity period (30, 60, 90, 180 or 365 days).' : revival ?
    'Revival Finder · upstream: '+({archived:'archived',stale:'stale push',active:'active push',unknown:'push unknown'}[upstreamSignal])+
    '. Candidates: archived or over '+threshold+' days without a known push upstream; non-archived forks pushed within '+RECENT_DAYS+
    ' days. Recent observed unique commits first, then latest push and name; no star minimum. Compare explicitly for evidence, not proof of maintenance.' : els.sort.value === 'promising' ?
    'Rank: recent, stale, unknown, archived; then most stars, then name. Recent = pushed within ' + RECENT_DAYS + ' days at exploration.' :
    'Rank: selected field; ties by name. Activity uses ' + RECENT_DAYS + ' days at exploration. Unknown is not stale.');
  els['fork-list'].setAttribute('aria-busy', String(state.loading));
  text(els['loaded-count'], numbers.format(state.rows.length) + ' loaded' + (state.targeted.length?' + '+state.targeted.length+' owner lookup':''));
  const messages = [state.loading ? 'Loading fork page…' : numbers.format(rows.length) + ' shown · filters and sorting apply to listed public metadata only'];
  if (state.skipped) messages.push(state.skipped + ' invalid/private entries skipped');
  if (state.duplicates) messages.push(state.duplicates + ' duplicate entries skipped');
  text(els['fork-status'], messages.join(' · '));
  const list = document.createDocumentFragment();
  for (const row of visible) {
    const item = element('li', undefined, 'fork-card');
    const content = element('div', undefined, 'fork-content');
    content.append(externalLink(row.ref.fullName, repositoryUrl(row.ref)));
    content.append(element('p', row.description || 'No description provided.'));
    const meta = element('div', undefined, 'fork-meta');
    if (row.language) meta.append(element('span', row.language));
    meta.append(element('span', '★ ' + numbers.format(row.stars)),
      element('span', '⑂ ' + numbers.format(row.forks)),
      element('span', 'Push: ' + dateLabel(row.pushedAt)));
    const signal = activitySignal(row, state.observedAt);
    meta.append(element('span', {recent:'Recent push',stale:'Stale push',unknown:'Push unknown',archived:'Archived'}[signal],
      signal === 'archived' || signal === 'stale' ? 'archive' : 'signal'));
    const observed = observedComparison(row, state.observations);
    meta.append(element('span', observed ?
      'Observed +' + numbers.format(observed.ahead) + ' / −' + numbers.format(observed.behind) + ' · ' +
      observed.baseBranch + ' → ' + observed.headBranch + ' · ' + new Date(observed.at).toISOString().slice(0,16).replace('T',' ') + ' UTC' : 'Not compared', 'observation'));
    if(revival){
      const receipt=revivalEvidence(state.upstream,row,state.observedAt,state.revivalReceipts,threshold);
      const reason='Candidate: upstream '+(upstreamSignal==='archived'?'archived':'stale push')+' · recent fork push (not maintenance). ';
      const evidence=receipt ?
        (receipt.recent?'Recent unique commit observed; continuation signal only. ':receipt.ahead===0?'No unique commits in observed comparison. ':'No recent unique commit observed; continuation not confirmed. ')+
        'Latest observed author date: '+(receipt.latest===null?'unknown':new Date(receipt.latest).toISOString())+
        ' · '+receipt.loaded+' of '+receipt.ahead+' ahead commits in first page · '+(receipt.partial?'partial/unknown dates':'all reported dates observed')+
        ' · compared '+new Date(receipt.at).toISOString() : 'Continuation not confirmed. Compare default branches explicitly.';
      content.append(element('p',reason+evidence,'muted compact'));
    }
    content.append(meta);
    const button = element('button', 'Compare', 'secondary compare-button');
    button.type = 'button';
    button.disabled = Boolean(state.scan)||state.identityBlocked;
    button.dataset.forkKey = String(row.id);
    button.setAttribute('aria-label', 'Compare ' + row.ref.fullName);
    button.setAttribute('aria-pressed', String(state.selected?.id === row.id));
    button.addEventListener('click', () => selectFork(row));
    item.append(content, button);
    list.append(item);
  }
  els['fork-list'].replaceChildren(list);
  if (focusKey) {
    const replacement = [...els['fork-list'].querySelectorAll('button')].find(x => x.dataset.forkKey === focusKey);
    replacement?.focus({ preventScroll:true });
  }
  els['fork-empty'].hidden = rows.length > 0 || state.loading;
  text(els['fork-empty'], revival && threshold===null ? 'Choose a supported upstream inactivity period.' : revival && !['archived','stale'].includes(upstreamSignal) ? 'Revival Finder needs an archived upstream or a known push older than '+threshold+' days. Unknown/future is not stale.' : available.length ? (els['commit-filter'].value.trim() ?
    'No observed commit subjects match these filters. Uncompared or unreturned history was not searched.' :
    (state.nextPage !== null || state.capped ? 'No matches in the loaded pages. Search more of network or find an exact owner.' : 'No listed forks match these filters.')) : 'No public forks appear in the loaded pages.');
  els['load-more'].hidden = state.nextPage === null;
  els['load-more'].disabled = state.loading;
  els['network-search'].disabled = state.loading || state.compareLoading || state.nextPage === null || state.identityBlocked;
  const stopFocused = document.activeElement === els['network-stop'];
  els['network-stop'].hidden = !state.scan;
  els['network-stop'].disabled = !state.scan || state.scan.signal.aborted;
  els['owner-lookup'].disabled = state.loading || state.compareLoading || state.identityBlocked;
  text(els['network-status'],state.networkStatus);
  if (stopFocused && els['network-stop'].disabled && state.networkStatus) {
    els['network-status'].focus();
  }
  text(els['owner-status'],state.ownerStatus);
  els['locator-link'].hidden=!state.locatorRef||state.identityBlocked;
  if(state.locatorRef&&!state.identityBlocked)els['locator-link'].href=repositoryUrl(state.locatorRef);
  else els['locator-link'].removeAttribute('href');
  els['compare-again'].disabled = !state.selected || Boolean(state.scan) || state.identityBlocked;
  els['compare-more'].disabled = state.compareLoading || Boolean(state.scan) || state.identityBlocked;
  els['compare-cancel'].hidden=!state.compareLoading;
  els['compare-cancel'].disabled=!state.compareLoading||Boolean(state.compareController?.signal.aborted);
  els['export-md'].disabled=els['export-json'].disabled=state.compareLoading||state.identityBlocked;
  renderHandoff();
  text(els['load-more'], state.loading ? 'Loading…' : 'Load next page');
  const pageMessage = state.identityBlocked ? 'Identity conflict: coverage is partial. Explore again to verify current identities.' : state.capped ? 'Reached the ' + MAX_PAGES + '-page limit (' + (PAGE_SIZE * MAX_PAGES) + ' API entries max).' :
    state.nextPage !== null ? (state.page?'Page '+state.page+' complete; ':'No fork pages loaded; ')+'next page '+state.nextPage+' (up to '+NETWORK_BATCH_PAGES+' requests per explicit search). Partial coverage.' :
    state.page ? (state.skipped || state.duplicates || state.rows.length !== state.upstream.forks ?
      'API pages exhausted; reported count or skipped/duplicate entries prevent a complete census.' :
      'API pages exhausted; loaded count matches the reported fork count (not a stable or private-network census).') : '';
  text(els['page-status'], pageMessage);
}
// Each request has a finite deadline; aborting an explicit search never
// commits its late response, and the last successful page remains usable.
// Each API GET has its deadline in the client; the app supplies cancellation.
function blockIdentity(){
  // Retain previously observed metadata as non-actionable evidence; never
  // substitute a new identity for a selected fork or an already bound result.
  state.identityBlocked=true;state.nextPage=null;state.capped=false;
  state.observations=new Map();state.revivalReceipts=new Map();resetCompare();
  state.networkStatus='Repository identity changed. Coverage is partial; explore again before comparing or searching.';
  state.ownerStatus='';state.locatorRef=null;
  setError(els['fork-error'],state.networkStatus);
}
async function loadForkPage(page,generation,controller) {
  const signal=controller.signal;
  try {
    const result=await client.forks(state.upstream,page,signal);
    if(!isCurrent(state.generation,generation)||controller.signal.aborted)return {canceled:true};
    if(signal.aborted)throw signal.reason;
    if(forkIdentityConflict([...state.rows,...state.targeted],result.rows)){
      updateRate(result.rate);blockIdentity();return {failed:true};
    }
    const merged=mergeForks(state.rows,result.rows);
    state.rows=merged.rows;
    state.targeted=state.targeted.filter(x=>!state.rows.some(row=>sameForkIdentity(row,x)));
    state.duplicates+=merged.duplicates;state.skipped+=result.skipped;
    state.page=page;state.nextPage=result.nextPage;state.capped=result.capped;
    updateRate(result.rate);
    return {remaining:result.chainStopped?0:(result.rate?.remaining??null)};
  }catch(error){
    if(!isCurrent(state.generation,generation)||controller.signal.aborted)return {canceled:true};
    state.nextPage=page;
    if(signal.reason?.name==='TimeoutError')setError(els['fork-error'],'Fork request timed out. Try again explicitly.');
    else handleError(error,els['fork-error']);
    return {failed:true};
  }
}
async function fetchForkPage(page,generation,controller){
  state.loading=true;
  setError(els['fork-error']);state.networkStatus='';
  renderForks();
  try{await loadForkPage(page,generation,controller);}
  finally{if(isCurrent(state.generation,generation)){state.loading=false;renderForks();}}
}
async function searchNetwork(){
  if(!state.upstream||state.loading||state.compareLoading||state.nextPage===null||state.identityBlocked)return;
  const generation=state.generation,controller=new AbortController();
  state.scan=controller;state.listController=controller;state.loading=true;
  state.networkStatus='Searching more public fork metadata…';
  setError(els['fork-error']);renderForks();
  let attempted=0,remaining=null,failed=false;
  const current=()=>isCurrent(state.generation,generation)&&state.scan===controller;
  try{
    while(current()&&networkDecision({nextPage:state.nextPage,remaining,attempted,canceled:controller.signal.aborted,failed})==='continue'){
      attempted++;
      const result=await loadForkPage(state.nextPage,generation,controller);
      if(!current())return;
      if(result.canceled||state.identityBlocked)break;
      failed=Boolean(result.failed);remaining=result.remaining??null;
      state.networkStatus='Searching… '+attempted+' of '+NETWORK_BATCH_PAGES+' page requests; '+state.rows.length+' unique loaded.';
      renderForks();
    }
    if(!current()||state.identityBlocked)return;
    const outcome=networkDecision({nextPage:state.nextPage,remaining,attempted,canceled:controller.signal.aborted,failed});
    const messages={stopped:'Search stopped. Loaded results kept; continue explicitly.',
      error:'Search stopped on an error. Loaded results kept; retry explicitly.',
      rate:'Public API rate budget exhausted. Loaded results kept; wait for reset before continuing.',
      batch:'Batch complete. More pages may exist; continue explicitly.',
      finished:state.capped?'Network page cap reached. Search remains partial.':'API pages exhausted; see coverage below.'};
    state.networkStatus=messages[outcome]||'Search stopped; coverage is partial.';
  }finally{
    if(current()){state.scan=null;state.loading=false;renderForks();}
  }
}
async function findOwnerFork(){
  if(!state.upstream||state.loading||state.compareLoading||state.identityBlocked)return;
  const generation=state.generation,controller=new AbortController();
  const upstream=state.upstream;
  let ref;
  const owner=els.filter.value.trim();
  const current=()=>isCurrent(state.generation,generation)&&!controller.signal.aborted;
  const signal=controller.signal;
  try{
    if(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(owner))ref=parseRepository(owner+'/'+upstream.ref.repo);
    else {
      try{ref=parseRepository(owner);}catch{throw new Error('Enter an exact GitHub username or owner/repository in the metadata search field.');}
    }
  }catch(error){state.ownerStatus=error.message;renderForks();return;}
  state.listController=controller;state.loading=true;
  state.locatorRef=null;state.ownerStatus='Checking '+ref.fullName+'…';renderForks();
  try{
    const result=await client.repository(ref,signal);
    if(!current()||els.filter.value.trim()!==owner)return;
    if(signal.aborted)throw signal.reason;
    updateRate(result.rate);
    const known=mergeForks(state.rows,state.targeted).rows;
    if(forkIdentityConflict(known,[result.repo])){blockIdentity();return;}
    const relation=classifyForkLocator(upstream,result.repo);
    if(relation==='identity_conflict'||relation==='source_conflict'||
      (relation!=='direct'&&known.some(x=>sameForkIdentity(x,result.repo)))){blockIdentity();return;}
    if(relation!=='direct'){
      const reasons={nested:'Reported source matches the selected root; nested candidate',same_root:'Reported same root; descendant relationship unverified',
        unknown_parent:'Parent identity unavailable',unknown_source:'Source identity unavailable',different_root:'Different reported root',not_fork:'Not a fork'};
      state.ownerStatus=(reasons[relation]||'Relationship unverified')+'. This is not a verified direct fork of the selected upstream; comparison unavailable.';
      if(relation==='nested'||relation==='same_root')state.locatorRef=result.repo.ref;
      return;
    }
    if(!known.some(x=>sameForkIdentity(x,result.repo))){
      if(state.targeted.length>=100)throw new Error('Owner lookup result cap reached; explore again to reset.');
      state.targeted=mergeForks(state.targeted,[result.repo]).rows;
    }
    // A full URL is a locator, not a filter string; display the exact
    // canonical name on success so the verified renamed candidate is visible.
    if(owner.includes('/')){els.filter.value=result.repo.ref.fullName;state.resultPage=0;}
    state.locatorRef=result.repo.ref;
    state.ownerStatus='Verified direct fork '+result.repo.ref.fullName+'. Owner lookup does not expand paged coverage. Other filters may hide it.';
  }catch(error){
    if(!current()||els.filter.value.trim()!==owner)return;
    updateRate(error?.rate);
    state.ownerStatus=(signal.reason?.name==='TimeoutError'?'Owner lookup timed out.':error instanceof Error?error.message:'Lookup failed.')+' This lookup cannot rule out a renamed fork.';
  }finally{
    if(isCurrent(state.generation,generation)){state.loading=false;renderForks();}
  }
}

function resetExploration() {
  // Every submission or valid share navigation invalidates previous work, even when the new input is
  // invalid. A late response can never populate a replacement search.
  state.generation += 1;
  state.listController?.abort();
  state.scan=null;state.targeted=[];state.networkStatus="";state.ownerStatus="";state.locatorRef=null;state.resultPage=0;state.identityBlocked=false;
  resetCompare();
  state.upstream = null;
  state.rows = [];
  state.nextPage = null;
  state.capped = false;
  state.skipped = 0;
  state.duplicates = 0;
  state.page = 0;
  state.loading = false;
  state.observedAt = Date.now();
  state.observations=new Map();state.revivalReceipts=new Map();
  els['commit-filter'].value = '';
  els.workspace.hidden = true;
  els.search.disabled = false;
  text(els.search, 'Explore forks →');
  text(els['search-status'], '');
  setError(els['search-error']);
  setError(els['fork-error']);
}
async function explore(event) {
  event.preventDefault();
  resetExploration();
  clearShare();
  const generation = state.generation;
  let ref;
  try { ref = parseRepository(els.repository.value); }
  catch (error) { handleError(error, els['search-error']); els.repository.focus(); return; }
  const controller = new AbortController();
  state.listController = controller;
  els.search.disabled = false;
  text(els.search, 'Explore again →');
  text(els['search-status'], 'Checking repository identity…');
  try {
    const result = await client.repository(ref, controller.signal);
    if (!isCurrent(state.generation, generation)) return;
    state.upstream = result.repo;
    updateRate(result.rate);
    renderRepo();
    text(els['search-status'], 'Public repository verified. Browse the loaded forks below.');
    state.nextPage = 1;
    // Explore has one explicit action spanning metadata and first page.
    // Even when reset is unknown, a successful zero response ends it.
    if(result.chainStopped||result.rate?.remaining===0||rateDecision(result.rate,Date.now())==='wait'){
      state.networkStatus='Public API rate limit reported. First page not loaded; wait or resume explicitly.';
      renderForks();return;
    }
    await fetchForkPage(1, generation, controller);
  } catch (error) {
    if (isCurrent(state.generation, generation)) {
      text(els['search-status'], '');
      handleError(error, els['search-error']);
    }
  } finally {
    if (isCurrent(state.generation, generation)) {
      els.search.disabled = false;
      text(els.search, 'Explore forks →');
    }
  }
}
function restoreCompareFocus(focusedCancel){
  if(!focusedCancel)return;
  const button=[...els['fork-list'].querySelectorAll('button')].find(x=>x.dataset.forkKey===String(state.selected?.id));
  (button&&!button.disabled?button:els['compare-panel']).focus({preventScroll:true});
}
async function selectFork(row) {
  if (!state.upstream || state.scan || state.identityBlocked) return;
  state.compareController?.abort();
  const generation = state.generation;
  const compareGeneration = ++state.compareGeneration;
  const controller = new AbortController();
  state.compareController = controller;
  state.selected = row;
  state.comparison = null;
  state.compareLoading = true;
  els['compare-again'].disabled = false;
  els['compare-more'].hidden = true;
  setError(els['compare-page-error']);
  // A newly requested comparison supersedes the old observation, even on failure.
  state.observations=new Map(state.observations);state.observations.delete(row.id);
    state.revivalReceipts=new Map(state.revivalReceipts);state.revivalReceipts.delete(row.id);
  renderForks();
  els['compare-placeholder'].hidden = true;
  els['compare-result'].hidden = true;
  els['compare-link'].removeAttribute('href');
  els['commit-list'].replaceChildren();
  setError(els['compare-error']);
  els['compare-panel'].setAttribute('aria-busy', 'true');
  text(els['compare-status'], 'Checking selected refs for ' + row.ref.fullName + '…');
  if (globalThis.matchMedia('(max-width: 850px)').matches) els['compare-panel'].scrollIntoView({ block:'start' });
  try {
    const choices = {base:refChoice(els['base-kind'].value,els['base-ref'].value),
      head:refChoice(els['head-kind'].value,els['head-ref'].value)};
    const precise=els['pin-defaults'].checked||choices.base.kind!=='default'||choices.head.kind!=='default';
    const result = await (precise ? client.comparePrecise(state.upstream,row,choices,controller.signal) :
      client.compare(state.upstream,row,controller.signal));
    if (!isCurrent(state.generation, generation, state.compareGeneration, compareGeneration)) return;
    // Numeric identity must remain the selected fork and upstream, not a
    // newly created repository reusing the same name.
    if (result.fork.id !== row.id || result.upstream.id !== state.upstream.id) {
      throw new Error('A repository identity changed. Explore the upstream again before comparing.');
    }
    updateRate(result.rate);
    const observation = comparisonObservation(result.upstream, result.fork, result.comparison, result.observedAt,result.refs);
    state.upstream = result.upstream;
    state.observations=new Map(state.observations);state.observations.set(row.id, observation);
    const revivalReceipt=revivalObservation(result);
    if(revivalReceipt){state.revivalReceipts=new Map(state.revivalReceipts);state.revivalReceipts.set(row.id,revivalReceipt);}
    state.comparison = result;
    renderRepo();
    renderComparison(result);
    renderForks();
    text(els['compare-status'], result.refs ? 'Both refs resolved to immutable commits.' : 'Default branches verified for this comparison.');
  } catch (error) {
    if (isCurrent(state.generation, generation, state.compareGeneration, compareGeneration)) {
      if(error instanceof LineageConflictError){blockIdentity();renderForks();return;}
      if(error?.name==='AbortError')text(els['compare-status'],'Comparison canceled. Compare explicitly to retry.');
      else {text(els['compare-status'], '');handleError(error, els['compare-error']);}
    }
  } finally {
    if (isCurrent(state.generation, generation, state.compareGeneration, compareGeneration)) {
      const focusedCancel=document.activeElement===els['compare-cancel'];
      state.compareLoading = false;
      els['compare-panel'].setAttribute('aria-busy', 'false');
      renderForks();restoreCompareFocus(focusedCancel);
    }
  }
}
function renderComparison(result) {
  const { upstream, fork, comparison } = result;
  text(els['base-name'], upstream.ref.fullName);
  text(els['base-branch'], result.refs ? result.refs.base.name + ' @ ' + result.refs.base.sha : upstream.defaultBranch);
  text(els['head-name'], fork.ref.fullName);
  text(els['head-branch'], result.refs ? result.refs.head.name + ' @ ' + result.refs.head.sha : fork.defaultBranch);
  text(els.ahead, numbers.format(comparison.ahead));
  text(els.behind, numbers.format(comparison.behind));
  text(els['compare-state'], ({
    identical:result.refs?'Pinned commits are identical':'Default branches are identical',
    ahead:'Fork has additional commits',
    behind:'Fork is behind upstream',
    diverged:'Branches have diverged'
  })[comparison.status]);
  text(els['compare-source-time'],'Observed '+new Date(result.observedAt).toISOString()+(result.lastPageAt?' · last page '+new Date(result.lastPageAt).toISOString():''));
  els['compare-link'].href = result.refs ? pinnedWebUrl(upstream,fork,result.refs) : compareWebUrl(upstream, fork);
  text(els['commits-count'], comparison.commits.length + ' of ' + numbers.format(comparison.totalCommits) + ' reported');
  const list = document.createDocumentFragment();
  if (!comparison.commits.length) list.append(element('li', 'No commits on the returned comparison page.'));
  for (const commit of comparison.commits) {
    const li = element('li');
    li.append(externalLink(commit.sha.slice(0,7), commitWebUrl(fork.ref, commit.sha)));
    li.append(element('p', commit.message));
    li.append(element('small', (commit.author || 'Unknown author') + ' · ' + dateLabel(commit.date)));
    list.append(li);
  }
  els['commit-list'].replaceChildren(list);
  text(els['commit-scope'],result.refs?'Pinned comparison: up to '+(MAX_COMPARE_PAGES*20)+' commits across explicit pages, oldest first. Provider totals are authoritative.':
    'Up to 20 commits from the first API page, oldest first. GitHub provides the authoritative counts.');
  els['compare-more'].hidden = !comparison.nextPage;
  els['compare-more'].disabled = false;
  text(els['compare-page-status'],result.refs?(comparison.complete?'All reported commits returned.':
    comparison.nextPage?'More reported commits; load explicitly.':comparison.capped?'Reached the five-page cap.':'Partial page: pagination stopped.'):'Pin both refs to load further pages.');
  const files=result.files;
  text(els['file-count'],files ? files.files.length+' shown / '+files.returned+' returned' : 'Unavailable');
  text(els['file-scope'],files ? 'First-page changed-file preview only; GitHub may omit additional files. No exhaustive file total.' :
    'No usable changed-file preview returned.');
  const fileList=document.createDocumentFragment();
  if(files)for(const file of files.files){
    const li=element('li');
    li.append(element('p',file.filename),element('small',file.status+' · +'+file.additions+' / −'+file.deletions));
    fileList.append(li);
  }
  els['compare-files'].replaceChildren(fileList);
  els['compare-result'].hidden = false;
}
function refsChanged() {
  for(const side of ['base','head']){
    const input=els[side+'-ref'], kind=els[side+'-kind'].value;
    input.disabled=kind==='default';
    if(input.disabled)input.value='';
  }
  state.compareController?.abort();
  state.compareGeneration += 1;
  state.comparison = null;
  state.compareLoading = false;
  els['compare-panel'].setAttribute('aria-busy','false');
  els['compare-result'].hidden=true;
  els['compare-placeholder'].hidden=false;
  els['compare-more'].hidden=true;
  els['compare-link'].removeAttribute('href');
  setError(els['compare-error']);
  setError(els['compare-page-error']);
  text(els['compare-status'],'Refs changed. Compare a selected fork explicitly.');
  renderForks();
}
async function loadComparisonPage() {
  const previous=state.comparison;
  if(!previous?.comparison.nextPage||state.compareLoading||state.scan||state.identityBlocked)return;
  const generation=state.generation, compareGeneration=++state.compareGeneration;
  const controller=new AbortController();state.compareController=controller;
  state.compareLoading=true;
  els['compare-more'].disabled=true;
  setError(els['compare-page-error']);
  els['compare-panel'].setAttribute('aria-busy','true');
  text(els['compare-page-status'],'Loading next pinned page…');
  renderForks();
  try{
    const result=await client.nextComparison(previous,controller.signal);
    if(!isCurrent(state.generation,generation,state.compareGeneration,compareGeneration))return;
    state.comparison=result;
    state.upstream=result.upstream;
    updateRate(result.rate);
    renderRepo();
    renderComparison(result);
  }catch(error){
    if(isCurrent(state.generation,generation,state.compareGeneration,compareGeneration)){
      if(error instanceof LineageConflictError){blockIdentity();renderForks();return;}
      handleError(error,els['compare-page-error']);
      if(error instanceof DataError){
        state.comparison={...previous,pageBlocked:true,comparison:{...previous.comparison,nextPage:null}};
        els['compare-more'].hidden=true;
        text(els['compare-page-status'],'Previous verified pages retained; pagination blocked. Recompare to continue.');
      }else text(els['compare-page-status'],error?.name==='AbortError'?'Page request canceled; previous verified pages retained. Retry explicitly.':'Previous verified pages retained; retry manually.');
    }
  }finally{
    if(isCurrent(state.generation,generation,state.compareGeneration,compareGeneration)){
      const focusedCancel=document.activeElement===els['compare-cancel'];
      state.compareLoading=false;
      els['compare-more'].disabled=false;
      els['compare-panel'].setAttribute('aria-busy','false');
      renderForks();restoreCompareFocus(focusedCancel);
    }
  }
}
// A capture token is valid only within its exact current comparison. Any
// pending comparison/page or identity HOLD invalidates it permanently.
let handoff=null;
const handoffEligible=()=>auditHandoffEligible(state.comparison,state.compareLoading,state.identityBlocked);
function renderHandoff(){
  const eligible=handoffEligible();
  if(!eligible||handoff?.result!==state.comparison)handoff=null;
  els['handoff-prepare'].disabled=!eligible||Boolean(handoff?.pending);
  els['handoff-source'].disabled=els['handoff-manifest'].disabled=!eligible||!handoff?.capture;
  text(els['handoff-status'],!eligible?'Pin an unblocked comparison with additional commits first.':
    handoff?.capture?'Handoff ready. SHA-256 '+handoff.capture.digest+'. Download both files separately; confirm expected identities and digest independently. HOLD.':
    handoff?.pending?'Preparing local SHA-256.':handoff?.failed?'Unable to prepare local SHA-256. Retry explicitly.':'Prepare an exact local handoff; nothing is sent.');
}
async function prepareHandoff(){
  if(!handoffEligible())return;
  const token={result:state.comparison,pending:true};handoff=token;renderHandoff();
  try{
    const capture=await buildAuditHandoff(token.result);
    if(handoff!==token||!handoffEligible()||state.comparison!==token.result)return;
    token.capture=capture;
  }catch{
    if(handoff!==token)return;
    token.failed=true;
  }finally{
    if(handoff===token){token.pending=false;renderHandoff();}
  }
}
function downloadLocal(content,type,name){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),0);
}
function downloadHandoff(kind){
  if(!handoffEligible()||handoff?.result!==state.comparison||!handoff.capture)return;
  if(kind==='source')downloadLocal(handoff.capture.source,'application/json','forklens-comparison.json');
  else if(kind==='manifest')downloadLocal(handoff.capture.manifest,'application/json','forklens-audit-handoff.json');
}
function saveComparison(format){
  const result=state.comparison;
  if(!result||state.identityBlocked||state.compareLoading)return;
  const content=comparisonExport(result,format);
  const url=URL.createObjectURL(new Blob([content],{type:format==='json'?'application/json':'text/markdown'}));
  const link=document.createElement('a');
  link.href=url;link.download='forklens-comparison.'+format;
  link.click();
  // Allow the browser to start the local download before revoking.
  setTimeout(()=>URL.revokeObjectURL(url),0);
}
els['base-kind'].addEventListener('change',refsChanged);
els['head-kind'].addEventListener('change',refsChanged);
els['base-ref'].addEventListener('input',refsChanged);
els['head-ref'].addEventListener('input',refsChanged);
els['pin-defaults'].addEventListener('change',refsChanged);
els['compare-again'].addEventListener('click',()=>{if(state.selected)selectFork(state.selected);});
els['compare-more'].addEventListener('click',loadComparisonPage);
els['compare-cancel'].addEventListener('click',()=>{
  if(!state.compareLoading)return;
  state.compareController?.abort();
  text(state.comparison?els['compare-page-status']:els['compare-status'],'Canceling comparison…');
});
els['handoff-prepare'].addEventListener('click',prepareHandoff);
els['handoff-source'].addEventListener('click',()=>downloadHandoff('source'));
els['handoff-manifest'].addEventListener('click',()=>downloadHandoff('manifest'));
els['export-md'].addEventListener('click',()=>saveComparison('md'));
els['export-json'].addEventListener('click',()=>saveComparison('json'));
els['repo-form'].addEventListener('submit', explore);
els.example.addEventListener('click', () => {
  clearShare();
  els.repository.value = 'octocat/Hello-World';
  text(els['share-status'], 'Example prefilled. Select Explore forks to start.');
  els.repository.focus();
});
els.repository.addEventListener('input', clearShare);
els.share.addEventListener('click', shareRepository);
window.addEventListener('hashchange', prefillFragment);
prefillFragment();
function applyMetadataFilter() {
  state.ownerStatus='';
  state.locatorRef=null;
  state.resultPage=0;
  renderForks();
}
els.filter.addEventListener('input',applyMetadataFilter);
els['reset-filters'].addEventListener('click',()=>{
  els.filter.value='';
  els['commit-filter'].value='';
  els.sort.value='promising';
  els['active-only'].checked=false;
  els['hide-stale'].checked=false;
  applyMetadataFilter();
});
els.sort.addEventListener('change',()=>{state.resultPage=0;renderForks();});
els['revival-threshold'].addEventListener('change',()=>{state.resultPage=0;renderForks();});
els['active-only'].addEventListener('change',()=>{state.resultPage=0;renderForks();});
els['hide-stale'].addEventListener('change',()=>{state.resultPage=0;renderForks();});
els['commit-filter'].addEventListener('input',()=>{state.resultPage=0;renderForks();});
function changeResultPage(step, button, opposite) {
  const focused = document.activeElement === button;
  state.resultPage = Math.max(0, state.resultPage + step);
  renderForks();
  if (focused && button.hidden && !opposite.hidden) opposite.focus();
}
els['result-prev'].addEventListener('click', () => changeResultPage(-1, els['result-prev'], els['result-next']));
els['result-next'].addEventListener('click', () => changeResultPage(1, els['result-next'], els['result-prev']));
els['network-search'].addEventListener('click',searchNetwork);
els['network-stop'].addEventListener('click',()=>{state.scan?.abort();renderForks();});
els['owner-lookup'].addEventListener('click',findOwnerFork);
els['load-more'].addEventListener('click', () => {
  if (state.upstream && state.nextPage !== null && !state.loading && !state.identityBlocked) {
    const controller=new AbortController();state.listController=controller;
    fetchForkPage(state.nextPage, state.generation, controller);
  }
});
