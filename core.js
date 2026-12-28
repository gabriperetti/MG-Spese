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
export const money = cents => {
  const mark = decimalMark(), group = mark === ',' ? '.' : ',';
  return new Intl.NumberFormat(L.locale, { style: 'currency', currency: currency(), useGrouping: 'always' }).formatToParts(cents / 100)
    .map(p => p.type === 'decimal' ? mark : p.type === 'group' && /[.,]/.test(p.value) ? group : p.value).join('');
};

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
    const hay = norm(`${x.note} ${catOf(x).name} ${plainAmount(x.cents, '.')} ${plainAmount(x.cents, ',')}`);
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
export async function saveEntry(kind, { id, cents, cat, note, date }) {
  const old = entries.get(id), t = Date.now();
  const x = { id: id || crypto.randomUUID(), cents, cat, note, date, createdAt: old?.createdAt || t, updatedAt: t, ...(kind === 'income' && { type: 'income' }) };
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

// ---------- Backup ----------
export const between = (from, to) => [...entries.values()].filter(x => x.date >= from && x.date <= to).sort(newestFirst);
/** Everything, or only the given entries. Restoring adds to what is there, so a partial backup never removes anything. */
export const backup = (list = [...entries.values()]) => JSON.stringify({ app: 'gp7-expenses', version: 2, exportedAt: new Date().toISOString(), currency: currency(), start: start(), subs: subs(), categories: [...cats.values()], entries: list }, null, 1);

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
  await addDue();
  return { added, updated, skipped };
}
