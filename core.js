import { L } from './lang.js';
// Dates, money, storage, and backup. Nothing here touches the page.

// ---------- Dates ----------
const p2 = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => ymd(new Date());
export const dayDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const shiftMonth = (ym, by) => { const [y, m] = ym.split('-').map(Number); return ymd(new Date(y, m - 1 + by, 1)).slice(0, 7); };
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(dayDate(s)) === s;

// ---------- Money (whole cents) ----------
const MAX = 1e11;
/** Euro amounts use a comma, like the iPhone keypad, even when the phone's language is English. */
export const decimalMark = () => L.alwaysComma || currency() === 'EUR' ? ',' : new Intl.NumberFormat().formatToParts(1.5).find(p => p.type === 'decimal')?.value || '.';
/** "12,50", "12.50", "1.250" and "1.250,50" all work. Returns cents, or null if it isn't a positive amount. */
export function parseAmount(raw) {
  const s = String(raw).replace(/[\s€$£']/g, '');
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  let whole = s, dec = '';
  if (last >= 0) {
    const mark = s[last], head = s.slice(0, last), tail = s.slice(last + 1);
    const mixed = head.includes(mark === ',' ? '.' : ','), repeated = head.includes(mark);
    if (mixed && repeated) return null;
    const thousands = !mixed && tail.length === 3 && (repeated || /^[1-9]\d{0,2}$/.test(head));
    if (repeated && !thousands) return null;
    if (!thousands) { whole = head; dec = tail; }
  }
  if (dec.length > 2 || (/[.,]/.test(whole) && !/^\d{1,3}([.,]\d{3})+$/.test(whole))) return null;
  const cents = Number(whole.replace(/[.,]/g, '') || 0) * 100 + Number(dec.padEnd(2, '0'));
  return cents > 0 && cents <= MAX ? cents : null;
}
export const plainAmount = (cents, mark = decimalMark()) => (cents / 100).toFixed(2).replace('.', mark);

// ---------- Settings ----------
const LS = globalThis.localStorage;
export const setting = {
  get: (k, d = '') => LS?.getItem(L.prefix + k) ?? d,
  set: (k, v) => LS?.setItem(L.prefix + k, v),
};
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF'];
export const currency = () => CURRENCIES.includes(setting.get('currency')) ? setting.get('currency') : 'EUR';
export const money = (cents, more) => {
  const mark = decimalMark(), group = mark === ',' ? '.' : ',';
  return new Intl.NumberFormat(L.locale, { style: 'currency', currency: currency(), useGrouping: 'always', ...more }).formatToParts(cents / 100)
    .map(p => p.type === 'decimal' ? mark : p.type === 'group' && /[.,]/.test(p.value) ? group : p.value).join('');
};

export const wholeNumber = cents => money(cents, { style: 'decimal', maximumFractionDigits: 0 });

// ---------- Categories ----------
// Removed ones stay as {deleted: true}, so restoring a backup doesn't bring the originals back.
export const DEFAULTS = [
  ['groceries', 'shopping-cart'], ['eating-out', 'fork-knife'], ['home', 'house-line'], ['transport', 'train'], ['health', 'heartbeat'], ['shopping', 'bag'], ['fun', 'film-slate'], ['subscriptions', 'arrows-clockwise'], ['work', 'briefcase'], ['other', 'package'],
  ['salary', 'money', 'income'], ['freelance', 'laptop', 'income'], ['refunds', 'arrow-u-up-left', 'income'], ['gifts', 'gift', 'income'], ['income-other', 'tray-arrow-down', 'income'],
].map(([id, icon, type], order) => ({ id, name: L.cats[id], icon, order, updatedAt: 0, ...(type && { type }) }));
// Income is marked type: 'income'. Expenses have no type, like the ones saved before income existed.
export const kindOf = x => x.type === 'income' ? 'income' : 'expense';
const fallback = kind => kind === 'income' ? 'income-other' : 'other';
export const isFallback = id => id === 'other' || id === 'income-other';
export const fallbackCat = kind => cats.get(fallback(kind));

// ---------- Library ----------
export const entries = new Map(), cats = new Map();
export const liveCats = kind => [...cats.values()].filter(c => !c.deleted && kindOf(c) === kind).sort((a, b) => isFallback(a.id) - isFallback(b.id) || a.order - b.order);
export const catOf = x => { const c = cats.get(x.cat); return c && !c.deleted && kindOf(c) === kindOf(x) ? c : fallbackCat(kindOf(x)); };
export const newestFirst = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt;
/** A month's entries. Months that haven't started also show the subscriptions they will have. */
export const inMonth = (ym, kind) => [...entries.values()].filter(x => kindOf(x) === kind && x.date.startsWith(ym)).concat(kind === 'expense' ? planned(ym) : []).sort(newestFirst);
export const sum = list => list.reduce((s, x) => s + x.cents, 0);
export function search(q, kind) {
  const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = norm(q).split(/\s+/).filter(Boolean);
  return [...entries.values()].filter(x => kindOf(x) === kind).filter(x => {
    const hay = norm(`${x.note} ${x.back?.from || ''} ${catOf(x).name} ${plainAmount(x.cents, '.')} ${plainAmount(x.cents, ',')}`);
    return words.every(w => hay.includes(w));
  }).sort(newestFirst);
}

// ---------- Total savings ----------
/** What you had at the start of a month: {cents, month, updatedAt}, or null. */
export function start() {
  try { const s = JSON.parse(setting.get('start', 'null')); return okStart(s) ? s : null; } catch { return null; }
}
const okStart = s => Number.isInteger(s?.cents) && s.cents > 0 && s.cents <= MAX && isDay(s.month + '-01');
export const setStart = (cents, month) => setting.set('start', JSON.stringify(cents ? { cents, month, updatedAt: Date.now() } : null));
/** Everything the overview shows for a month. `before` is null when it can't be known. */
export function overview(ym) {
  const income = sum(inMonth(ym, 'income')), spent = sum(inMonth(ym, 'expense')), saved = income - spent, s = start();
  let before = null;
  if (s && ym >= s.month) {
    before = s.cents;
    for (const x of entries.values()) { const m = x.date.slice(0, 7); if (m >= s.month && m < ym) before += kindOf(x) === 'income' ? x.cents : -x.cents; }
    for (let m = shiftMonth(today().slice(0, 7), 1); m < ym; m = shiftMonth(m, 1)) before -= sum(planned(m));
  }
  return { income, spent, saved, before, after: before === null ? null : before + saved, growth: before > 0 ? saved / before : null };
}

// ---------- Money to get back ----------
// An expense may hold back: {cents, from, links: [{id, cents}]}. Each link is an income that paid some of it back; if that
// income is deleted, the money is owed again.
const got = x => (x.back?.links || []).reduce((s, l) => s + (entries.has(l.id) ? l.cents : 0), 0);
export const owed = x => x.back ? Math.max(0, x.back.cents - got(x)) : 0;
/** What an expense really costs: the part to get back is left out. */
export const net = x => x.cents - (x.back?.cents || 0);
const netSum = list => list.reduce((s, x) => s + net(x), 0);
/** Everything still owed, the oldest first. */
export const allOwed = () => [...entries.values()].filter(x => owed(x) > 0).sort((a, b) => newestFirst(b, a));
/** Names used before, the latest first. */
export const people = () => [...new Set([...entries.values()].filter(x => x.back?.from).sort((a, b) => b.updatedAt - a.updatedAt).map(x => x.back.from))].slice(0, 6);
/** Incomes that could be this money: the same amount, or the person's name in the text. `free` is what no other expense uses. */
export function paidBy(x, cents) {
  const used = linked(), name = plain(x.back.from);
  return [...entries.values()].filter(e => kindOf(e) === 'income' && e.date >= x.date).map(e => ({ e, free: e.cents - (used.get(e.id) || 0) }))
    .filter(({ e, free }) => free > 0 && (free === cents || (name.length > 2 && ` ${plain(e.note)} `.includes(` ${name} `))))
    .sort((a, b) => (b.free === cents) - (a.free === cents) || newestFirst(b.e, a.e)).slice(0, 3);
}
/** Marks money as received: from an income already here, or from a new one added under refunds. Returns an undo. */
export async function receive(x, { income, free, cents, note }) {
  const t = Date.now(), fresh = income ? null : { id: crypto.randomUUID(), cents, cat: catOf({ cat: 'refunds', type: 'income' }).id, note: note.slice(0, 80), date: today(), createdAt: t, updatedAt: t, type: 'income' };
  const link = { id: (income || fresh).id, cents: Math.min(owed(x), income ? free : cents) }, links = x.back.links.filter(l => entries.has(l.id));
  await commit({ put: [{ ...x, back: { ...x.back, links: [...links, link] }, updatedAt: t }, ...(fresh ? [fresh] : [])] });
  return () => commit({ put: [x], del: fresh ? [fresh.id] : [] });
}
function okBack(b, cents) {
  if (!Number.isInteger(b?.cents) || b.cents <= 0) return null;
  return { cents: Math.min(b.cents, cents), from: str(b.from, 40), links: (Array.isArray(b.links) ? b.links : []).filter(l => okId(l?.id) && Number.isInteger(l.cents) && l.cents > 0).slice(0, 50).map(l => ({ id: l.id, cents: l.cents })) };
}

// ---------- Projects ----------
// {id, name, icon, plan, from, to, createdAt, picked, updatedAt}. Only trips have dates. An entry belongs to at most one project,
// through its own `proj`; when a project is deleted its entries stay. `picked` is when expenses were last chosen.
const okProject = p => okId(p?.id) && typeof p.name === 'string' && !!p.name && (p.plan === undefined || (Number.isInteger(p.plan) && p.plan > 0 && p.plan <= MAX)) && (p.from === undefined ? p.to === undefined : isDay(p.from) && isDay(p.to) && p.from <= p.to);
let read = ['', new Map()];
const projectMap = () => {
  const raw = setting.get('projects', '[]');
  if (raw !== read[0]) { let list = []; try { list = JSON.parse(raw).filter(okProject); } catch { /* Unreadable: none */ } read = [raw, new Map(list.map(p => [p.id, p]))]; }
  return read[1];
};
export const projects = () => [...projectMap().values()];
const setProjects = list => setting.set('projects', JSON.stringify(list));
export const projectOf = x => x.proj && projectMap().get(x.proj) || null;
export const dayCount = (a, b) => Math.round((dayDate(b) - dayDate(a)) / 864e5);
/** How much of each income has already gone to money to get back. */
function linked() {
  const used = new Map();
  for (const e of entries.values()) for (const l of e.back?.links || []) used.set(l.id, (used.get(l.id) || 0) + l.cents);
  return used;
}
/** What an entry counts for in a project: an expense without the part to get back, an income without what paid that part back. */
export function worth() {
  const used = linked();
  return x => kindOf(x) === 'income' ? Math.max(0, x.cents - (used.get(x.id) || 0)) : net(x);
}
export function saveProject({ id, name, icon, plan, from, to }) {
  const old = projectMap().get(id), t = Date.now();
  const p = { id: id || crypto.randomUUID(), name, icon, ...(plan && { plan }), ...(from && { from, to }), createdAt: old?.createdAt || t, ...(old?.picked && { picked: old.picked }), updatedAt: t };
  setProjects([...projects().filter(o => o.id !== p.id), p]);
  return p;
}
/** Deletes a project but none of its entries. Returns an undo. */
export function removeProject(id) {
  const p = projectMap().get(id);
  setProjects(projects().filter(o => o.id !== id));
  return () => setProjects([...projects().filter(o => o.id !== id), p]);
}
/** Entries that could be in a trip because of their date: spent during it, not a subscription and not in another project. */
export const suits = (p, x) => !!p.from && x.date >= p.from && x.date <= p.to && kindOf(x) === 'expense' && byHand(x) && catOf(x).id !== 'subscriptions' && !projectOf(x);
/** What starts ticked: what is already in, plus, for a trip, what suits it and arrived since the last choice. */
export const ticked = p => new Set([...entries.values()].filter(x => x.proj === p.id || (suits(p, x) && x.createdAt > (p.picked || 0))).map(x => x.id));
/** Makes the chosen entries, and only those, part of the project. */
export async function choose(id, chosen) {
  const t = Date.now(), put = [];
  for (const x of entries.values()) {
    if (chosen.has(x.id) && !projectOf(x)) put.push({ ...x, proj: id, updatedAt: t });
    else if (!chosen.has(x.id) && x.proj === id) { const { proj, ...rest } = x; put.push({ ...rest, updatedAt: t }); }
  }
  if (put.length) await commit({ put });
  setProjects(projects().map(p => p.id === id ? { ...p, picked: t, updatedAt: t } : p));
}
/** Everything a project's page shows. */
export function projectSums(p) {
  const value = worth(), list = [...entries.values()].filter(x => x.proj === p.id).sort(newestFirst), out = list.filter(x => kindOf(x) === 'expense'), now = today();
  const add = xs => xs.reduce((s, x) => s + value(x), 0), spent = add(out), income = add(list.filter(x => kindOf(x) === 'income')), by = new Map();
  for (const x of out) if (value(x)) by.set(catOf(x), (by.get(catOf(x)) || 0) + value(x));
  const there = p.from ? add(out.filter(x => x.date >= p.from && x.date <= p.to)) : 0, end = p.to > now ? now : p.to;
  return { list, value, spent, income, cost: spent - income, owed: out.reduce((s, x) => s + owed(x), 0), cats: [...by].sort((a, b) => b[1] - a[1]), perDay: there && p.from <= now ? there / (dayCount(p.from, end) + 1) : 0, steps: steps(p, out, add) };
}
/** The chart: a trip by day, week or month depending on how long it is, with what was paid before and after; a project by month. */
function steps(p, out, add) {
  if (!out.length) return [];
  const all = out.map(x => x.date).sort(), length = p.from ? dayCount(p.from, p.to) + 1 : 0, cols = [], within = (a, b) => add(out.filter(x => x.date >= a && x.date <= b));
  if (length && length <= 98) {
    const by = length <= 14 ? 1 : 7;
    for (let i = 0; i < length; i += by) { const d = dayDate(p.from), e = dayDate(p.from); d.setDate(d.getDate() + i); e.setDate(e.getDate() + Math.min(length, i + by) - 1); cols.push({ day: ymd(d), by, cents: within(ymd(d), ymd(e)) }); }
  } else {
    const first = (p.from || all[0]).slice(0, 7), last = (p.to || all.at(-1)).slice(0, 7), many = (+last.slice(0, 4) - +first.slice(0, 4)) * 12 + +last.slice(5) - +first.slice(5) >= 12;
    if (many) for (let y = +first.slice(0, 4); y <= +last.slice(0, 4); y++) cols.push({ day: `${y}-01-01`, by: 'year', cents: add(out.filter(x => x.date.startsWith(y) && (!p.from || (x.date >= p.from && x.date <= p.to)))) });
    else for (let m = first; m <= last; m = shiftMonth(m, 1)) cols.push({ day: m + '-01', by: 'month', cents: add(out.filter(x => x.date.startsWith(m) && (!p.from || (x.date >= p.from && x.date <= p.to)))) });
  }
  if (p.from) {
    const before = within('', shiftDay(p.from, -1)), after = within(shiftDay(p.to, 1), '9999');
    if (before) cols.unshift({ by: 'before', cents: before });
    if (after) cols.push({ by: 'after', cents: after });
  }
  return cols;
}
const shiftDay = (s, by) => { const d = dayDate(s); d.setDate(d.getDate() + by); return ymd(d); };
/** A month's everyday expenses: what belongs to a project would distort the comparison with other months. */
const everyday = ym => inMonth(ym, 'expense').filter(x => !projectOf(x));

// ---------- Compared to usual ----------
const byHand = x => !/-\d{4}-\d{2}$/.test(x.id); // subscriptions add themselves, so they don't show that a month was filled in
const euros = cents => Math.round(cents / 100) * 100;
/**
 * A month's spending against the average of the three months before it, in whole euros. The current month is compared up to
 * today's date, and so are the others. Months nobody filled in are left out. Null when there is nothing to compare.
 */
export function usual(ym) {
  const now = today(), current = ym === now.slice(0, 7), [y, m, d] = now.split('-').map(Number), day = current && d < new Date(y, m, 0).getDate() ? d : 31;
  if (ym > now.slice(0, 7)) return null;
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(ym, i - 5), all = everyday(m), by = new Map(), list = all.filter(x => +x.date.slice(8) <= day);
    for (const x of list) if (net(x)) { const c = catOf(x); by.set(c, (by.get(c) || 0) + net(x)); }
    return { ym: m, filled: all.some(byHand), list, by };
  });
  const last = months[5], base = months.slice(2, 5).filter(m => m.filled);
  if (!last.filled || !base.length) return null;
  const compare = of => { const spent = euros(of(last)), avg = euros(base.reduce((s, m) => s + of(m), 0) / base.length); return { spent, avg, diff: spent - avg }; };
  const cats = [...new Set([last, ...base].flatMap(m => [...m.by.keys()]))].map(c => ({ c, ...compare(m => m.by.get(c) || 0) }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff) || b.spent - a.spent);
  return { day: day < 31 ? day : null, months, base: base.map(m => m.ym), total: compare(m => netSum(m.list)), cats };
}

// ---------- Trends ----------
/**
 * How a month's spending adds up day by day, next to the usual months. For the month in progress it also estimates the total:
 * what is already spent plus what is usually spent in the days that are left.
 */
export function pace(ym) {
  const [y, m] = ym.split('-').map(Number), last = new Date(y, m, 0).getDate(), now = today(), open = ym === now.slice(0, 7) && +now.slice(8) < last, day = open ? +now.slice(8) : last;
  const u = usual(ym), upTo = (list, d) => netSum(list.filter(x => +x.date.slice(8) <= d)), all = everyday(ym), line = (n, at) => Array.from({ length: n + 1 }, (_, d) => at(d));
  const spent = upTo(all, day), own = line(day, d => upTo(all, d));
  if (!u) return { open, day, last, spent, own, usual: null };
  const base = u.base.map(everyday), usually = line(last, d => d === last ? base.reduce((s, l) => s + netSum(l), 0) / base.length : base.reduce((s, l) => s + upTo(l, d), 0) / base.length);
  // Subscriptions still due this month are already saved with their date, so the estimate is never below them.
  const total = euros(spent + Math.max(usually[last] - usually[day], netSum(all) - spent)), avg = euros(usually[last]);
  return { open, day, last, spent, own, usual: usually, total, avg, diff: total - avg };
}
/** What was saved in each of the six months up to this one. The average leaves out the month in progress. */
export function savedOver(ym) {
  const now = today(), months = Array.from({ length: 6 }, (_, i) => {
    const m = shiftMonth(ym, i - 5), income = inMonth(m, 'income'), spent = inMonth(m, 'expense');
    return { ym: m, filled: [...income, ...spent].some(byHand), open: m === now.slice(0, 7), saved: sum(income) - sum(spent) };
  });
  const filled = months.filter(m => m.filled), done = filled.filter(m => !m.open), total = list => list.reduce((s, m) => s + m.saved, 0);
  return filled.length ? { months, count: filled.length, total: euros(total(filled)), average: done.length ? euros(total(done) / done.length) : null } : null;
}

// ---------- Year in review ----------
export const firstYear = () => [...entries.values()].reduce((y, x) => Math.min(y, +x.date.slice(0, 4)), +today().slice(0, 4));
/** A whole year, from the months that were filled in. Null when there are none. */
export function yearOf(y) {
  const now = today(), all = [], months = Array.from({ length: 12 }, (_, i) => {
    const ym = `${y}-${p2(i + 1)}`, open = ym === now.slice(0, 7), income = ym > now ? [] : inMonth(ym, 'income'), spent = ym > now.slice(0, 7) ? [] : inMonth(ym, 'expense'), filled = [...income, ...spent].some(byHand);
    if (filled) all.push(...spent);
    return { ym, open, filled, earned: filled ? sum(income) : 0, spent: filled ? sum(spent) : 0, days: open ? +now.slice(8) : new Date(y, i + 1, 0).getDate() };
  }).map(m => ({ ...m, saved: m.earned - m.spent }));
  const filled = months.filter(m => m.filled), add = k => filled.reduce((s, m) => s + m[k], 0);
  if (!filled.length) return null;
  const done = filled.filter(m => !m.open).sort((a, b) => b.saved - a.saved), cats = new Map(), shops = new Map(), isSub = x => !byHand(x) || catOf(x).id === 'subscriptions';
  for (const x of all) {
    cats.set(catOf(x), (cats.get(catOf(x)) || 0) + x.cents);
    if (!x.note || isSub(x)) continue;
    const k = plain(x.note), s = shops.get(k) || { name: x.note, times: 0, cents: 0 };
    s.times++; s.cents += x.cents; shops.set(k, s);
  }
  return {
    months, count: filled.length, earned: add('earned'), spent: add('spent'), saved: add('saved'), perDay: add('spent') / add('days'),
    best: done.length > 1 ? done[0] : null, worst: done.length > 1 ? done.at(-1) : null,
    cats: [...cats].sort((a, b) => b[1] - a[1]).slice(0, 5), shops: [...shops.values()].filter(s => s.times > 1).sort((a, b) => b.times - a.times || b.cents - a.cents).slice(0, 3),
    biggest: all.reduce((a, x) => !a || x.cents > a.cents ? x : a, null), subs: sum(all.filter(isSub)),
  };
}

// ---------- Storage (IndexedDB) ----------
let db;
const asked = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** Writes everything or nothing; memory changes only after the save has finished. */
async function commit({ put = [], del = [], cat = [] }) {
  const tx = db.transaction(['expenses', 'cats'], 'readwrite');
  const done = new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => no(tx.error); });
  for (const x of put) tx.objectStore('expenses').put(x);
  for (const id of del) tx.objectStore('expenses').delete(id);
  for (const c of cat) tx.objectStore('cats').put(c);
  await done;
  for (const x of put) entries.set(x.id, x);
  for (const id of del) entries.delete(id);
  for (const c of cat) cats.set(c.id, c);
}
export async function open() {
  const r = indexedDB.open(L.db, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('expenses', { keyPath: 'id' });
    const s = r.result.createObjectStore('cats', { keyPath: 'id' });
    for (const c of DEFAULTS) s.put(c);
  };
  db = await asked(r);
  await load();
  // Imported before these shops had their current name.
  const names = { 'Tap & Go Torino': 'GTT Tap & Go Torino', GTT: 'GTT Tap & Go Torino', 'Ouvert Di Perl': 'Ouvert - Noleggio attrezzatura' };
  const old = [...entries.values()].filter(x => x.id.startsWith('bank-') && Object.hasOwn(names, x.note));
  if (old.length) await commit({ put: old.map(x => ({ ...x, note: names[x.note], updatedAt: Date.now() })) }).catch(() => {});
}
export async function load() {
  const tx = db.transaction(['expenses', 'cats']);
  const [xs, cs] = await Promise.all([asked(tx.objectStore('expenses').getAll()), asked(tx.objectStore('cats').getAll())]);
  entries.clear(); cats.clear();
  for (const x of xs) entries.set(x.id, x);
  // Default categories added in an update appear here; ones never renamed by hand (updatedAt 0) take their current name.
  for (const c of DEFAULTS) cats.set(c.id, c);
  for (const c of cs) cats.set(c.id, c.updatedAt || !cats.has(c.id) ? c : cats.get(c.id));
}

// ---------- Changes ----------
export async function saveEntry(kind, { id, cents, cat, note, date, back }) {
  const old = entries.get(id), t = Date.now();
  const x = { id: id || crypto.randomUUID(), cents, cat, note, date, createdAt: old?.createdAt || t, updatedAt: t, ...(kind === 'income' && { type: 'income' }), ...(back && { back: { ...back, links: old?.back?.links || [] } }), ...(old?.proj && { proj: old.proj }) };
  await commit({ put: [x] });
  return x;
}
export const putBack = x => commit({ put: [x] });
export const removeEntry = id => commit({ del: [id] });
export const nameTaken = (kind, name, id) => liveCats(kind).some(c => c.id !== id && c.name.toLowerCase() === name.toLowerCase());
export function saveCat(kind, id, name, icon) {
  const old = cats.get(id), order = Math.max(...[...cats.values()].map(c => c.order)) + 1;
  return commit({ cat: [{ order, ...(kind === 'income' && { type: 'income' }), ...old, id: id || crypto.randomUUID(), name, icon, updatedAt: Date.now() }] });
}
export const usedBy = id => [...entries.values()].filter(x => x.cat === id);
/** Removes a category; its entries move to Other. */
export function removeCat(id) {
  if (isFallback(id)) return;
  const t = Date.now();
  return commit({ cat: [{ ...cats.get(id), deleted: true, updatedAt: t }], put: usedBy(id).map(x => ({ ...x, cat: fallback(kindOf(x)), updatedAt: t })) });
}

// ---------- Subscriptions ----------
// {id, name, cents, cat, day, from, made, updatedAt}. `from` is the first month, `made` the last month already looked at.
// Yearly ones also have every: 'year' and come back each year in the month of `from`.
const isMonth = s => typeof s === 'string' && isDay(s + '-01');
const okSub = s => okId(s?.id) && typeof s.name === 'string' && s.name && Number.isInteger(s.cents) && s.cents > 0 && s.cents <= MAX && Number.isInteger(s.day) && s.day >= 1 && s.day <= 31 && isMonth(s.from) && (s.made === '' || isMonth(s.made)) && (s.every === undefined || s.every === 'year');
const isDue = (s, ym) => ym >= s.from && (!s.every || ym.slice(5) === s.from.slice(5));
export function subs() {
  try { return JSON.parse(setting.get('subs', '[]')).filter(okSub).sort((a, b) => !!a.every - !!b.every || a.day - b.day || a.name.localeCompare(b.name)); } catch { return []; }
}
const setSubs = list => setting.set('subs', JSON.stringify(list));
/** The payment day in a month; the 31st becomes the last day of shorter months. */
const payDay = (ym, day) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${p2(Math.min(day, new Date(y, m, 0).getDate()))}`; };
// The same subscription and month always give the same id, so an expense can never be added twice.
const subEntry = (s, ym) => `${s.id}-${ym}`;
/** What subscriptions will add to a month that hasn't started. Only shown, never saved; `sub` tells them apart. */
function planned(ym) {
  if (ym <= today().slice(0, 7)) return [];
  return subs().filter(s => isDue(s, ym) && ym > s.made && !entries.has(subEntry(s, ym)))
    .map(s => ({ id: subEntry(s, ym), sub: s.id, cents: s.cents, cat: catOf(s).id, note: s.name, date: payDay(ym, s.day), createdAt: 0, updatedAt: 0 }));
}
/** Adds the expenses of every month that has started since the last time. Ones deleted by hand are not added again. */
export async function addDue() {
  const now = today().slice(0, 7), oldest = shiftMonth(now, -36), put = [], done = new Set();
  for (const s of subs()) {
    let ym = s.made && s.made >= s.from ? shiftMonth(s.made, 1) : s.from;
    if (ym < oldest) ym = oldest;
    for (; ym <= now; ym = shiftMonth(ym, 1)) {
      const id = subEntry(s, ym), t = Date.now();
      if (isDue(s, ym) && !entries.has(id)) put.push({ id, cents: s.cents, cat: catOf(s).id, note: s.name, date: payDay(ym, s.day), createdAt: t, updatedAt: t });
      done.add(s.id);
    }
  }
  if (!done.size) return;
  if (put.length) await commit({ put });
  setSubs(subs().map(s => done.has(s.id) ? { ...s, made: now } : s));
}
/** The date of the next payment, from today on. */
export function nextPay(s) {
  let ym = today().slice(0, 7);
  while (!isDue(s, ym) || payDay(ym, s.day) < today()) ym = shiftMonth(ym, 1);
  return payDay(ym, s.day);
}
/** A change also applies to this month's expense, but never to earlier months. */
export async function saveSub({ id, name, cents, cat, day, from, every }) {
  const list = subs(), old = list.find(s => s.id === id), now = today().slice(0, 7), same = old && old.from === from && old.every === every;
  const next = { id: id || crypto.randomUUID(), name, cents, cat, day, from, made: same ? old.made : '', updatedAt: Date.now(), ...(every && { every }) };
  const x = old && entries.get(subEntry(old, now));
  // Moved to other months: this month's expense goes if it is still to come, or if the subscription was only just added.
  if (x && !isDue(next, now)) { if (x.date > today() || old.from === now) await commit({ del: [x.id] }); }
  else if (x) await commit({ put: [{ ...x, ...(old.cents !== cents && { cents }), ...(old.name !== name && { note: name }), ...(old.cat !== cat && { cat }), ...(old.day !== day && { date: payDay(now, day) }), updatedAt: Date.now() }] });
  setSubs([...list.filter(s => s.id !== next.id), next]);
  await addDue();
}
/** Stops a subscription. Past expenses stay; this month's goes only if its day hasn't come yet. Returns an undo. */
export async function removeSub(id) {
  const s = subs().find(s => s.id === id), x = entries.get(subEntry(s, today().slice(0, 7))), ahead = x && x.date > today();
  if (ahead) await commit({ del: [x.id] });
  setSubs(subs().filter(o => o.id !== id));
  return async () => { if (ahead) await commit({ put: [x] }); setSubs([...subs().filter(o => o.id !== id), s]); };
}

// ---------- Bank movements (Isybank's or Intesa Sanpaolo's Excel file, Revolut's PDF) ----------
// Read entirely on the phone. Card and account numbers in the file are never saved.
const plain = s => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** An Excel file is a zip of XML files. Returns a function that reads one of them, and their names. */
function unzip(buf) {
  const v = new DataView(buf), files = new Map();
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Not a zip');
  for (let i = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); i > 0; i--) {
    const len = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    files.set(new TextDecoder().decode(new Uint8Array(buf, p + 46, len)), { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at });
    p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const xml = async name => {
    const f = files.get(name);
    if (!f || f.full > 5e7) return null;
    const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), data = new Blob([buf.slice(from, from + f.size)]);
    const text = await new Response(f.method ? data.stream().pipeThrough(new DecompressionStream('deflate-raw')) : data).text();
    return new DOMParser().parseFromString(text, 'application/xml');
  };
  return [xml, [...files.keys()]];
}
const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const textOf = node => tags(node, 't').map(t => t.textContent).join('');
/** Every sheet as rows of {column letter: value}. */
async function sheets(buf) {
  const [xml, names] = unzip(buf), shared = await xml('xl/sharedStrings.xml'), words = shared ? tags(shared, 'si').map(textOf) : [];
  const all = [];
  for (const name of names.filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n))) {
    const doc = await xml(name);
    if (doc) all.push(tags(doc, 'row').map(r => Object.fromEntries(tags(r, 'c').map(c => {
      const raw = tags(c, 'v')[0]?.textContent, type = c.getAttribute('t');
      return [c.getAttribute('r').replace(/\d+/, ''), type === 's' ? words[raw] : type === 'inlineStr' ? textOf(c) : raw === undefined || type === 'str' ? raw : Number(raw)];
    }))));
  }
  return all;
}
/** Excel counts days from 30 December 1899; some files write the date as text instead. */
function bankDay(v) {
  if (typeof v === 'number' && v > 2e4 && v < 1e5) return ymd(new Date(1899, 11, 30 + Math.floor(v)));
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(String(v ?? '').trim()), s = m && `${m[3]}-${p2(m[2])}-${p2(m[1])}`;
  return isDay(s) ? s : null;
}
function bankCents(v) {
  if (typeof v === 'number') return Math.round(v * 100);
  const s = String(v ?? '').trim();
  return (parseAmount(s.replace(/^[+-]/, '')) || 0) * (s[0] === '-' ? -1 : 1);
}
// Shops the bank writes in a messy way or puts in an odd category: [what to look for, name to show, category].
const SHOPS = [
  [/^lime\*/, 'Lime', 'transport'], [/gtt\.to\.it|^gtt spa|^tap ?& ?go torino/, 'GTT Tap & Go Torino', 'transport'], [/tap ?& ?go|\batac\b|trenitalia|\bitalo\b|\btrenord\b/, '', 'transport'],
  [/apple\.com\/bill/, 'Apple', 'subscriptions'], [/netflix/, 'Netflix', 'subscriptions'], [/spotify/, 'Spotify', 'subscriptions'], [/disney ?plus|disney\+/, 'Disney+', 'subscriptions'], [/\bdazn\b/, 'DAZN', 'subscriptions'], [/^paypal \*now /, 'NOW', 'subscriptions'],
  [/vinted/, 'Vinted', 'shopping'], [/^(amazon|amzn)/, 'Amazon', 'shopping'], [/^glovo/, 'Glovo', 'eating-out'], [/^deliveroo/, 'Deliveroo', 'eating-out'], [/satispay/, 'Satispay', 'other'],
  [/\bouvert\b/, 'Ouvert - Noleggio attrezzatura', 'other'],
];
const GROUPS = {
  expense: [[/trasport|carburant|pedaggi|telepass|parchegg|taxi|viagg/, 'transport'], [/ristorant/, 'eating-out'], [/alimentar|supermercat/, 'groceries'], [/\btv\b|internet|telefon|abbonament/, 'subscriptions'], [/utenze|domiciliazion|\bcasa\b|affitt|mutuo|condomin/, 'home'], [/salute|farmac|medic|benessere/, 'health'], [/tempo libero|spettacol|cinema|sport|cultura|svago/, 'fun'], [/regal|abbigliament|shopping|elettronic|acquist/, 'shopping']],
  income: [[/stipend|pension|emolument|cedolin|salary|payroll/, 'salary'], [/rimbors|storn/, 'refunds']],
};
// Words that give a shop away when the bank's own category doesn't help.
const HINTS = [
  [/\b(xbox|playstation|nintendo|steam|cinema|teatro|museo|ticketone|ticketmaster)\b/, 'fun'],
  [/\b(mercato'|esselunga|carrefour|conad|coop|lidl|eurospin|penny|aldi|crai|despar|supermercat\w*|pam)(?=\W|$)|^mercato$/, 'groceries'],
  [/\b(q8|eni|esso|tamoil|shell|carburant\w*|uber|bolt|freenow|telepass|autostrad\w*|easypark|parking|parchegg\w*|flixbus|ryanair|easyjet)\b/, 'transport'],
  [/\b(ristorant\w*|pizzer\w*|trattori\w*|osteri\w*|pub|bar|caff\w*|cafe|mcdonald\w*|burger|gelat\w*|sushi|just eat)\b/, 'eating-out'],
  [/\b(farmac\w*|parafarm\w*|dentist\w*|ottica)\b/, 'health'],
  [/\b(iliad|vodafone|windtre|fastweb|ho mobile|squarespace|icloud|google one|adobe|openai|chatgpt|claude\.ai|anthropic|t3 chat|youtube premium)\b/, 'subscriptions'],
  [/\b(intimissimi|zara|h&m|decathlon|ikea|mediaworld|unieuro|ebay|zalando|tezenis|calzedonia|uniqlo|rifo|gumroad)\b/, 'shopping'],
];
function shopName(raw) {
  const known = SHOPS.find(s => s[1] && s[0].test(plain(raw)));
  if (known) return known[1];
  const person = /(?:\b(?:disposto (?:da|a favore di)|a favore di)|^pagamento da|^(?:payment|transfer) (?:from|to))\s+(.+?)(?:\s+mandato\b.*)?$/i.exec(raw)?.[1];
  if (person) return person === person.toUpperCase() ? person.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, c => c.toUpperCase()) : person;
  // "Beinasco Beinasco" and "PAYPAL *shop Luxembourg" read better without the repeated or useless part.
  return raw.replace(/\b(\p{L}+) \1\b/giu, '$1').replace(/^www\./i, '').replace(/^paypal \*(.+?)( luxembourg)?$/i, 'PayPal $1').trim();
}
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
const seenBefore = () => { try { const s = JSON.parse(setting.get('bankSeen', '[]')); return Array.isArray(s) ? s : []; } catch { return []; } };
const daysApart = (a, b) => Math.abs(dayDate(a) - dayDate(b)) / 864e5;
// ---------- Revolut statement (PDF) ----------
const latin = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return s; };
/** The pieces of text on each page, as [{x, y, size, text}]. Covers what Revolut's PDFs use, not every PDF. */
async function pdfPages(buf) {
  const bytes = new Uint8Array(buf), src = latin(bytes), objs = new Map(), find = /(\d+) \d+ obj\b/g;
  for (let m; (m = find.exec(src));) {
    const start = find.lastIndex, end = src.indexOf('endobj', start);
    if (end < 0) break;
    const body = src.slice(start, end), at = body.search(/stream\r?\n/);
    if (at < 0) { objs.set(+m[1], { dict: body }); find.lastIndex = end; continue; }
    const from = start + at + (body[at + 6] === '\r' ? 8 : 7), stop = src.indexOf('endstream', from);
    if (stop < 0) break;
    objs.set(+m[1], { dict: body.slice(0, at), from, stop }); find.lastIndex = stop;
  }
  const ref = (dict, name) => objs.get(+new RegExp(`/${name}\\s+(\\d+) \\d+ R`).exec(dict)?.[1]);
  const inflate = async o => {
    const n = ref(o.dict, 'Length')?.dict ?? /\/Length\s+(\d+)/.exec(o.dict)?.[1], raw = bytes.slice(o.from, n ? o.from + Number(n) : o.stop);
    return latin(/FlateDecode/.test(o.dict) ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()) : raw);
  };
  for (const o of [...objs.values()].filter(o => o.from && /\/Type\s*\/ObjStm/.test(o.dict))) {
    const t = await inflate(o), first = +/\/First\s+(\d+)/.exec(o.dict)[1], nums = t.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < nums.length; i += 2) objs.set(nums[i], { dict: t.slice(first + nums[i + 1], nums[i + 3] === undefined ? undefined : first + nums[i + 3]) });
  }
  const letters = new Map(), utf16 = h => String.fromCharCode(...h.match(/.{4}/g).map(x => parseInt(x, 16)));
  const alphabet = async o => {
    if (!o) return null;
    if (letters.has(o)) return letters.get(o);
    const map = new Map(), t = await inflate(o);
    for (const [, part] of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const [, a, b] of part.matchAll(/<(\w+)>\s*<(\w+)>/g)) map.set(parseInt(a, 16), utf16(b));
    for (const [, part] of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const [, a, b, c, list] of part.matchAll(/<(\w+)>\s*<(\w+)>\s*(?:<(\w+)>|\[([^\]]*)\])/g)) {
      const from = parseInt(a, 16), many = list?.match(/\w+/g);
      for (let k = from; k <= parseInt(b, 16); k++) map.set(k, many ? utf16(many[k - from]) : String.fromCharCode(...[...utf16(c)].map((x, i, all) => x.charCodeAt(0) + (i === all.length - 1 ? k - from : 0))));
    }
    letters.set(o, map); return map;
  };
  const order = [], met = new Set(), walk = o => { if (!o) throw new Error('Pages missing'); if (met.has(o)) return; met.add(o); const kids = /\/Kids\s*\[([^\]]*)\]/.exec(o.dict); kids ? [...kids[1].matchAll(/(\d+) \d+ R/g)].forEach(k => walk(objs.get(+k[1]))) : order.push(o); };
  walk(ref([...objs.values()].find(o => /\/Type\s*\/Catalog/.test(o.dict)).dict, 'Pages'));
  const pages = [], escapes = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
  for (const page of order) {
    const res = ref(page.dict, 'Resources')?.dict || page.dict, names = ref(res, 'Font')?.dict || /\/Font\s*<<([^>]*)>>/.exec(res)?.[1] || '', fonts = {}, out = [];
    for (const [, name, n] of names.matchAll(/\/([^\s/]+)\s+(\d+) \d+ R/g)) fonts[name] = await alphabet(ref(objs.get(+n)?.dict || '', 'ToUnicode'));
    const list = /\/Contents\s*\[([^\]]*)\]/.exec(page.dict)?.[1], parts = list ? [...list.matchAll(/(\d+) \d+ R/g)].map(k => objs.get(+k[1])) : [ref(page.dict, 'Contents')];
    let code = ''; for (const p of parts) code += await inflate(p) + '\n';
    let font, size = 0, x = 0, y = 0, args = [], text = '';
    for (const [t] of code.matchAll(/\((?:\\[\s\S]|[^\\()])*\)|<[\da-fA-F\s]*>|\/[^\s/[\]()<>]+|[-+.\d]+|[A-Za-z'"*]+/g)) {
      if (t[0] === '(' || t[0] === '<') {
        const s = t[0] === '<' ? t.replace(/[^\da-f]/gi, '').replace(/../g, h => String.fromCharCode(parseInt(h, 16))) : t.slice(1, -1).replace(/\\(?:([0-7]{1,3})|(\r\n|[\s\S]))/g, (_, oct, c) => oct ? String.fromCharCode(parseInt(oct, 8)) : /[\r\n]/.test(c) ? '' : escapes[c] || c);
        if (font) for (let i = 0; i + 1 < s.length; i += 2) text += font.get(s.charCodeAt(i) << 8 | s.charCodeAt(i + 1)) || ''; else text += s;
      } else if (/^[-+.\d]/.test(t) || t[0] === '/') args.push(t);
      else {
        const n = args.map(Number);
        if (t === 'Tf') { font = fonts[args.at(-2)?.slice(1)]; size = n.at(-1); }
        else if (t === 'BT') x = y = 0;
        else if (t === 'Tm') [x, y] = n.slice(-2);
        else if (t === 'Td' || t === 'TD') { x += n.at(-2); y += n.at(-1); }
        else if ((t === 'Tj' || t === 'TJ') && text.trim()) out.push({ x, y, size, text: text.replace(/\s+/g, ' ').trim() });
        args = []; if (t[0] === 'T') text = '';
      }
    }
    pages.push(out);
  }
  return pages;
}
const MONTHS = { gen: 1, jan: 1, feb: 2, mar: 3, apr: 4, mag: 5, may: 5, giu: 6, jun: 6, lug: 7, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, ott: 10, oct: 10, nov: 11, dic: 12, dec: 12 };
function wordDay(s) { // "2 ott 2026" or "Oct 2, 2026"
  const m = /^(?:(\d{1,2}) ([a-z]{3})[a-z]*\.?|([a-z]{3})[a-z]*\.? (\d{1,2}),?) (\d{4})$/i.exec(s), day = m && `${m[5]}-${p2(MONTHS[(m[2] || m[3]).toLowerCase()] || 0)}-${p2(m[1] || m[4])}`;
  return day && isDay(day) ? day : null;
}
const centsOf = s => (/^[-−–]/.test(s) ? -1 : 1) * Number(s.replace(/\D/g, ''));
const OWN = /^(?:(?:apple pay |google pay )?top-?up\b|ricarica (?:da|di|con|tramite)\b|cambiat[oi] in\b|cambio in\b|conversione in\b|exchanged to\b)/;
/** Movements of the statement in the app's currency. The running balance is used to check every amount. */
async function revolutRows(buf) {
  const rows = [], savings = [], list = [];
  let isRevolut = false, coin = '', holder = '', part = null, cols = null, last = null, pending = 0, other = 0, odd = 0;
  for (const page of await pdfPages(buf)) {
    if (page.some(f => /revolut/i.test(f.text))) isRevolut = true;
    const lines = [];
    for (const f of [...page].sort((a, b) => b.y - a.y || a.x - b.x)) { const l = lines.at(-1); l && Math.abs(l.y - f.y) < 1.5 ? l.items.push(f) : lines.push({ y: f.y, items: [f] }); }
    const title = [...page].sort((a, b) => b.size - a.size)[0], code = /\b[A-Z]{3}\b/.exec(title?.text || '')?.[0];
    if (code && code !== coin) { coin = code; part = null; }
    cols = last = null;
    for (const { items } of lines) {
      items.sort((a, b) => a.x - b.x);
      const [a] = items, at = re => items.find(f => re.test(f.text));
      if (a.size > 9 && a !== title && /\b20\d\d\b/.test(a.text)) { part = { savings: /deposit|savings|risparm/i.test(a.text), off: /sospes|attes|pending|annull|revert|storn/i.test(a.text), balance: null }; cols = last = null; continue; }
      if (/^(data|date)$/i.test(a.text) && at(/uscita|money out/i) && at(/entrata|money in/i)) { cols = { date: a.x, what: items[1].x, out: at(/uscita|money out/i).x, in: at(/entrata|money in/i).x, size: a.size }; last = null; continue; }
      if (!holder && !part && a.size > 9 && a !== title && /^[\p{Lu}' .-]{5,}$/u.test(a.text)) holder = plain(a.text);
      if (!cols || !part) continue;
      const date = Math.abs(a.x - cols.date) < 3 && wordDay(a.text);
      if (date) {
        const nums = items.filter(f => f.x > cols.out - 40 && /\d[.,]\d\d(\D|$)/.test(f.text));
        last = null;
        if (part.off) { pending++; continue; }
        if (coin !== currency()) { other++; continue; }
        if (nums.length < 2) { odd++; continue; }
        const size = Math.abs(centsOf(nums[0].text)), now = centsOf(nums.at(-1).text), step = part.balance === null ? null : now - part.balance;
        const sign = step !== null && Math.abs(step) === size ? Math.sign(step) : Math.abs(nums[0].x - cols.out) < Math.abs(nums[0].x - cols.in) ? -1 : 1;
        last = { date, amount: sign * size, what: items.filter(f => f.x >= cols.what - 3 && f.x < cols.out - 40).map(f => f.text).join(' '), step, more: [] };
        part.balance = now; (part.savings ? savings : rows).push(last);
      } else if (last && Math.abs(a.x - cols.what) < 3) a.size > cols.size * .8 ? last.what += ' ' + a.text : last.more.push(a.text);
    }
  }
  if (!isRevolut || !coin) return null;
  const line = (r, re) => r.more.map(t => re.exec(t)?.[1]).find(Boolean) || '';
  for (const r of [...rows, ...savings]) {
    // A fee is not part of the amount shown, only of the balance.
    if (r.step !== null && r.step !== r.amount) { if (r.more.some(t => /^(commission|fee)/i.test(t)) && r.step < 0) r.amount = r.step; else odd++; }
    r.id = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/i.exec(r.more.join(' '))?.[0].toLowerCase();
  }
  const months = new Map(), moved = [];
  for (const r of savings) {
    if (!/interes/i.test(r.what)) { moved.push(r); continue; }
    const ym = r.date.slice(0, 7), m = months.get(ym) || { id: `bank-interest-${ym}`, raw: L.interest, note: L.interest, details: '', group: '', amount: 0, sum: true };
    m.amount += r.amount; m.date = r.date; months.set(ym, m);
  }
  for (const r of rows) {
    const who = line(r, /^(?:a|to|da|from): (.*)/i), name = shopName(r.what), pair = moved.findIndex(m => m.amount === -r.amount && m.date === r.date);
    if (pair >= 0) moved.splice(pair, 1);
    list.push({ id: r.id && `bank-${r.id}`, date: r.date, amount: r.amount, raw: r.what, details: r.more.join(' '), group: line(r, /^(?:riferimento|reference): (.*)/i), who, note: name, own: pair >= 0 || OWN.test(plain(r.what)) || (!!holder && (plain(name) === holder || plain(who.split(',')[0]) === holder)) });
  }
  // Moved to or from savings with nothing matching in the main account: shown, but left out.
  for (const r of moved) list.push({ id: r.id && `bank-${r.id}`, date: r.date, amount: r.amount, raw: r.what, details: r.more.join(' '), group: '', note: r.what, own: true });
  list.push(...[...months.values()].filter(m => m.amount > 0));
  return { list, pending, other, odd, unreadable: 0 };
}

async function isybankRows(buf) {
  const need = ['data', 'operazione', 'importo'], list = [];
  let rows, col, pending = 0, unreadable = 0;
  for (const s of await sheets(buf)) {
    const at = s.findIndex(r => need.every(n => Object.values(r).some(v => plain(v) === n)));
    if (at < 0) continue;
    col = Object.fromEntries(Object.entries(s[at]).map(([k, v]) => [plain(v), k])); rows = s.slice(at + 1); break;
  }
  if (!rows) return null;
  for (const r of rows) {
    const get = name => r[col[name]], raw = String(get('operazione') ?? '').replace(/\s+/g, ' ').trim();
    if (!raw && get('data') == null && get('importo') == null) continue;
    const date = bankDay(get('data')), amount = bankCents(get('importo')), details = plain(get('dettagli'));
    if (!raw || !date || !amount || Math.abs(amount) > MAX) { unreadable++; continue; }
    // Not booked yet: the bank can still change it, so it waits for the next file.
    if (plain(get('contabilizzazione')) === 'no') { pending++; continue; }
    const sides = /mitt\. (.+?) benef\. (.+?)(?: bic\b|$)/.exec(details);
    list.push({ date, amount, raw, details, group: plain(get('categoria')), note: shopName(raw), own: /^revolut\b/.test(plain(raw)) || (!!sides && sides[1] === sides[2]) });
  }
  return { list, pending, unreadable, other: 0, odd: 0 };
}
/**
 * Reads the file and compares it with what is already saved. Returns {rows, known, pending, unreadable, other, odd}.
 * Each row has `on` (add it or not) and, when it looks like one that is already there, `twin`.
 */
export async function readBank(buf) {
  let file = null;
  try { file = await (latin(new Uint8Array(buf, 0, Math.min(5, buf.byteLength))) === '%PDF-' ? revolutRows : isybankRows)(buf); } catch { /* Damaged, or another kind of file */ }
  if (!file) throw new Error(L.notBank);
  const { list, ...counts } = file, out = [], times = new Map(), seen = new Set(seenBefore()), learnt = new Map();
  let known = 0;
  // A shop goes where its last entry went, so a category corrected once stays corrected.
  for (const x of [...entries.values()].sort((a, b) => a.updatedAt - b.updatedAt)) if (x.note) learnt.set(kindOf(x) + plain(x.note), x.cat);
  for (const r of list) {
    const { date, amount, own } = r, cents = Math.abs(amount), raw = plain(r.raw);
    if (!cents || cents > MAX) { counts.unreadable++; continue; }
    let id = r.id;
    if (id) { const nth = times.get(id) || 0; times.set(id, nth + 1); if (nth) id += `-${nth}`; }
    else {
      // The same movement always gets the same id, whichever file it comes from.
      const key = [date, amount, raw, plain(r.details)].join('|'), nth = times.get(key) || 0;
      times.set(key, nth + 1); id = `bank-${await hash(key)}-${nth}`;
    }
    const old = entries.get(id);
    // A month's interest grows until the month is over; everything else never changes.
    if (old && !(r.sum && cents > old.cents)) { known++; continue; }
    const kind = amount > 0 ? 'income' : 'expense', note = r.note.slice(0, 80), group = plain(r.group), hay = `${raw} | ${plain(r.who)}`;
    const guess = old?.cat || learnt.get(kind + plain(note)) || (kind === 'expense' && SHOPS.find(s => s[0].test(raw))?.[2]) || GROUPS[kind].find(g => g[0].test(group))?.[1] || (kind === 'expense' && HINTS.find(h => h[0].test(raw) || h[0].test(hay))?.[1]);
    const skipped = seen.has(id) && !old;
    out.push({ id, kind, cents, date, note, raw, cat: catOf({ cat: guess, type: kind }).id, on: !skipped && !own, skipped, own, old });
  }
  // Typed by hand or added by a subscription: pair each with the closest movement, one to one, and leave that one out.
  const plans = subs(), pairs = [];
  for (const x of entries.values()) {
    if (x.id.startsWith('bank-')) continue;
    const sub = plans.some(s => x.id.startsWith(s.id + '-')), name = plain(x.note);
    for (const r of out) {
      if (r.kind !== kindOf(x)) continue;
      const far = daysApart(x.date, r.date), named = sub && name.length > 2 && (r.raw.includes(name) || plain(r.note) === name);
      if ((x.cents === r.cents && far <= (sub ? 7 : 3)) || (named && far <= 10)) pairs.push([far + (x.cents === r.cents ? 0 : 20) - (named ? 5 : 0), x, r]);
    }
  }
  const used = new Set();
  for (const [, x, r] of pairs.sort((a, b) => a[0] - b[0])) if (!used.has(x) && !r.twin) { used.add(x); r.twin = x; r.on = false; }
  return { rows: out.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0), known, ...counts };
}
/** Adds the chosen rows. The others are remembered, so the next file leaves them out too. Returns an undo. */
export async function addBank(rows) {
  const t = Date.now(), put = rows.filter(r => r.on).map((r, i) => ({ id: r.id, cents: r.cents, cat: r.cat, note: r.note, date: r.date, createdAt: r.old?.createdAt || t - i, updatedAt: t, ...(r.kind === 'income' && { type: 'income' }), ...(r.old?.proj && { proj: r.old.proj }) })), before = seenBefore();
  await commit({ put });
  setting.set('bankSeen', JSON.stringify([...new Set([...before, ...rows.map(r => r.id)])].slice(-3000)));
  return async () => { const olds = rows.filter(r => r.on && r.old).map(r => r.old); await commit({ del: put.map(x => x.id).filter(id => !olds.some(o => o.id === id)), put: olds }); setting.set('bankSeen', JSON.stringify(before)); };
}

// ---------- Backup ----------
export const between = (from, to) => [...entries.values()].filter(x => x.date >= from && x.date <= to).sort(newestFirst);
/** Everything, or only the given entries. Restoring adds to what is there, so a partial backup never removes anything. */
export const backup = (list = [...entries.values()]) => JSON.stringify({ app: 'gp7-expenses', version: 2, exportedAt: new Date().toISOString(), currency: currency(), start: start(), subs: subs(), projects: projects(), categories: [...cats.values()], entries: list }, null, 1);

const str = (s, max) => typeof s === 'string' ? s.trim().slice(0, max) : '';
const time = n => Number.isFinite(n) && n >= 0 ? n : 0;
const okId = s => typeof s === 'string' && /^[\w-]{1,64}$/.test(s);
/** Merges a backup in. The newer version of each entry wins, so restoring twice adds nothing twice. */
export async function restore(text) {
  const bad = new Error(L.notBackup);
  let root; try { root = JSON.parse(text); } catch { throw bad; }
  const list = root?.entries || root?.expenses; // version 1 had only expenses
  if (root?.app !== 'gp7-expenses' || !Array.isArray(list) || !Array.isArray(root.categories)) throw bad;
  if (root.version !== 1 && root.version !== 2) throw new Error(L.newerBackup);
  const cat = new Map(), put = new Map();
  let skipped = 0, added = 0, updated = 0;
  for (const c of root.categories) {
    const name = str(c?.name, 30);
    if (!okId(c?.id) || !name) continue;
    const old = cats.get(c.id), next = { id: c.id, name, icon: str(c.icon, 30), order: time(c.order), updatedAt: time(c.updatedAt), ...(c.type === 'income' && { type: 'income' }) };
    if (c.deleted === true && !isFallback(c.id)) next.deleted = true;
    if (!old || next.updatedAt > old.updatedAt) cat.set(c.id, next);
  }
  for (const x of list) {
    if (!okId(x?.id) || !Number.isInteger(x.cents) || x.cents <= 0 || x.cents > MAX || !isDay(x.date)) { skipped++; continue; }
    const old = entries.get(x.id), next = { id: x.id, cents: x.cents, cat: str(x.cat, 64), note: str(x.note, 80), date: x.date, createdAt: time(x.createdAt), updatedAt: time(x.updatedAt), ...(x.type === 'income' && { type: 'income' }) };
    const back = kindOf(next) === 'expense' && okBack(x.back, x.cents);
    if (back) next.back = back;
    if (okId(x.proj)) next.proj = x.proj;
    if (old && old.updatedAt >= next.updatedAt) continue;
    old ? updated++ : added++;
    put.set(x.id, next);
  }
  // Every entry must end up in a category that exists.
  for (const x of [...entries.values()].filter(x => !put.has(x.id)).concat([...put.values()])) {
    const c = cat.get(x.cat) || cats.get(x.cat);
    if (!c || kindOf(c) !== kindOf(x)) put.set(x.id, { ...x, cat: fallback(kindOf(x)) });
    else if (c.deleted) { const { deleted, ...live } = c; cat.set(c.id, { ...live, updatedAt: Date.now() }); }
  }
  const first = !entries.size;
  await commit({ cat: [...cat.values()], put: [...put.values()] });
  if (first && CURRENCIES.includes(root.currency)) setting.set('currency', root.currency);
  if (okStart(root.start) && !(start()?.updatedAt >= time(root.start.updatedAt))) setting.set('start', JSON.stringify({ cents: root.start.cents, month: root.start.month, updatedAt: time(root.start.updatedAt) }));
  const mine = new Map(subs().map(s => [s.id, s]));
  for (const x of Array.isArray(root.subs) ? root.subs : []) {
    const s = { id: x?.id, name: str(x?.name, 80), cents: x?.cents, cat: str(x?.cat, 64), day: x?.day, from: x?.from, made: x?.made || '', updatedAt: time(x?.updatedAt), ...(x?.every !== undefined && { every: x.every }) }, old = mine.get(s.id);
    if (!okSub(s)) { skipped++; continue; }
    const made = old && old.made > s.made ? old.made : s.made;
    mine.set(s.id, { ...(old && old.updatedAt >= s.updatedAt ? old : s), made });
  }
  setSubs([...mine.values()]);
  const plans = new Map(projects().map(p => [p.id, p]));
  for (const x of Array.isArray(root.projects) ? root.projects : []) {
    const p = { id: x?.id, name: str(x?.name, 40), icon: str(x?.icon, 30), ...(x?.plan !== undefined && { plan: x.plan }), ...(x?.from !== undefined && { from: x.from, to: x.to }), createdAt: time(x?.createdAt), ...(x?.picked && { picked: time(x.picked) }), updatedAt: time(x?.updatedAt) };
    if (!okProject(p)) skipped++;
    else if (!(plans.get(p.id)?.updatedAt >= p.updatedAt)) plans.set(p.id, p);
  }
  setProjects([...plans.values()]);
  await addDue();
  return { added, updated, skipped };
}
