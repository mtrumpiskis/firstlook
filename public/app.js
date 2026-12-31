// firstlook website: the public jobs grid. No framework, no build step.
// Every value from the API is inserted with textContent, never innerHTML:
// job titles come from third-party feeds.

const TOKEN_KEY = 'firstlook.token';
// When the sign-up prompt last appeared: it shows at most once a week.
const PROMPT_KEY = 'firstlook.promptAt';
const PROMPT_QUIET_MS = 7 * 86400000;
const PROMPT_AFTER_JOBS = 3; // job details opened in this visit
const PROMPT_AFTER_CARDS = 18; // or scrolled this far down the grid
const SIGNUP_CARD_AT = 12; // the sign-up card's place in the first page of the grid
const LEVELS = ['Junior', 'Mid', 'Senior', 'Lead'];
const STATUSES = ['New', 'Changed', 'Reposted'];
// iGaming hubs first in the Location filter; the rest by number of jobs.
const HUBS = ['Malta', 'Cyprus', 'Gibraltar', 'Isle of Man', 'Remote'];
const SINCE = [['today', 'Today'], ['7d', 'Last 7 days'], ['any', 'Any time']];
const AGES = [['recent', 'Under 90 days'], ['old', '90+ days old'], ['any', 'Any age']];
// Work and job type: API value, then label. Full-time is the usual case and not
// a filter (most feeds never say it, so it would hide most full-time jobs).
const WORKPLACES = [['onsite', 'On-site'], ['hybrid', 'Hybrid'], ['remote', 'Remote']];
const EMPLOYMENTS = [['contract', 'Contract / freelance'], ['part-time', 'Part-time'], ['internship', 'Internship']];
const WORKPLACE_TEXT = Object.fromEntries(WORKPLACES);
const EMPLOYMENT_TEXT = { 'full-time': 'Full-time', ...Object.fromEntries(EMPLOYMENTS) };
// Area names in sentences. Same as FAMILY_LABELS in src/site/seo.ts.
const FAMILY_LABELS = { 'Live casino': 'Live Casino', Retail: 'Retail and Betting Shop', 'Customer support': 'Customer Support', Tech: 'Tech and Engineering', People: 'HR and Talent' };
const REGION_PHRASES = { UK: 'in the UK', Netherlands: 'in the Netherlands', 'Isle of Man': 'on the Isle of Man' };
const regionWhere = (name) => REGION_PHRASES[name] ?? `in ${name}`;

const state = {
  q: '',
  family: 'All',
  unseen: false,
  levels: new Set(),
  regions: new Set(),
  languages: new Set(),
  workplaces: new Set(),
  employments: new Set(),
  statuses: new Set(),
  since: 'any',
  age: 'any',
  offset: 0,
  summary: null,
  last: null,
  token: readToken(),
};

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  for (const c of children) node.append(c);
  return node;
};

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function saveToken(token) {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* private mode: token lives for this page only */ }
  state.token = token;
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers['x-firstlook-token'] = state.token;
  const res = await fetch(path, { ...options, headers });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

// ---------- summary, pills ----------

async function loadSummary() {
  state.summary = await api('/api/summary');
  const s = state.summary;
  $('sub').textContent = `${s.allIncludingHidden.toLocaleString('en-GB')} open roles in Europe at ${s.companies} iGaming companies, updated every hour.`;
  renderPills();
  renderFilterGroups();
  if (!$('signup').hidden) renderSignupPrefs();
}

function pill(label, pressed, onClick, extraClass = '', count) {
  const b = el('button', { type: 'button', className: `pill ${extraClass}`.trim(), textContent: label });
  b.setAttribute('aria-pressed', String(pressed));
  if (count !== undefined) b.append(el('span', { className: 'n', textContent: String(count) }));
  b.addEventListener('click', onClick);
  return b;
}

function renderPills() {
  const box = $('pills');
  box.replaceChildren();
  const s = state.summary;
  // Only offer the LinkedIn filter once job-board checks have produced data.
  if (s?.linkedinChecked) {
    box.append(pill('Not on LinkedIn', state.unseen, () => { state.unseen = !state.unseen; refresh(); }, 'pill-signal'));
  }
  // A one-tap shortcut to the visitor's own country (from Cloudflare). Their
  // jobs are already listed first; this narrows to them. Never applied by itself.
  const near = (s?.regions ?? []).find((r) => r.name === s?.visitorRegion);
  if (near) {
    const only = state.regions.size === 1 && state.regions.has(near.name);
    box.append(pill(`Jobs ${regionWhere(near.name)}`, only, () => {
      state.regions.clear();
      if (!only) state.regions.add(near.name);
      renderFilterGroups();
      refresh();
    }, 'pill-near', near.count));
  }
  // One tap to remote roles: the same as ticking only Remote under Work type.
  const remote = (s?.workplaces ?? []).find((w) => w.name === 'remote' && w.count > 0);
  if (remote) {
    const only = state.workplaces.size === 1 && state.workplaces.has('remote');
    box.append(pill('Remote', only, () => {
      state.workplaces.clear();
      if (!only) state.workplaces.add('remote');
      renderFilterGroups();
      refresh();
    }, 'pill-near', remote.count));
  }
  box.append(pill('All', state.family === 'All', () => setFamily('All'), '', s?.total));
  for (const f of s?.families ?? []) {
    if (f.name === 'Other') continue;
    box.append(pill(f.name, state.family === f.name, () => setFamily(f.name), '', f.count));
  }
}

function setFamily(name) {
  state.family = name;
  refresh();
}

// ---------- filters dialog ----------

function renderFilterGroups() {
  const names = (state.summary?.regions ?? []).map((r) => r.name).filter((r) => r !== 'Other');
  const regions = [...HUBS.filter((h) => names.includes(h)), ...names.filter((n) => !HUBS.includes(n))];
  // Only the work and job types some open job has; jobs no source describes never match.
  const known = (list, counts) => list.filter(([v]) => (counts ?? []).some((c) => c.name === v && c.count > 0));
  const groups = [
    ['Level', LEVELS, state.levels],
    ['Location', regions, state.regions],
    ['Work type', known(WORKPLACES, state.summary?.workplaces), state.workplaces],
    ['Job type', known(EMPLOYMENTS, state.summary?.employments), state.employments],
    // Spoken languages the job asks for (title or description); English is left out.
    ['Language', (state.summary?.languages ?? []).map((l) => l.name), state.languages],
    ['Status', STATUSES, state.statuses],
  ];
  const box = $('filter-groups');
  box.replaceChildren();
  for (const [label, values, set] of groups) {
    if (!values.length) continue;
    const options = el('div', { className: 'group-options' });
    for (const item of values) {
      const [v, text] = Array.isArray(item) ? item : [item, item];
      options.append(pill(text, set.has(v), () => { set.has(v) ? set.delete(v) : set.add(v); refresh(); renderFilterGroups(); }));
    }
    box.append(el('div', { className: 'group' }, el('div', { className: 'group-label', textContent: label }), options));
  }
  const since = el('div', { className: 'group-options' });
  for (const [value, label] of SINCE) {
    since.append(pill(label, state.since === value, () => { state.since = value; refresh(); renderFilterGroups(); }));
  }
  box.append(el('div', { className: 'group' }, el('div', { className: 'group-label', textContent: 'First seen' }), since));
  // Age of the role from its first posting (survives reposts), unlike "First seen".
  const age = el('div', { className: 'group-options' });
  for (const [value, label] of AGES) {
    age.append(pill(label, state.age === value, () => { state.age = value; refresh(); renderFilterGroups(); }));
  }
  box.append(el('div', { className: 'group' }, el('div', { className: 'group-label', textContent: 'Role age' }), age));
  const active = state.levels.size + state.regions.size + state.workplaces.size + state.employments.size + state.languages.size + state.statuses.size + (state.since !== 'any' ? 1 : 0) + (state.age !== 'any' ? 1 : 0);
  document.querySelectorAll('[data-filter-count]').forEach((n) => { n.textContent = active ? String(active) : ''; });
}

// ---------- jobs ----------

function query(offset) {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.family !== 'All') p.set('family', state.family);
  if (state.unseen) p.set('unseen', '1');
  if (state.levels.size) p.set('levels', [...state.levels].join(','));
  if (state.regions.size) p.set('regions', [...state.regions].join(','));
  if (state.languages.size) p.set('languages', [...state.languages].join(','));
  if (state.workplaces.size) p.set('workplaces', [...state.workplaces].join(','));
  if (state.employments.size) p.set('employments', [...state.employments].join(','));
  if (state.statuses.size) p.set('statuses', [...state.statuses].join(','));
  if (state.since !== 'any') p.set('since', state.since);
  if (state.age !== 'any') p.set('age', state.age);
  if (offset) p.set('offset', String(offset));
  return p.toString();
}

let requestId = 0;
async function refresh() {
  renderPills();
  state.offset = 0;
  const id = ++requestId;
  const grid = $('grid');
  if (!grid.children.length) grid.replaceChildren(...Array.from({ length: 8 }, () => el('div', { className: 'skeleton' })));
  try {
    const data = await api(`/api/jobs?${query(0)}`);
    if (id !== requestId) return; // a newer search replaced this one
    state.last = data;
    grid.replaceChildren(...data.jobs.map(card));
    if (!signedUp() && data.jobs.length > SIGNUP_CARD_AT) grid.insertBefore(signupCard(), grid.children[SIGNUP_CARD_AT]);
    watchScroll();
    renderFooter();
  } catch {
    if (id !== requestId) return;
    // The jobs the server put in the page still stand (and link to their own pages).
    if (!state.last && !query(0) && grid.querySelector('a.card')) return;
    grid.replaceChildren();
    $('status-line').textContent = 'Could not load jobs. Check your connection and try again.';
  }
}

let loadingMore = false;
async function loadMore() {
  const data = state.last;
  if (!data) return;
  if (loadingMore) return; // a second tap would append the same page twice
  loadingMore = true;
  const id = requestId;
  const offset = data.offset + data.limit;
  let next;
  try {
    next = await api(`/api/jobs?${query(offset)}`);
  } catch {
    $('more-text').textContent = 'Could not load more jobs. Try again.';
    return;
  } finally {
    loadingMore = false;
  }
  if (id !== requestId) return; // the search changed while this page loaded
  state.offset = offset;
  state.last = next;
  $('grid').append(...next.jobs.map(card));
  renderFooter();
  maybePrompt(browsingContext());
}

function renderFooter() {
  const d = state.last;
  const shown = $('grid').querySelectorAll('a.card').length;
  $('empty').hidden = d.matching !== 0;
  $('status-line').textContent = d.matching ? `${d.matching.toLocaleString('en-GB')} jobs match` : '';
  const more = shown < d.matching;
  $('more').hidden = !more;
  $('more-text').textContent = `Showing ${shown} of ${d.matching.toLocaleString('en-GB')} jobs`;
  document.querySelectorAll('[data-open="signup"]').forEach((b) => { b.hidden = d.signedIn; });
}

const initials = (name) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

// Initials first; the company's logo covers them once it loads. A 404 (no
// logo found) removes the image and leaves the initials.
function fillLogo(node, job) {
  node.replaceChildren(document.createTextNode(initials(job.company)));
  if (!job.logo) return;
  const img = el('img', { src: job.logo, alt: '', decoding: 'async', loading: 'lazy' });
  img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
  img.addEventListener('error', () => img.remove(), { once: true });
  node.append(img);
}

function seenText(iso) {
  const seen = new Date(iso);
  const mins = Math.round((Date.now() - seen.getTime()) / 60000);
  const time = seen.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Malta' });
  if (mins < 60) return `first seen ${Math.max(1, mins)} min ago`;
  const today = new Date().toLocaleDateString('en-GB', { timeZone: 'Europe/Malta' });
  if (seen.toLocaleDateString('en-GB', { timeZone: 'Europe/Malta' }) === today) return `first seen today ${time}`;
  const days = Math.round((Date.now() - seen.getTime()) / 86400000);
  return days <= 1 ? 'first seen yesterday' : `first seen ${days} days ago`;
}

// "today", "yesterday", "12 days ago", "14 months ago", "3 years ago". Same as render.ts.
function agoText(iso) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 60) return `${days} days ago`;
  if (days < 730) return `${Math.round(days / 30.44)} months ago`;
  return `${Math.floor(days / 365.25)} years ago`;
}

// "first seen" only when firstSeenAt is our own sighting; else when the role was first posted.
const dateLine = (job) => (job.dateKind === 'posted' ? `posted ${agoText(job.openSince)}` : seenText(job.firstSeenAt));

// openSince is a lower bound, so "90+ days old" always holds.
function ageFlag(job) {
  if (!job.age || job.age === 'recent') return null;
  return el('span', {
    className: `age-flag age-${job.age}`,
    textContent: job.age === 'very-old' ? 'Over a year old' : '90+ days old',
    title: `First posted ${dateText(job.openSince)}. Roles listed this long are often always-open postings.`,
  });
}

// Same as workTags in src/pipeline/worktype.ts: on-site and full-time add nothing.
function workTags(job) {
  const tags = [];
  if (job.workplace === 'hybrid') tags.push('Hybrid');
  else if ((job.workplace === 'remote' || job.remote) && !/remote/i.test(job.location)) tags.push('Remote');
  if (job.employment === 'contract') tags.push('Contract');
  else if (job.employment === 'part-time') tags.push('Part-time');
  else if (job.employment === 'internship') tags.push('Internship');
  return tags;
}

function card(job) {
  const a = el('a', { className: 'card', href: job.path });
  // Plain click opens the detail modal; cmd/ctrl/middle click opens the job's own page.
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    void openJob(job.id, job);
  });
  const logo = el('div', { className: 'logo', ariaHidden: 'true' });
  fillLogo(logo, job);
  const top = el('div', { className: 'card-top' }, logo);
  if (job.linkedin === 'not_yet') top.append(el('span', { className: 'tag tag-unseen', textContent: 'Not on LinkedIn' }));
  else if (job.linkedin === 'seen') top.append(el('span', { className: 'tag tag-li', textContent: `LinkedIn +${job.linkedinLagDays}d` }));
  else if (job.status !== 'Open') top.append(el('span', { className: `tag tag-${job.status.toLowerCase()}`, textContent: job.status }));
  const where = [job.location || job.region, ...workTags(job), job.level, job.family !== 'Other' ? job.family : ''].filter(Boolean).join(' · ');
  a.append(
    top,
    el('div', {}, el('h3', { textContent: job.title }), el('div', { className: 'company', textContent: job.company })),
    el('div', { className: 'meta', textContent: where }),
    el('div', { className: 'seen' }, dateLine(job), ...(ageFlag(job) ? [' ', ageFlag(job)] : [])),
  );
  return a;
}

// ---------- job detail ----------

const dateText = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Malta' });
const dateTimeText = (iso) => `${dateText(iso)}, ${new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Malta' })}`;

const HISTORY_TEXT = {
  imported: 'Already open when we started watching this employer',
  created: 'Posted',
  changed: 'Changed',
  reposted: 'Posted again after being closed',
  removed: "Closed on the employer's site",
};

let currentJob = null;
function renderJob(job) {
  currentJob = job;
  fillLogo($('job-logo'), job);
  $('job-title').textContent = job.title;
  $('job-company').textContent = job.company;
  const tag = $('job-tag');
  tag.hidden = !job.status || job.status === 'Open';
  if (!tag.hidden) { tag.className = `tag tag-${job.status.toLowerCase()}`; tag.textContent = job.status; }
  $('job-closed').hidden = !job.closed;
  const old = !job.closed && job.age && job.age !== 'recent';
  $('job-age').hidden = !old;
  if (old) $('job-age').textContent = `First posted on ${dateText(job.openSince)}, ${job.age === 'very-old' ? 'over a year ago' : 'more than 90 days ago'}. Roles listed this long are often always-open postings, so check with the employer that it is still being filled.`;
  const apply = $('job-apply');
  apply.hidden = !job.url;
  if (job.url) apply.href = job.url;
  apply.textContent = job.closed ? 'Open employer page ↗' : 'View and apply ↗';

  // A backfilled job's firstSeenAt is the employer's posting date, not when we saw it.
  const imported = (job.history ?? []).some((h) => h.type === 'imported');
  const facts = [
    ['Location', job.location || job.region],
    // Left out when no source says (never a guessed "On-site").
    ['Work type', WORKPLACE_TEXT[job.workplace] ?? (job.remote || /remote/i.test(job.location) ? 'Remote' : '')],
    ['Job type', EMPLOYMENT_TEXT[job.employment] ?? ''],
    ['Level', job.level],
    ['Area', job.family !== 'Other' ? job.family : ''],
    ['Department', job.department],
    ['Posted by employer', job.postedAt ? dateText(job.postedAt) : ''],
    ['First posted', job.history && job.dateKind === 'posted' && job.openSince !== job.postedAt ? dateText(job.openSince) : ''],
    ['First seen', job.firstSeenAt && !imported && job.history ? dateTimeText(job.firstSeenAt) : ''],
    ['Last checked', job.lastSeenAt ? dateTimeText(job.lastSeenAt) : ''],
  ].filter(([, v]) => v);
  $('job-facts').replaceChildren(...facts.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));

  const history = job.history ?? [];
  $('job-history-box').hidden = history.length === 0;
  $('job-history').replaceChildren(...history.map((h) => el('li', {},
    el('time', { dateTime: h.at, textContent: dateTimeText(h.at) }),
    el('span', { textContent: HISTORY_TEXT[h.type] ?? h.type }),
    ...h.changes.map((c) => el('span', { className: 'meta', textContent: c })),
  )));
  $('job-nudge').hidden = signedUp();
  $('job-nudge-text').textContent = `Get ${signupPhrase(jobContext(job))} in a free daily email.`;
}

// ---------- AI summary ----------

const UNAVAILABLE_TEXT = {
  busy: 'Summaries are busy right now. Try again in a few minutes, or read the full ad on the employer\'s page.',
  no_description: 'We couldn\'t read a description for this job. The full ad is on the employer\'s page.',
  failed: 'We couldn\'t summarise this job just now. The full ad is on the employer\'s page.',
};

function summaryList(title, items) {
  if (!items?.length) return null;
  return el('div', {}, el('h3', { textContent: title }), el('ul', {}, ...items.map((t) => el('li', { textContent: t }))));
}

function renderSummary(result) {
  const box = $('job-summary');
  const body = $('job-summary-body');
  if (result === 'loading') {
    box.hidden = false;
    body.replaceChildren(
      el('div', { className: 'summary-loading' }, el('div', { className: 'summary-line' }), el('div', { className: 'summary-line' }), el('div', { className: 'summary-line' })),
      el('p', { className: 'summary-note', textContent: 'Reading the employer\'s job ad…' }),
    );
    return;
  }
  if (!result || (result.status === 'unavailable' && (result.reason === 'disabled' || result.reason === 'closed'))) { box.hidden = true; return; }
  box.hidden = false;
  if (result.status !== 'ready') {
    body.replaceChildren(el('p', { className: 'summary-note', textContent: UNAVAILABLE_TEXT[result.reason] ?? UNAVAILABLE_TEXT.failed }));
    return;
  }
  const s = result.summary;
  const chips = [s.salary, s.workArrangement, s.employmentType, ...(s.languages ?? []).map((l) => `Speaks ${l}`)].filter(Boolean);
  body.replaceChildren(...[
    el('p', { className: 'summary-overview', textContent: s.overview }),
    chips.length ? el('div', { className: 'summary-chips' }, ...chips.map((c) => el('span', { textContent: c }))) : null,
    summaryList('What you\'ll do', s.responsibilities),
    summaryList('What you need', s.requirements),
    summaryList('Nice to have', s.niceToHave),
    summaryList('Benefits', s.benefits),
  ].filter(Boolean));
}

let jobRequest = 0;
let jobsOpened = 0;
async function openJob(id, preview) {
  const req = ++jobRequest;
  jobsOpened += 1;
  const current = () => req === jobRequest && !$('job').hidden;
  if (preview) renderJob(preview);
  renderSummary('loading');
  if ($('job').hidden) openDialog('job');
  try { history.replaceState(null, '', `#job=${id}`); } catch { /* ignore */ }
  const path = `/api/jobs/${encodeURIComponent(id)}`;
  api(`${path}/summary`)
    .then((summary) => { if (current()) renderSummary(summary); })
    .catch(() => { if (current()) renderSummary({ status: 'unavailable', reason: 'failed' }); });
  try {
    const detail = await api(path);
    if (current()) renderJob(detail);
  } catch {
    if (!preview && req === jobRequest) closeDialog($('job'));
  }
}

$('job-signup').addEventListener('click', () => { const ctx = jobContext(currentJob); closeDialog($('job')); openSignup(ctx); });

// ---------- dialogs ----------

let lastFocus = null;
function openDialog(id) {
  lastFocus = document.activeElement;
  const overlay = $(id);
  overlay.hidden = false;
  document.body.classList.add('dialog-open');
  (id === 'job' ? overlay.querySelector('.close') : overlay.querySelector('input, button:not(.close)'))?.focus();
  if (id === 'signup') { renderSignupPrefs(); hidePrompt(); markPrompted(); }
  if (id === 'filters') $('show-btn').textContent = state.last ? `Show ${state.last.matching.toLocaleString('en-GB')} jobs` : 'Show jobs';
}
function closeDialog(overlay) {
  overlay.hidden = true;
  if (overlay.id === 'job' && location.hash.startsWith('#job=')) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch { /* ignore */ }
  }
  document.body.classList.remove('dialog-open');
  lastFocus?.focus?.();
  // Reading a third job is real interest: offer the daily email once it closes.
  if (overlay.id === 'job' && jobsOpened >= PROMPT_AFTER_JOBS) maybePrompt(jobContext(currentJob));
}
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => (b.dataset.open === 'signup' ? openSignup() : openDialog(b.dataset.open))));
document.querySelectorAll('.overlay').forEach((o) => {
  o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-close]')) closeDialog(o); });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  document.querySelectorAll('.overlay:not([hidden])').forEach(closeDialog);
});

$('clear-filters').addEventListener('click', () => {
  state.levels.clear(); state.regions.clear(); state.workplaces.clear(); state.employments.clear(); state.languages.clear(); state.statuses.clear(); state.since = 'any'; state.age = 'any';
  state.family = 'All'; state.unseen = false;
  renderFilterGroups(); refresh();
});

// Daily email filters in the sign-up dialog: countries (the visitor's own
// pre-ticked) and areas. Nothing ticked means everything.
function renderSignupPrefs() {
  const s = state.summary;
  const box = $('signup-prefs');
  if (!s) return;
  if (box.dataset.ready) { applySignupContext(); return; }
  box.dataset.ready = '1';
  const names = (s.regions ?? []).map((r) => r.name).filter((r) => r !== 'Other');
  const regions = [...HUBS.filter((h) => names.includes(h)), ...names.filter((n) => !HUBS.includes(n))];
  const families = (s.families ?? []).map((f) => f.name).filter((f) => f !== 'Other');
  // Long lists show the first `visible` (plus anything ticked) and a "More" pill for the rest.
  const group = (legend, hint, name, values, checked, visible = Infinity) => {
    const options = el('div', { className: 'group-options' });
    const hidden = [];
    values.forEach((v, i) => {
      const input = el('input', { type: 'checkbox', name, value: v });
      input.checked = checked.includes(v);
      const label = el('label', { className: 'pill pref-pill' }, input, document.createTextNode(v));
      if (i >= visible && !input.checked) { label.hidden = true; hidden.push(label); }
      options.append(label);
    });
    if (hidden.length) {
      const more = el('button', { type: 'button', className: 'pill', textContent: `+ ${hidden.length} more` });
      more.addEventListener('click', () => { hidden.forEach((l) => { l.hidden = false; }); more.remove(); });
      options.append(more);
    }
    return el('fieldset', { className: 'pref-group' }, el('legend', { textContent: legend }), el('p', { className: 'pref-hint', textContent: hint }), options);
  };
  box.replaceChildren(
    group('Countries', 'Leave all unticked for every country in Europe.', 'regions', regions, s.visitorRegion ? [s.visitorRegion] : [], 8),
    group('Areas', 'Leave all unticked for every area.', 'families', families, []),
  );
  applySignupContext();
}

// ---------- sign-up context and prompts ----------
// The daily email starts with what the visitor is looking at: the job they
// read, or the filters they browse with. They can change it in the dialog.

let signupContext = { regions: [], families: [] };

function browsingContext() {
  const regions = [...state.regions];
  if (!regions.length && state.workplaces.size === 1 && state.workplaces.has('remote')) regions.push('Remote');
  return { regions, families: state.family !== 'All' ? [state.family] : [] };
}

function jobContext(job) {
  if (!job) return browsingContext();
  return { regions: job.region && job.region !== 'Other' ? [job.region] : [], families: job.family && job.family !== 'Other' ? [job.family] : [] };
}

// Nothing chosen: the visitor's own country, as before.
function withDefaults(ctx) {
  const region = state.summary?.visitorRegion;
  return { regions: ctx.regions.length ? ctx.regions : region ? [region] : [], families: ctx.families };
}

// "new Payments jobs in Malta", "new remote iGaming jobs". Same as signupPhrase in src/site/render.ts.
function signupPhrase(ctx) {
  const what = `${ctx.families.length === 1 ? FAMILY_LABELS[ctx.families[0]] ?? ctx.families[0] : 'iGaming'} jobs`;
  if (ctx.regions.length !== 1) return `new ${what}`;
  return ctx.regions[0] === 'Remote' ? `new remote ${what}` : `new ${what} ${regionWhere(ctx.regions[0])}`;
}

function applySignupContext() {
  const ctx = withDefaults(signupContext);
  for (const input of document.querySelectorAll('#signup-prefs input[type=checkbox]')) {
    input.checked = (input.name === 'regions' ? ctx.regions : ctx.families).includes(input.value);
    const label = input.closest('label');
    if (input.checked && label?.hidden) label.hidden = false;
  }
  if (!$('signup-intro').hidden) $('signup-title').textContent = `Get ${signupPhrase(ctx)} by email`;
}

function openSignup(ctx = browsingContext()) {
  signupContext = ctx;
  openDialog('signup');
}

const signedUp = () => Boolean(state.token || state.last?.signedIn);

function readPromptAt() {
  try { return Number(localStorage.getItem(PROMPT_KEY)) || 0; } catch { return 0; }
}
let promptedThisPage = false;
function markPrompted() {
  promptedThisPage = true;
  try { localStorage.setItem(PROMPT_KEY, String(Date.now())); } catch { /* private mode: once per page */ }
}

let promptContext = { regions: [], families: [] };

// A box at the bottom of the screen that never blocks the page: shown once,
// then quiet for a week whatever the visitor does.
function maybePrompt(ctx) {
  if (signedUp() || promptedThisPage || !$('prompt').hidden) return;
  if (document.querySelector('.overlay:not([hidden])')) return;
  if (Date.now() - readPromptAt() < PROMPT_QUIET_MS) return;
  markPrompted();
  promptContext = ctx;
  $('prompt-title').textContent = `Get ${signupPhrase(withDefaults(ctx))} by email`;
  $('prompt').hidden = false;
}
function hidePrompt() { $('prompt').hidden = true; }

$('prompt-close').addEventListener('click', hidePrompt);
$('prompt-more').addEventListener('click', () => { const email = $('pr-email').value; hidePrompt(); openSignup(promptContext); if (email) $('su-email').value = email; });
$('prompt-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('prompt-error');
  err.hidden = true;
  const ctx = withDefaults(promptContext);
  const email = $('pr-email').value.trim();
  try {
    const data = await submitSignup({ email, regions: ctx.regions, families: ctx.families });
    $('prompt-form').hidden = true;
    $('prompt-more').hidden = true;
    $('prompt-note').textContent = data.emailing
      ? `Almost done: we sent a confirmation link to ${email}. Click it to start the daily email (check spam if it isn't there).`
      : 'Thanks, you are signed up.';
    await refresh();
  } catch (error) {
    err.textContent = error.message;
    err.hidden = false;
  }
});

// Scrolling well down the first page is the other sign of interest.
let scrollWatch = null;
function watchScroll() {
  scrollWatch?.disconnect();
  const target = $('grid').querySelectorAll('a.card')[PROMPT_AFTER_CARDS - 1];
  if (!target || signedUp()) return;
  scrollWatch = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    scrollWatch.disconnect();
    maybePrompt(browsingContext());
  });
  scrollWatch.observe(target);
}

// A card in the grid, so the offer sits where people are already looking.
function signupCard() {
  const ctx = withDefaults(browsingContext());
  const what = signupPhrase(ctx);
  const button = el('button', { type: 'button', className: 'btn btn-orange', textContent: 'Sign up free' });
  button.addEventListener('click', () => openSignup(browsingContext()));
  return el('div', { className: 'card card-signup' },
    el('h3', { textContent: 'Get jobs like these by email' }),
    el('p', { textContent: `${what[0].toUpperCase()}${what.slice(1)}, once a day. Free, one-click unsubscribe.` }),
    button,
  );
}

async function submitSignup(body) {
  const res = await fetch('/api/signups', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(res.status === 400 ? 'Please enter a valid email address.' : 'Something went wrong. Please try again.');
  const data = await res.json();
  saveToken(data.token);
  return data;
}

const picked = (name) => [...document.querySelectorAll(`#signup-prefs input[name="${name}"]:checked`)].map((i) => i.value);

$('signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('signup-error');
  err.hidden = true;
  const body = { email: $('su-email').value.trim(), regions: picked('regions'), families: picked('families') };
  try {
    const data = await submitSignup(body);
    if (data.emailing) {
      // Double opt-in: nothing is sent until the link in that email is clicked.
      const done = $('signup-done');
      done.textContent = `Almost done: we sent a confirmation link to ${body.email}. Click it to start getting the daily email (it can take a few minutes; check spam if it isn't there).`;
      done.hidden = false;
      $('signup-intro').hidden = true;
      $('su-email').closest('form').querySelectorAll('label[for=su-email], #su-email, #signup-prefs, button[type=submit], .fine').forEach((el) => { el.hidden = true; });
    } else {
      closeDialog($('signup'));
    }
    await refresh();
  } catch (error) {
    err.textContent = error.message;
    err.hidden = false;
  }
});

$('more-btn').addEventListener('click', () => void loadMore());

// ---------- search (two inputs, one state) ----------

let debounce;
for (const id of ['q', 'q2']) {
  $(id).addEventListener('input', (e) => {
    state.q = e.target.value.trim();
    for (const other of ['q', 'q2']) if (other !== id) $(other).value = e.target.value;
    clearTimeout(debounce);
    debounce = setTimeout(refresh, 250);
  });
}
$('search-form').addEventListener('submit', (e) => { e.preventDefault(); refresh(); });

// ---------- compact bar ----------

const hero = document.querySelector('.hero');
new IntersectionObserver(([entry]) => { $('compact').hidden = entry.isIntersecting; }, { rootMargin: '-120px 0px 0px 0px' }).observe(hero);

// ---------- boot ----------

loadSummary().catch(() => {});
refresh();
// Shared links: /#job=<id> opens that job's modal.
const sharedJob = location.hash.match(/^#job=([0-9a-f-]{36})$/i)?.[1];
if (sharedJob) void openJob(sharedJob);
// Job and landing pages link to /#signup for the daily email, with the
// region and area to tick: /#signup&region=Malta&family=Payments.
else if (location.hash.startsWith('#signup')) {
  const p = new URLSearchParams(location.hash.slice(1));
  const one = (v) => (v ? [v] : []);
  openSignup({ regions: one(p.get('region')), families: one(p.get('family')) });
}
