import * as C from './core.js';
import { L } from './lang.js';
import { ICONS, PICKER, PROJECT_ICONS } from './icons.js';
const { setting, money } = C;
const $ = id => document.getElementById(id);
/** Builds an element. Text is always added as text, never as HTML. */
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v; else if (k === 'on') n.addEventListener('click', v);
    else if (k === 'value') n.value = v; else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(x => x != null && x !== false));
  return n;
};
const icon = name => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p);
  return s;
};
// Categories saved before these icons existed hold an emoji or nothing: they take the default for that category, or a tag.
const iconName = c => PICKER.includes(c?.icon) ? c.icon : C.DEFAULTS.find(d => d.id === c?.id)?.icon || 'tag';
const TABS = [['overview', 'squares-four'], ['expense', 'arrow-line-up'], ['income', 'arrow-line-down']];
const sheet = $('sheet');
let month = C.today().slice(0, 7), query = null, only = null, form = null, lastDay = C.today(), tab = 'overview';

// ---------- Shared pieces ----------
const cap = s => s[0].toUpperCase() + s.slice(1);
const monthName = ym => C.dayDate(ym + '-01').toLocaleDateString(L.locale, { month: 'long', year: 'numeric' });
const percent = (v, digits = 0, sign = 'auto') => new Intl.NumberFormat(L.locale, { style: 'percent', maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: sign }).format(v);
const badge = c => el('span', { class: 'badge', 'aria-hidden': 'true' }, icon(iconName(c)));
const roundBtn = (label, on, child) => el('button', { class: 'round', type: 'button', 'aria-label': label, on }, child);
function monthPicker() {
  const now = C.today().slice(0, 7), name = cap(monthName(month)), go = by => () => { month = C.shiftMonth(month, by); render(); monthMotion(by); };
  return el('div', { class: 'month' }, roundBtn(L.prevMonth, go(-1), icon('caret-left')),
    el('button', { class: 'name', type: 'button', disabled: month === now, 'aria-label': month === now ? name : `${name}. ${L.goNow}`, on: () => { const by = month < now ? 1 : -1; month = now; render(); monthMotion(by); } }, name),
    roundBtn(L.nextMonth, go(1), icon('caret-right')));
}
const DAY = 864e5;
function notice() {
  if (!C.entries.size) return;
  const last = +setting.get('backupAt', 0), first = Math.min(...[...C.entries.values()].map(x => x.createdAt || Date.now()));
  if (Date.now() < +setting.get('nagAfter', 0) || Date.now() - (last || first) < (last ? 30 : 7) * DAY) return;
  return el('div', { class: 'card note' }, el('b', {}, L.backupTitle), last > 0 && el('p', {}, L.lastBackup(shortDate(last))),
    el('div', { class: 'row' }, el('button', { class: 'link', type: 'button', on: () => doBackup() }, L.backupNow), el('button', { class: 'link quiet', type: 'button', on: () => { setting.set('nagAfter', Date.now() + 7 * DAY); render(); } }, L.later)));
}
const shortDate = t => new Date(t).toLocaleDateString(L.locale);

// ---------- Overview ----------
// Soft colours, one per category, shared by the pie and the expense and income histories. The first nine were picked to stay
// clearly apart from each other, also for colour-blind eyes. The catch-all category is grey.
const SOFT = ['#4f91ce', '#ec887c', '#37b7ac', '#fce5a2', '#c1628c', '#a1d08e', '#7e60b1', '#e3b9d3', '#a7ecf7', '#8fa3e8', '#f5b8a8'], GREY = '#7c7c82';
const colorOf = c => {
  const i = C.liveCats(C.kindOf(c)).findIndex(o => o.id === c.id);
  return i < 0 || C.isFallback(c.id) ? GREY : SOFT[i] || `hsl(${i * 137 % 360} 45% 72%)`;
};
function pie(rows, colors, total) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), at = f => [Math.sin(f * 2 * Math.PI) * 50, -Math.cos(f * 2 * Math.PI) * 50].map(v => v.toFixed(3)).join(' ');
  svg.setAttribute('viewBox', '-51 -51 102 102'); svg.setAttribute('class', 'pie'); svg.setAttribute('aria-hidden', 'true');
  svg.dataset.sig = month + rows.map(([c, cents]) => c.id + cents);
  let from = 0;
  for (const [c, cents] of rows) {
    const p = document.createElementNS(ns, 'path'), to = from + cents / total;
    p.setAttribute('d', rows.length === 1 ? 'M0 -50A50 50 0 1 1 0 50A50 50 0 1 1 0 -50Z' : `M0 0L${at(from)}A50 50 0 ${to - from > .5 ? 1 : 0} 1 ${at(to)}Z`);
    p.setAttribute('fill', colors.get(c)); svg.append(p); from = to;
  }
  return svg;
}
function overviewPage() {
  const o = C.overview(month), now = month === C.today().slice(0, 7), used = o.income ? o.spent / o.income : 0, over = o.income > 0 && o.spent > o.income;
  const fill = el('i', { class: over ? 'over' : null }); fill.style.width = Math.min(100, used * 100) + '%'; fill.dataset.grow = 'in-out';
  const flow = el('section', { class: 'card' },
    el('div', { class: 'flow' }, el('span', {}, L.income), el('b', { class: 'num' }, money(o.income))),
    el('div', { class: 'flow' }, el('span', {}, L.spent), el('b', { class: 'num' }, money(o.spent))),
    el('div', { class: 'meter', role: 'progressbar', 'aria-label': L.barLabel, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.min(100, Math.round(used * 100)) }, fill),
    o.income > 0 && el('div', { class: 'flow small' }, el('span', { class: 'dim' }, L.spentShare(percent(used))), el('span', { class: over ? 'red' : 'dim' }, over ? L.over(money(-o.saved)) : L.left(money(o.saved)))));
  const stat = (label, value, cls) => el('div', {}, el('small', {}, label), el('span', { class: `num ${cls}` }, value));
  const savings = el('section', { class: 'card savings' },
    el('div', { class: 'pair' }, stat(now ? L.savedNow : L.savedThen, money(o.saved), 'big'),
      C.start() && stat(L.growth, o.growth === null ? '–' : percent(o.growth, 2, 'exceptZero'), `mid ${['down', '', 'up'][Math.sign(Math.round(o.growth * 1e4)) + 1]}`)),
    !C.start() && el('button', { class: 'cta', type: 'button', on: () => wealthSheet() }, L.setWealth),
    o.before !== null && el('div', { class: 'pair wealth' }, stat(L.wealthBefore, money(o.before), ''), stat(L.wealthAfter, money(o.after), 'blue')));
  const by = new Map();
  for (const x of C.inMonth(month, 'expense')) { const c = C.catOf(x); by.set(c, (by.get(c) || 0) + x.cents); }
  const rows = [...by].sort((a, b) => b[1] - a[1]), colors = new Map(rows.map(([c]) => [c, colorOf(c)]));
  const cats = el('section', { class: 'card' }, el('h2', { class: 'title' }, L.byCategory),
    rows.length ? el('div', { class: rows.length > 5 ? 'split long' : 'split' }, pie(rows, colors, o.spent), el('ul', { class: 'cats' }, rows.map(([c, cents]) => {
      const dot = el('i'); dot.style.background = colors.get(c);
      return el('li', {}, dot, el('div', {}, el('span', {}, c.name), el('small', { class: 'num' }, `${money(cents)} · ${cents / o.spent < .005 ? '<' + percent(.01) : percent(cents / o.spent)}`)));
    }))) : el('p', { class: 'dim' }, L.nothingSpent(monthName(month))));
  return [monthPicker(), flow, savings, cats];
}

// ---------- Trends ----------
// Differences under 5 count as usual.
const SAME = 500, whole = cents => money(cents, { maximumFractionDigits: 0, minimumFractionDigits: 0 });
const isSame = v => Math.abs(v.diff) < SAME, tone = v => isSame(v) ? 'dim' : v.diff > 0 ? 'down' : 'up';
const signed = v => money(v.diff, { maximumFractionDigits: 0, minimumFractionDigits: 0, signDisplay: 'exceptZero' }).replace('-', '−');
const draw = (tag, attrs, ...kids) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids); return n;
};
/** A line that goes on as a dashed arrow: what happened, then what is coming. */
const futureIcon = () => draw('svg', { viewBox: '0 0 28 28', class: 'future', 'aria-hidden': 'true' }, draw('path', { d: 'M3 21l6-6 4 3.5' }), draw('path', { d: 'M13 18.5L24 7.5', 'stroke-dasharray': '2.5 4' }), draw('path', { d: 'M18 6.5h7v7' }));
const key = (...items) => el('div', { class: 'keys' }, items.map(([cls, text]) => el('span', {}, el('i', { class: cls }), text)));
/** The page behind the round button in the overview. It follows the month chosen there; a month still to come shows the current one. */
function trendsSheet() {
  const now = C.today().slice(0, 7), ym = month > now ? now : month, cards = [paceCard(ym), usualCard(ym), savingsCard(ym), yearCard(+ym.slice(0, 4))].filter(Boolean);
  show(ym === now ? L.trends : `${L.trends} · ${cap(C.dayDate(ym + '-01').toLocaleDateString(L.locale, { month: 'long' }))}`, el('span'), btn(L.done, close), ...(cards.length ? cards : [el('p', { class: 'empty' }, L.noTrends)]));
  growBars();
}
function paceCard(ym) {
  const p = C.pace(ym);
  if (!p.spent && !p.usual) return;
  const top = Math.max(p.usual ? p.total : 0, p.usual?.at(-1) || 0, p.spent) || 1, x = d => +(4 + d / p.last * 262).toFixed(1), y = v => +(80 - v / top * 72).toFixed(1);
  const path = (cls, list) => draw('path', { class: cls, d: 'M' + list.map((v, d) => `${x(d)} ${y(v)}`).join('L') });
  const text = (at, h, anchor, s, cls = '') => draw('text', { x: at, y: h, 'text-anchor': anchor, class: cls }, s), tx = x(p.day), ty = y(p.spent), mid = p.open;
  // The amount goes above the line, or below it when the usual line runs above.
  const below = p.usual && p.usual[p.day] > p.spent && ty < 60, start = below ? tx < 225 : tx < 60;
  const chart = draw('svg', { viewBox: '0 0 276 98', class: 'pace', 'aria-hidden': 'true' }, draw('path', { class: 'floor', d: 'M0 80.5H276' }),
    ...(p.usual ? [path('typical', p.usual)] : []), path('own', p.own),
    ...(mid && p.usual ? [draw('path', { class: 'ahead', d: `M${tx} ${ty}L${x(p.last)} ${y(p.total)}` }), draw('circle', { class: 'end', cx: x(p.last), cy: y(p.total), r: 4.5 })] : []),
    draw('circle', { class: 'dot', cx: tx, cy: ty, r: 5 }),
    ...(mid ? [text(start ? Math.max(4, tx - 4) : tx - 7, below ? ty + 17 : ty - 10, start ? 'start' : 'end', whole(p.spent), 'on'), text(Math.min(258, Math.max(16, tx)), 96, 'middle', L.today, 'on')] : []),
    ...(!mid || tx > 45 ? [text(4, 96, 'start', '1')] : []), ...(!mid || tx < 225 ? [text(x(p.last), 96, 'middle', String(p.last))] : []));
  const by = C.dayDate(`${ym}-${p.last}`).toLocaleDateString(L.locale, { day: 'numeric', month: 'short' });
  return el('section', { class: 'card tight' }, el('h2', { class: 'title' }, L.pace),
    el('div', { class: 'flow vs' }, el('span', { class: 'big num' }, whole(p.usual ? p.total : p.spent)), p.usual && el('span', { class: `num ${tone(p)}` }, isSame(p) ? L.asUsual : signed(p))),
    el('p', { class: 'dim' }, p.usual ? L.paceLine(p.open && by, whole(p.avg)) : p.open ? L.soFar : L.wholeMonth), chart,
    key(['k-own', p.open ? L.thisMonth : cap(C.dayDate(ym + '-01').toLocaleDateString(L.locale, { month: 'long' }))], ...(mid && p.usual ? [['k-ahead', L.forecast]] : []), ...(p.usual ? [['k-typical', L.typical]] : [])));
}
function savingsCard(ym) {
  const s = C.savedOver(ym);
  if (!s) return;
  const of = s.months.map(m => m.filled ? m.saved : 0), up = Math.max(0, ...of), down = Math.max(0, ...of.map(v => -v)), px = v => Math.round(v / (up + down || 1) * 104), zero = 22 + px(down), main = s.average ?? s.total;
  const chart = el('div', { class: 'saved' }, s.months.map((m, i) => {
    const v = of[i], h = Math.max(m.filled ? 2 : 0, px(Math.abs(v))), bar = el('i', { class: `${v < 0 ? 'lost' : 'kept'}${m.open ? ' open' : ''}` }), n = el('span', { class: 'num' + (v < 0 ? ' down' : '') }, m.filled ? C.wholeNumber(v).replace('-', '−') : '–');
    bar.style.height = h + 'px'; bar.style.bottom = (v < 0 ? zero - h : zero) + 'px'; n.style.bottom = zero + 2 + (v < 0 ? 0 : h) + 'px';
    return el('div', { class: i === 5 ? 'now' : null }, n, m.filled && bar, el('span', {}, cap(C.dayDate(m.ym + '-01').toLocaleDateString(L.locale, { month: 'short' }))));
  }), el('i', { class: 'zero' }));
  chart.style.height = zero + px(up) + 20 + 'px'; chart.lastChild.style.bottom = zero + 'px';
  return el('section', { class: 'card' }, el('h2', { class: 'title' }, L.savedOver),
    el('div', { class: 'flow vs' }, el('span', { class: `big num ${main < 0 ? 'down' : 'up'}` }, signed({ diff: main })), el('span', { class: 'dim' }, s.average === null ? L.soFar : L.onAverage)),
    el('p', { class: 'dim' }, (s.total < 0 ? L.lostIn : L.savedIn)(whole(Math.abs(s.total)), s.count)), chart,
    s.months.some(m => m.open && m.filled) && key(['k-open', L.inProgress]));
}
function yearCard(y) {
  // Early in January the new year is still empty: keep the old one within reach.
  if (!C.yearOf(y)) y--;
  const v = C.yearOf(y);
  return v && el('button', { class: 'card yearcard', type: 'button', on: () => yearSheet(y) }, el('span', { class: 'flow' }, el('span', { class: 'title' }, L.yourYear(y)), icon('caret-right')),
    el('span', { class: 'flow vs' }, el('span', { class: `big num ${v.saved < 0 ? 'down' : 'up'}` }, signed({ diff: v.saved })), el('span', { class: 'dim' }, L.monthsOf(v.count))));
}
function yearSheet(y) {
  const v = C.yearOf(y), now = +C.today().slice(0, 4), arrow = (label, by, name, off) => { const b = roundBtn(label, () => yearSheet(y + by), icon(name)); b.disabled = off; return b; };
  const nav = el('div', { class: 'month' }, arrow(L.prevYear, -1, 'caret-left', y <= C.firstYear()), el('b', {}, y === now ? L.soFarYear(y) : String(y)), arrow(L.nextYear, 1, 'caret-right', y >= now));
  const page = body => show(L.yearTitle, btn(L.back, trendsSheet, 'link quiet'), btn(L.done, close), nav, ...body);
  if (!v) return page([el('p', { class: 'empty' }, L.noTrends)]);
  const stat = (name, value) => el('div', {}, el('small', {}, name), el('span', { class: 'num' }, whole(value))), name = m => cap(C.dayDate(m.ym + '-01').toLocaleDateString(L.locale, { month: 'long' }));
  const line = (what, small, value) => el('div', { class: 'fact' }, el('span', { class: 'what' }, what, small && el('small', {}, small)), el('b', { class: 'num' }, whole(value)));
  const up = Math.max(0, ...v.months.map(m => m.saved)), down = Math.max(0, ...v.months.map(m => -m.saved)), px = c => Math.round(c / (up + down || 1) * 84), zero = 22 + px(down), sign = m => m.saved < 0 ? 'down' : 'up';
  const chart = el('div', { class: `saved year${v.best ? ' marked' : ''}` }, v.months.map(m => {
    const star = m === v.best || m === v.worst, h = Math.max(2, px(Math.abs(m.saved))), bar = el('i', { class: `${m.saved < 0 ? 'lost' : 'kept'}${m.open ? ' open' : ''}${star ? ' star' : ''}` }), n = star && el('span', { class: `num ${sign(m)}` }, C.wholeNumber(m.saved).replace('-', '−'));
    bar.style.height = h + 'px'; bar.style.bottom = (m.saved < 0 ? zero - h : zero) + 'px'; if (n) n.style.bottom = zero + 2 + (m.saved < 0 ? 0 : h) + 'px';
    return el('div', { class: star ? 'now' : null }, n, m.filled && bar, el('span', {}, C.dayDate(m.ym + '-01').toLocaleDateString(L.locale, { month: 'narrow' })));
  }), el('i', { class: 'zero' }));
  chart.style.height = zero + px(up) + 20 + 'px'; chart.lastChild.style.bottom = zero + 'px';
  page([
    el('section', { class: 'card' }, el('div', { class: 'pair' }, el('div', {}, el('small', {}, L.savedYear), el('span', { class: `total num ${v.saved < 0 ? 'down' : 'up'}` }, whole(v.saved).replace('-', '−'))), el('small', {}, L.monthsOf(v.count))), el('div', { class: 'pair wealth' }, stat(L.earned, v.earned), stat(L.spentYear, v.spent))),
    el('section', { class: 'card' }, el('h2', { class: 'title' }, L.byMonth), chart,
      v.best && el('div', { class: 'flow small rest' }, el('span', { class: 'dim' }, `${L.best}: `, el('span', { class: sign(v.best) }, name(v.best))), el('span', { class: 'dim' }, `${L.worst}: `, el('span', { class: sign(v.worst) }, name(v.worst))))),
    v.cats.length > 0 && el('section', { class: 'card' }, el('h2', { class: 'title' }, L.topCats), el('div', { class: 'tops' }, v.cats.map(([c, cents]) => {
      const bar = el('i'); bar.style.width = cents / v.cats[0][1] * 100 + '%'; bar.style.background = colorOf(c);
      return el('div', {}, el('span', {}, c.name), el('b', { class: 'num' }, whole(cents)), bar);
    }))),
    v.shops.length > 0 && el('section', { class: 'card facts' }, el('h2', { class: 'title' }, L.mostVisited), v.shops.map(s => line(s.name, L.times(s.times), s.cents))),
    v.biggest && el('section', { class: 'card facts' }, line(L.biggest, `${v.biggest.note || C.catOf(v.biggest).name} · ${C.dayDate(v.biggest.date).toLocaleDateString(L.locale, { day: 'numeric', month: 'long' })}`, v.biggest.cents), line(L.perDay, null, v.perDay), v.subs > 0 && line(L.subs, null, v.subs)),
  ]);
}
function usualCard(ym) {
  const u = C.usual(ym);
  if (!u) return;
  const { total } = u, shown = u.cats.filter(v => !isSame(v)).slice(0, 4), rest = u.cats.slice(shown.length), most = Math.abs(shown[0]?.diff);
  const left = total.diff - C.sum(shown.map(v => ({ cents: v.diff })));
  return el('section', { class: 'card usual' }, el('h2', { class: 'title' }, L.usual),
    el('div', { class: 'flow vs' }, el('span', { class: `big num ${isSame(total) ? '' : tone(total)}` }, isSame(total) ? L.asUsual : signed(total)),
      !isSame(total) && total.avg > 0 && el('span', { class: `num ${tone(total)}` }, percent(total.diff / total.avg, 0, 'exceptZero').replace('-', '−'))),
    el('p', { class: 'dim' }, L.usualLine(whole(total.spent), whole(total.avg), u.day)),
    shown.length > 0 && el('div', { class: 'diffs' }, shown.map(v => {
      const bar = el('i', { class: v.diff > 0 ? 'more' : 'less' }); bar.style.width = Math.max(3, Math.abs(v.diff) / most * 50) + '%'; bar.dataset.grow = 'usual-' + v.c.id;
      return el('button', { type: 'button', on: () => usualSheet(u, v) }, el('span', { class: 'what' }, v.c.name), el('span', { class: 'track', 'aria-hidden': 'true' }, bar), el('b', { class: `num ${tone(v)}` }, signed(v)));
    })),
    rest.length > 0 && shown.length > 0 && el('div', { class: 'flow small rest' }, el('span', { class: 'dim' }, rest.every(isSame) ? L.othersSame(rest.length) : L.others(rest.length)), !rest.every(isSame) && el('b', { class: 'num dim' }, signed({ diff: left }))));
}
/** One category: the last six months, each up to the same day, and what was spent on it this month. */
function usualSheet(u, v) {
  const of = m => m.by.get(v.c) || 0, top = Math.max(v.avg, ...u.months.map(of)), name = (m, style) => C.dayDate(m + '-01').toLocaleDateString(L.locale, { month: style });
  const line = el('div', { class: 'avg' }); line.style.setProperty('--h', v.avg / top);
  const bars = u.months.map((m, i) => {
    const bar = el('i'); bar.style.setProperty('--h', of(m) / top);
    return el('div', { class: i === 5 ? 'now' : null }, el('span', { class: 'num' }, m.filled ? C.wholeNumber(of(m)) : '–'), bar, el('span', {}, cap(name(m.ym, 'short'))));
  });
  const list = u.months[5].list.filter(x => C.catOf(x) === v.c && C.net(x)).sort((a, b) => C.net(b) - C.net(a));
  show(v.c.name, btn(L.back, trendsSheet, 'link quiet'), btn(L.done, close),
    el('section', { class: 'card' }, el('div', { class: 'flow vs' }, el('span', { class: 'big num' }, whole(v.spent)), el('span', { class: `num ${tone(v)}` }, signed(v))),
      el('p', { class: 'dim' }, L.usually(whole(v.avg), u.day)),
      el('div', { class: 'months' }, bars, line),
      el('p', { class: 'dim key' }, el('i'), el('span', {}, L.averageOf(new Intl.ListFormat(L.locale).format(u.base.map(m => name(m, 'long'))))))),
    list.length > 0 && el('h3', {}, cap(monthName(u.months[5].ym))),
    list.length > 0 && el('div', { class: 'card list' }, list.map(x => el('button', { class: 'entry', type: 'button', on: () => entrySheet('expense', x) },
      el('span', { class: 'what' }, x.note || v.c.name, el('small', {}, dayName(x.date))), el('span', { class: 'num' }, money(C.net(x)))))));
}

// ---------- Projects ----------
const dayRange = (a, b) => {
  const year = a.slice(0, 4) === C.today().slice(0, 4) && b.slice(0, 4) === a.slice(0, 4) ? undefined : 'numeric';
  return new Intl.DateTimeFormat(L.locale, { day: 'numeric', month: 'short', year }).formatRange(C.dayDate(a), C.dayDate(b));
};
const projectIcon = p => PROJECT_ICONS.includes(p.icon) ? p.icon : p.from ? 'airplane-tilt' : 'hammer';
const minus = s => s.replace('-', '−');
/** The page behind the brush button. Trips come first, the next or latest at the top; the others follow by latest expense. */
function projectsSheet() {
  const all = C.projects().map(p => ({ p, s: C.projectSums(p) })), now = C.today(), last = v => v.s.list[0]?.date || C.ymd(new Date(v.p.createdAt));
  const group = (title, list) => list.length > 0 && el('section', {}, el('h3', {}, title), el('div', { class: 'card list' }, list.map(({ p, s }) => {
    const mark = el('span', { class: 'badge steel', 'aria-hidden': 'true' }, icon(projectIcon(p)));
    return el('button', { class: 'entry', type: 'button', on: () => projectSheet(p.id) }, mark, el('span', { class: 'what' }, p.name, el('small', {}, p.from ? [dayRange(p.from, p.to), tripState(p, now)].filter(Boolean).join(' · ') : L.kinds.expense.count(s.list.filter(x => C.kindOf(x) === 'expense').length))), el('span', { class: 'num' }, minus(whole(s.cost))));
  })));
  const by = f => (a, b) => f(a) < f(b) ? 1 : -1;
  show(L.projects, btn(L.newOne, () => projectForm()), btn(L.done, close),
    group(L.trips, all.filter(v => v.p.from).sort(by(v => v.p.from))), group(L.otherProjects, all.filter(v => !v.p.from).sort(by(last))),
    !all.length && el('p', { class: 'empty' }, L.noProjects));
}
const tripState = (p, now) => p.from > now ? L.inDays(C.dayCount(now, p.from)) : p.to >= now ? L.underway : null;
function projectSheet(id) {
  const p = C.projects().find(o => o.id === id);
  if (!p) return projectsSheet();
  const s = C.projectSums(p), now = C.today(), out = s.list.filter(x => C.kindOf(x) === 'expense'), first = out.at(-1)?.date, left = p.plan - s.cost, over = left < 0;
  const right = p.from ? tripState(p, now) || (s.perDay ? L.aDay(whole(s.perDay)) : null) : L.kinds.expense.count(out.length);
  const fill = el('i', { class: over ? 'over' : null }); fill.style.width = Math.min(100, Math.max(0, s.cost / p.plan * 100)) + '%';
  const stat = (name, value, cls) => el('div', {}, el('small', {}, name), el('span', { class: `num ${cls || ''}` }, whole(value)));
  const top = el('section', { class: 'card project' },
    el('div', { class: 'flow small' }, el('span', { class: 'dim' }, p.from ? dayRange(p.from, p.to) : first ? L.since(C.dayDate(first).toLocaleDateString(L.locale, { month: 'long', year: first.slice(0, 4) === now.slice(0, 4) ? undefined : 'numeric' })) : ''), right && el('span', { class: 'dim' }, right)),
    el('div', { class: 'total num' }, minus(whole(s.cost))),
    p.plan && el('div', { class: 'meter', role: 'progressbar', 'aria-label': L.planned, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(100, Math.max(0, s.cost / p.plan * 100))) }, fill),
    p.plan && el('div', { class: 'flow small' }, el('span', { class: 'dim' }, L.ofPlan(whole(p.plan))), el('span', { class: over ? 'down' : 'dim' }, (over ? L.overPlan : L.leftPlan)(whole(Math.abs(left))))),
    s.income > 0 && el('div', { class: 'pair wealth' }, stat(L.spentYear, s.spent), stat(L.income, s.income, 'up')),
    s.owed > 0 && el('div', { class: 'flow small rest' }, el('span', { class: 'dim' }, L.toGetBack), el('span', { class: 'num owed' }, money(s.owed))));
  // Biggest first for a project, by date for a trip; income goes last.
  const list = p.from ? s.list : [...s.list].sort((a, b) => (C.kindOf(a) === 'income') - (C.kindOf(b) === 'income') || s.value(b) - s.value(a));
  show(p.name, btn(L.back, projectsSheet, 'link quiet'), btn(L.edit, () => projectForm(p)), top,
    btn(L.choose, () => chooseSheet(p), 'btn accent choose-btn'), stepsCard(p, s.steps),
    p.from && s.cats.length > 1 && el('section', { class: 'card' }, el('h2', { class: 'title' }, L.whereWent), el('div', { class: 'tops' }, s.cats.map(([c, cents]) => {
      const bar = el('i'); bar.style.width = cents / s.cats[0][1] * 100 + '%'; bar.style.background = colorOf(c);
      return el('div', {}, el('span', {}, c.name), el('b', { class: 'num' }, whole(cents)), bar);
    }))),
    list.length > 0 && el('h3', {}, p.from ? L.spent : L.biggestFirst),
    list.length > 0 && el('div', { class: 'card list' }, list.map(x => el('button', { class: 'entry', type: 'button', on: () => entrySheet(C.kindOf(x), x, () => projectSheet(id)) },
      el('span', { class: 'what' }, x.note || C.catOf(x).name, el('small', {}, dayName(x.date))), worthOf(x, s.value)))));
}
const worthOf = (x, value) => el('span', { class: `num${C.kindOf(x) === 'income' ? ' green' : ''}` }, (C.kindOf(x) === 'income' ? '+' : '') + money(value(x)), value(x) < x.cents && el('small', {}, L.ofTotal(money(x.cents))));
function stepsCard(p, cols) {
  if (cols.length < 2) return;
  const top = Math.max(...cols.map(c => c.cents)) || 1, few = cols.length <= 9, unit = cols.find(c => c.day).by, days = cols.filter(c => c.day).length;
  const label = c => c.by === 'before' ? L.before : c.by === 'after' ? L.after : c.by === 'year' ? c.day.slice(0, 4) : cap(C.dayDate(c.day).toLocaleDateString(L.locale, c.by === 'month' ? { month: few ? 'short' : 'narrow' } : c.by === 7 ? { day: 'numeric', month: 'numeric' } : days <= 7 ? { weekday: 'short' } : { day: 'numeric' }));
  return el('section', { class: 'card' }, el('h2', { class: 'title' }, unit === 1 ? L.byDay : unit === 7 ? L.byWeek : unit === 'year' ? L.byYear : L.byMonth), el('div', { class: `steps${few ? '' : ' many'}` }, cols.map(c => {
    const bar = el('i', { class: c.day ? null : 'aside' }); bar.style.height = Math.max(2, Math.round(c.cents / top * 90)) + 'px';
    return el('div', {}, el('span', { class: 'num' }, few || c.cents === top ? C.wholeNumber(c.cents) : ''), bar, el('span', {}, label(c)));
  })));
}
function segments(label, options, chosen, pick) {
  const seg = el('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, text]) => el('button', { type: 'button', 'aria-pressed': String(v === chosen), on: e => { for (const o of seg.children) o.setAttribute('aria-pressed', String(o === e.currentTarget)); pick(v); } }, text)));
  return seg;
}
function projectForm(p) {
  let trip = p ? !!p.from : true, icn = p ? projectIcon(p) : null;
  const err = errorLine(), name = el('input', { id: 'projname', maxlength: 40, autocomplete: 'off', value: p?.name || '' }), plan = el('input', { id: 'projplan', inputmode: 'decimal', autocomplete: 'off', placeholder: L.noLimit, value: p?.plan ? C.plainAmount(p.plan) : '' });
  const from = el('input', { id: 'projfrom', type: 'date', value: p?.from || C.today() }), to = el('input', { id: 'projto', type: 'date', value: p?.to || C.today() }), dates = [el('label', {}, L.from, from), el('label', {}, L.to, to)];
  // Moving the first day past the last one moves both.
  from.addEventListener('change', () => { if (from.value > to.value) to.value = from.value; });
  const grid = el('div', { class: 'icons', role: 'group', 'aria-label': L.icon }, PROJECT_ICONS.map(k => el('button', { type: 'button', 'data-icon': k, 'aria-label': k.replaceAll('-', ' '), on: () => { icn = k; fill(); } }, icon(k))));
  const fill = () => { for (const d of dates) d.hidden = !trip; name.placeholder = trip ? L.tripName : L.projectName; for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.icon === (icn || (trip ? 'airplane-tilt' : 'hammer')))); };
  fill();
  const save = () => {
    const v = name.value.trim(), cents = plan.value.trim() ? C.parseAmount(plan.value) : undefined;
    if (!v) { err.textContent = L.noName; name.focus(); return; }
    if (trip && !(from.value && to.value)) { err.textContent = L.badDate; return; }
    if (trip && from.value > to.value) { err.textContent = L.badPeriod; return; }
    if (cents === null) { err.textContent = L.badAmount(C.plainAmount(70000)); plan.focus(); return; }
    attempt(err, async () => { projectSheet(C.saveProject({ id: p?.id, name: v, icon: icn || (trip ? 'airplane-tilt' : 'hammer'), plan: cents, ...(trip && { from: from.value, to: to.value }) }).id); navigator.storage?.persist?.(); });
  };
  show(p ? L.edit : L.newOne, btn(L.cancel, () => p ? projectSheet(p.id) : projectsSheet(), 'link quiet'), btn(p ? L.save : L.create, save),
    onSubmit(el('form', {}, segments(L.kindOfProject, [[true, L.trip], [false, L.project]], trip, v => { trip = v; fill(); }), err,
      el('div', { class: 'card fields' }, el('label', {}, L.name, name), ...dates, el('label', {}, L.planned, plan)), grid,
      p && btn(L.removeProject, () => attempt(err, async () => { const undo = C.removeProject(p.id); close(); toast(L.projectRemoved, undo); }), 'btn red')), save));
}
/** Ticks entries of the history into a project, like the bank import does with a file. */
function chooseSheet(p) {
  const PAGE = 100, chosen = C.ticked(p), was = new Set([...C.entries.values()].filter(x => x.proj === p.id).map(x => x.id)), value = C.worth(), inDates = x => x.date >= p.from && x.date <= p.to;
  const err = errorLine(), count = el('span', { role: 'status' }), total = el('b', { class: 'num' }), list = el('div');
  const every = [...C.entries.values()].filter(x => value(x) > 0 || chosen.has(x.id)).sort(C.newestFirst);
  let near = !!p.from && every.some(inDates), limit = PAGE;
  const input = el('input', { type: 'search', class: 'searchbox', 'aria-label': L.search, placeholder: L.search, autocomplete: 'off' });
  const refresh = () => { const on = every.filter(x => chosen.has(x.id)); count.textContent = L.selected(on.length); total.textContent = minus(money(on.reduce((s, x) => s + (C.kindOf(x) === 'income' ? -value(x) : value(x)), 0))); };
  const row = (x, dated) => {
    const c = C.catOf(x), other = C.projectOf(x), taken = other && other.id !== p.id, mark = badge(c), on = chosen.has(x.id);
    if (!C.isFallback(c.id)) mark.style.color = colorOf(c);
    return el('button', { type: 'button', class: `entry option${on ? '' : ' off'}`, role: 'checkbox', 'aria-checked': String(on), disabled: !!taken, on: e => {
      const b = e.currentTarget, v = !chosen.has(x.id); v ? chosen.add(x.id) : chosen.delete(x.id); b.setAttribute('aria-checked', String(v)); b.classList.toggle('off', !v); refresh();
    } }, el('span', { class: 'dot' }, icon('check')), mark, el('span', { class: 'what' }, x.note || c.name, (taken || dated || x.note) && el('small', {}, taken ? L.alreadyIn(other.name) : dated ? dayName(x.date) : c.name)), worthOf(x, value));
  };
  const draw = () => {
    const q = input.value.trim(), hits = q && new Set([...C.search(q, 'expense'), ...C.search(q, 'income')]), shown = every.filter(x => (!hits || hits.has(x)) && (!near || inDates(x)));
    // In the whole history, what is already in the project comes first, so it is easy to take out.
    const mine = near ? [] : shown.filter(x => was.has(x.id)), rest = near ? shown : shown.filter(x => !was.has(x.id)), by = new Map();
    for (const x of rest.slice(0, limit)) by.set(x.date, [...(by.get(x.date) || []), x]);
    list.replaceChildren(...(mine.length ? [el('section', {}, el('h3', {}, L.inThis), el('div', { class: 'card list' }, mine.map(x => row(x, true))))] : []),
      ...[...by].map(([d, xs]) => el('section', {}, el('h3', {}, dayName(d)), el('div', { class: 'card list' }, xs.map(x => row(x))))),
      ...(rest.length > limit ? [btn(L.showMore, () => { limit += PAGE; draw(); }, 'btn accent')] : []), ...(shown.length ? [] : [el('p', { class: 'empty' }, L.nothingHere)]));
  };
  input.addEventListener('input', () => { limit = PAGE; draw(); });
  refresh(); draw();
  show(p.name, btn(L.cancel, () => projectSheet(p.id), 'link quiet'), btn(L.save, () => attempt(err, async () => { await C.choose(p.id, chosen); render(); projectSheet(p.id); })), err, input,
    near && segments(L.period, [[true, dayRange(p.from, p.to)], [false, L.all]], true, v => { near = v; limit = PAGE; draw(); }), el('div', { class: 'flow small picked' }, count, total), list);
}

// ---------- Expenses and Income ----------
function dayName(s) {
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (s === C.today()) return L.today;
  if (s === C.ymd(y)) return L.yesterday;
  const sameYear = s.slice(0, 4) === C.today().slice(0, 4);
  return cap(C.dayDate(s).toLocaleDateString(L.locale, { weekday: 'short', day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' }));
}
const entry = x => {
  const c = C.catOf(x), mark = badge(c);
  if (!C.isFallback(c.id)) mark.style.color = colorOf(c);
  return el('button', { class: 'entry', type: 'button', 'data-id': x.id, on: () => x.sub ? subSheet(C.subs().find(s => s.id === x.sub)) : entrySheet(C.kindOf(x), x) }, mark,
    el('span', { class: 'what' }, x.note || c.name, x.note && el('small', {}, c.name)), el('span', { class: 'num' }, money(x.cents), backMark(x)));
};
/** Under the price: what is still to come back, or a grey tick once it has. */
const backMark = x => x.back && el('small', { class: C.owed(x) ? 'owed' : null, 'aria-label': `${C.owed(x) ? L.toGetBack : L.received}: ${money(C.owed(x) || x.back.cents)}` }, icon(C.owed(x) ? 'arrow-u-up-left' : 'check'), money(C.owed(x) || x.back.cents));
function days(list) {
  const by = new Map();
  for (const x of list) by.set(x.date, [...(by.get(x.date) || []), x]);
  return [...by].map(([d, xs]) => el('section', {}, el('div', { class: 'dayhead' }, el('h2', {}, dayName(d)), el('span', { class: 'num' }, money(C.sum(xs)))), el('div', { class: 'card list' }, xs.map(entry))));
}
function listPage(kind) {
  const list = C.inMonth(month, kind), owing = kind === 'expense' ? C.allOwed() : [];
  return [el('section', { class: 'card' }, monthPicker(), el('div', { class: `total num ${kind === 'income' ? 'green' : 'red'}` }, money(C.sum(list)))), ...(owing.length ? [el('button', { class: 'owing', type: 'button', on: backSheet }, icon('arrow-u-up-left'), el('span', {}, L.toGetBack), el('span', { class: 'num' }, money(owedSum(owing))), icon('caret-right'))] : []),
    ...(list.length ? days(list) : [el('p', { class: 'empty' }, L.kinds[kind].empty(monthName(month)))])];
}
function results() {
  const t = L.kinds[tab];
  if (!query.trim() && !only) return [];
  const list = C.search(query, tab).filter(x => !only || C.catOf(x).id === only);
  return list.length ? [el('p', { class: 'dim found' }, `${t.count(list.length)} · ${money(C.sum(list))}`), ...days(list)] : [el('p', { class: 'empty' }, t.none)];
}

// ---------- Page and bottom bar ----------
function openTab(id) {
  const at = i => TABS.findIndex(t => t[0] === i), by = Math.sign(at(id) - at(tab));
  tab = id; query = only = null; grown = {}; render(); scrollTo(0, 0);
  if (by) appear([...$('view').children].flatMap(n => n.tagName === 'HEADER' ? n.firstChild : n), by * 28);
}

// ---------- Motion ----------
// Same soft curve as the movie app. Things glide in with a touch of blur; nothing moves if the phone asks for less motion.
const EASE = 'cubic-bezier(.32,.72,0,1)', calm = matchMedia('(prefers-reduced-motion:reduce)');
function appear(nodes, x = 0, y = 0) {
  if (calm.matches) return;
  nodes.slice(0, 10).forEach((n, i) => n.animate([{ opacity: 0, filter: 'blur(10px)', transform: `translate(${x}px,${y}px)` }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 420, delay: i * 35, easing: EASE, fill: 'backwards' }));
}
function monthMotion(by) {
  const v = $('view');
  appear([...v.querySelectorAll('.month .name,.total'), ...[...v.children].filter(n => n.tagName !== 'HEADER' && !n.matches('.month,.note') && !n.querySelector('.month'))], by * 28);
}
/** Bars grow from where they last were, so the main one visibly fills as you spend. */
let grown = {};
function growBars() {
  const next = {};
  for (const b of document.querySelectorAll('[data-grow]')) {
    const k = b.dataset.grow, w = next[k] = b.style.width, was = grown[k] || '0%';
    if (was !== w && !calm.matches) b.animate([{ width: was }, { width: w }], { duration: 800, easing: EASE });
  }
  const chart = document.querySelector('.pie');
  if (chart && (next.pie = chart.dataset.sig) !== grown.pie && !calm.matches) chart.animate([{ transform: 'rotate(-120deg) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: EASE });
  grown = next;
}
function drawTabs() {
  const bar = $('tabs');
  if (!bar.childElementCount) bar.append(...TABS.map(([id, d]) => el('button', { type: 'button', 'data-tab': id, on: () => openTab(id) }, icon(d), L.tabs[id])));
  bar.style.setProperty('--i', TABS.findIndex(t => t[0] === tab));
  for (const b of bar.children) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (!$('trends')) $('add').before(el('button', { id: 'trends', type: 'button', 'aria-label': L.trends, on: trendsSheet }, futureIcon()));
  if (!$('projects')) $('add').after(el('button', { id: 'projects', type: 'button', 'aria-label': L.projects, on: projectsSheet }, icon('paint-brush')));
  // Outside the overview the two side buttons slide behind the +, which gives a small bump as they go in or come out.
  const away = tab !== 'overview';
  if ($('trends').classList.contains('away') !== away) {
    for (const id of ['trends', 'projects']) $(id).classList.toggle('away', away);
    if (!calm.matches) $('add').animate([{ scale: 1 }, { scale: away ? 1.08 : .93 }, { scale: 1 }], { duration: 300, delay: away ? 130 : 0, easing: 'ease-in-out' });
  }
  $('add').setAttribute('aria-label', L.kinds[tab === 'income' ? 'income' : 'expense'].addLabel);
}
function render() {
  drawTabs();
  if (query !== null) {
    const has = new Set(C.search('', tab).map(x => C.catOf(x).id)), used = C.liveCats(tab).filter(c => has.has(c.id));
    if (!has.has(only)) only = null;
    const out = el('div', { id: 'results' }, results());
    const input = el('input', { type: 'search', 'aria-label': L.search, placeholder: L.search, autocomplete: 'off', value: query });
    input.addEventListener('input', () => { query = input.value; out.replaceChildren(...results()); });
    // Only categories that have something in them. Tapping the chosen one again removes the filter.
    const tags = catChips(used, only, id => { only = only === id ? null : id; input.blur(); out.replaceChildren(...results()); appear([...out.children], 0, 10); return !!only; });
    tags.classList.add('filter');
    $('view').replaceChildren(el('header', {}, input, el('button', { class: 'link', type: 'button', on: () => { query = only = null; render(); } }, L.done)), ...(used.length ? [tags] : []), out);
    const chosen = tags.querySelector('[aria-pressed=true]');
    if (chosen) tags.scrollLeft = chosen.offsetLeft - (tags.clientWidth - chosen.offsetWidth) / 2;
    return input;
  }
  const note = notice();
  $('view').replaceChildren(
    el('header', {}, el('h1', {}, L.tabs[tab]), el('div', { class: 'row' },
      tab === 'expense' && roundBtn(L.bankTitle, () => bankFile.click(), icon('bank')),
      tab === 'expense' && roundBtn(L.subs, subsSheet, icon('arrows-clockwise')),
      tab !== 'overview' && roundBtn(L.search, () => { query = ''; render().focus(); }, icon('magnifying-glass')),
      tab === 'overview' && roundBtn(L.backupSheet, backupSheet, icon('export')),
      roundBtn(L.settings, settings, icon('sliders-horizontal')))),
    ...(note ? [note] : []), ...(tab === 'overview' ? overviewPage() : listPage(tab)));
  growBars();
}

// ---------- Messages ----------
let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  const t = $('toast');
  t.replaceChildren(text, ...(undo ? [el('button', { type: 'button', on: async () => { t.className = ''; try { await undo(); } catch { toast(L.undoFailed); } render(); } }, L.undo)] : []));
  t.className = 'on'; toastTimer = setTimeout(() => { t.className = ''; }, undo ? 6000 : 3000);
}

// ---------- Sheets ----------
function show(title, left, right, ...body) {
  sheet.replaceChildren(el('div', { class: 'bar' }, left, el('h2', {}, title), right || el('span')), el('div', { class: 'body' }, body.filter(Boolean)));
  if (!sheet.open) { sheet.tabIndex = -1; sheet.showModal(); sheet.focus(); } else appear([sheet.lastChild], 0, 10);
  sheet.scrollTop = 0;
}
const btn = (text, on, cls = 'link') => el('button', { class: cls, type: 'button', on }, text);
const closed = () => { form = null; sheet.replaceChildren(); render(); };
const close = () => { sheet.close(); closed(); };
// The browser reports closing late, so this only handles Esc; by then a new sheet may already be open.
sheet.addEventListener('close', () => { if (!sheet.open && sheet.childElementCount) closed(); });
const errorLine = () => el('p', { class: 'err', role: 'alert' });
const onSubmit = (f, save) => { f.append(el('button', { type: 'submit', hidden: true })); f.addEventListener('submit', e => { e.preventDefault(); save(); }); return f; };
/** Runs a save once at a time and shows a failure in the sheet. */
let busy = false;
async function attempt(err, work) {
  if (busy) return; busy = true; err.textContent = '';
  try { await work(); } catch { err.textContent = L.saveFailed; } finally { busy = false; }
}
function amountField(cents) {
  const symbol = new Intl.NumberFormat(L.locale, { style: 'currency', currency: C.currency() }).formatToParts(0).find(p => p.type === 'currency').value;
  const input = el('input', { id: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: C.plainAmount(0), 'aria-label': L.amount, value: cents ? C.plainAmount(cents) : '' });
  // Long amounts shrink so they always fit.
  const fit = () => { input.style.fontSize = input.value.length > 8 ? '32px' : ''; };
  input.addEventListener('input', fit); fit();
  return [el('label', { class: 'amount' }, el('span', {}, symbol), input), input];
}

function catChips(list, chosen, pick) {
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': L.category }, list.map(c => {
    const b = el('button', { type: 'button', 'aria-pressed': String(c.id === chosen), on: () => { const on = pick(c.id) !== false; for (const o of chips.children) o.setAttribute('aria-pressed', String(on && o === b)); } }, icon(iconName(c)), c.name);
    return b;
  }));
  return chips;
}
/** `after` shows the page this one was opened from, instead of closing. */
function entrySheet(kind, x, after) {
  const t = L.kinds[kind], [field, amount] = amountField(x?.cents);
  const note = el('input', { id: 'note', maxlength: 80, autocomplete: 'off', placeholder: L.optional, value: x?.note || '' });
  const date = el('input', { id: 'date', type: 'date', value: x?.date || C.today() });
  const err = errorLine(), lastKey = kind === 'income' ? 'lastIncomeCat' : 'lastCat';
  const live = C.liveCats(kind), recent = setting.get(lastKey);
  let cat = x ? C.catOf(x).id : live.some(c => c.id === recent) ? recent : live[0].id;
  const chips = catChips(live, cat, id => { cat = id; }), back = kind === 'expense' ? backFields(x, amount) : null;
  const save = () => {
    const cents = C.parseAmount(amount.value);
    if (!cents) { err.textContent = L.badAmount(C.plainAmount(1250)); amount.focus(); return; }
    if (!date.value) { err.textContent = L.badDate; return; }
    const owe = back?.read(cents);
    if (owe === false) { err.textContent = L.badBack(money(cents)); back.field.focus(); return; }
    attempt(err, async () => {
      const s = await C.saveEntry(kind, { id: x?.id, cents, cat, note: note.value.trim(), date: date.value, back: owe });
      if (!x) setting.set(lastKey, cat);
      if (after) { render(); after(); return; }
      month = s.date.slice(0, 7); close();
      const row = document.querySelector(`[data-id="${s.id}"]`); if (row) appear([row], 0, 14);
      toast(x ? L.saved : L.added(money(cents)), x ? () => C.putBack(x) : () => C.removeEntry(s.id));
      navigator.storage?.persist?.();
    });
  };
  const f = onSubmit(el('form', {}, field, err, chips,
    el('div', { class: 'card fields' }, el('label', {}, L.note, note), el('label', {}, L.date, date)), ...(back?.nodes || []),
    x && btn(t.remove, () => attempt(err, async () => { await C.removeEntry(x.id); close(); toast(t.removed, () => C.putBack(x)); }), 'btn red')), save);
  show(x ? t.edit : t.new, btn(L.cancel, after || close, 'link quiet'), btn(x ? L.save : L.add, save), f);
  form = x ? null : date;
  if (!x) amount.focus();
}

// ---------- Money to get back ----------
const owedSum = list => list.reduce((s, x) => s + C.owed(x), 0);
/** The switch in the expense form, with how much and from whom. `read` gives null when it is off, false when the amount is wrong. */
function backFields(x, amount) {
  const b = x?.back, on = el('input', { type: 'checkbox', id: 'back', role: 'switch', class: 'switch' }), cents = el('input', { id: 'backamount', inputmode: 'decimal', autocomplete: 'off', placeholder: C.plainAmount(0), value: b ? C.plainAmount(b.cents) : '' });
  const from = el('input', { id: 'backfrom', maxlength: 40, autocomplete: 'off', placeholder: L.optional, value: b?.from || '' }), names = C.people();
  // It is the whole expense until another amount is typed.
  let own = !!b && b.cents !== x.cents;
  const follow = () => { if (!own) cents.value = amount.value; };
  cents.addEventListener('input', () => { own = true; }); amount.addEventListener('input', follow);
  const more = [el('label', {}, L.amount, cents), el('label', {}, L.backFrom, from)];
  const tags = el('div', { class: 'chips people' }, names.map(n => el('button', { type: 'button', on: () => { from.value = n; } }, n)));
  const fill = () => { for (const n of more) n.hidden = !on.checked; tags.hidden = !on.checked || !names.length; };
  on.checked = !!b; on.addEventListener('change', () => { follow(); fill(); if (on.checked) appear(more, 0, -8); }); fill();
  return { nodes: [el('div', { class: 'card fields' }, el('label', {}, L.toGetBack, on), more), tags], field: cents, read: total => {
    if (!on.checked) return null;
    const v = C.parseAmount(cents.value);
    return v && v <= total ? { cents: v, from: from.value.trim() } : false;
  } };
}
function backSheet() {
  const err = errorLine(), box = el('div'), all = C.allOwed();
  let open = null;
  const receive = (x, how, cents) => attempt(err, async () => { const undo = await C.receive(x, how); close(); toast(L.gotBack(money(cents)), undo); });
  const row = x => {
    const left = C.owed(x), name = x.note || C.catOf(x).name, wasOpen = open === x, parts = [dayName(x.date), left < x.back.cents && L.gotSome(money(x.back.cents - left)), x.back.cents < x.cents && L.ofTotal(money(x.cents))].filter(Boolean);
    const line = el('button', { type: 'button', class: 'entry', 'aria-expanded': String(wasOpen), on: () => { open = wasOpen ? null : x; err.textContent = ''; draw(); } },
      el('span', { class: 'what' }, name, el('small', {}, parts.join(' · '))), el('span', { class: 'num' }, money(left)), wasOpen ? icon('caret-right') : el('span', { class: 'got' }, L.received));
    if (!wasOpen) return [line];
    const field = el('input', { inputmode: 'decimal', autocomplete: 'off', id: 'gotamount', value: C.plainAmount(left) }), found = el('div', { class: 'found' });
    const look = () => {
      const cents = C.parseAmount(field.value), list = C.paidBy(x, cents);
      found.replaceChildren(...(list.length ? [el('small', {}, L.whichIncome)] : []), ...list.map(({ e, free }) => el('button', { type: 'button', on: () => receive(x, { income: e, free }, Math.min(left, free)) }, el('span', { class: 'what' }, e.note || C.catOf(e).name, el('small', {}, dayName(e.date))), el('span', { class: 'num up' }, money(free)))));
    };
    field.addEventListener('input', look); look();
    const add = () => {
      const cents = C.parseAmount(field.value);
      if (!cents || cents > left) { err.textContent = L.badBack(money(left)); return; }
      receive(x, { cents, note: [name, x.back.from].filter(Boolean).join(' · ') }, cents);
    };
    return [line, el('div', { class: 'settle' }, el('label', {}, L.amountGot, field), found, btn(L.addRefund, add))];
  };
  const draw = () => {
    const by = new Map();
    for (const x of all) { const k = x.back.from.toLowerCase(); by.set(k, [...(by.get(k) || []), x]); }
    // Without a name goes last.
    box.replaceChildren(...[...by].sort((a, b) => !a[0] - !b[0]).map(([, xs]) => el('section', {}, el('div', { class: 'dayhead' }, el('h2', {}, xs[0].back.from || L.nobody), el('span', { class: 'num' }, money(owedSum(xs)))), el('div', { class: 'card list owed-list' }, xs.flatMap(row)))));
  };
  draw();
  show(L.toGetBack, el('span'), btn(L.done, close), el('div', { class: 'card subtotal' }, el('small', {}, L.totalOwed), el('div', { class: 'total num' }, money(owedSum(all)))), err, box);
}

function subsSheet() {
  const list = C.subs(), now = C.today().slice(0, 7);
  const totals = [[L.perMonth, list.filter(s => !s.every)], [L.perYear, list.filter(s => s.every)]].filter(t => t[1].length);
  const when = s => s.every ? `${L.perYear} · ${C.dayDate(C.nextPay(s)).toLocaleDateString(L.locale, { day: 'numeric', month: 'long', year: 'numeric' })}` : L.payDay(s.day) + (s.from > now ? ` · ${L.startsIn(monthName(s.from))}` : '');
  show(L.subs, el('span'), btn(L.done, close),
    totals.length && el('div', { class: `card subtotal${totals.length > 1 ? ' two' : ''}` }, totals.map(([name, xs]) => el('div', {}, el('small', {}, name), el('div', { class: 'total num red' }, money(C.sum(xs)))))),
    el('div', { class: 'card list set' }, list.map(s => {
      const c = C.catOf(s), mark = badge(c);
      if (!C.isFallback(c.id)) mark.style.color = colorOf(c);
      return el('button', { type: 'button', on: () => subSheet(s) }, mark, el('span', { class: 'what' }, s.name, el('small', {}, when(s))), el('span', { class: 'num' }, money(s.cents)));
    }), el('button', { type: 'button', class: 'accent', on: () => subSheet() }, L.addSub)));
}
function subSheet(s) {
  const [field, amount] = amountField(s?.cents), err = errorLine(), live = C.liveCats('expense'), now = C.today().slice(0, 7);
  const name = el('input', { id: 'subname', maxlength: 80, autocomplete: 'off', placeholder: 'Netflix', value: s?.name || '' });
  const day = el('select', { id: 'subday' }, Array.from({ length: 31 }, (_, i) => el('option', { value: i + 1 }, i + 1)));
  day.value = s?.day || +C.today().slice(8);
  const from = el('select', { id: 'subfrom' }), fromLabel = el('span'), fromRow = el('label', {}, fromLabel, from);
  let every = s?.every, shown, cat = s ? C.catOf(s).id : (live.find(c => c.id === 'subscriptions') || live[0]).id;
  /** Monthly: this month or the next. Yearly: the renewal month, up to a year ahead. */
  const fill = () => {
    const months = Array.from({ length: every ? 13 : 2 }, (_, i) => C.shiftMonth(now, i)), kept = s && s.every === every;
    from.replaceChildren(...months.map(m => el('option', { value: m }, cap(monthName(m)))));
    fromLabel.textContent = every ? L.renewal : L.startMonth;
    from.value = shown = kept && every ? (s.from > now ? s.from : months.find(m => m.slice(5) === s.from.slice(5))) : kept && s.from > now ? s.from : now;
    // Once a monthly one has started, its first month can't change.
    fromRow.hidden = !!(kept && !every && s.made);
  };
  const often = el('div', { class: 'chips often', role: 'group', 'aria-label': L.often }, [[undefined, L.monthly], ['year', L.yearly]].map(([v, text]) =>
    el('button', { type: 'button', 'aria-pressed': String(v === every), on: e => { every = v; for (const o of often.children) o.setAttribute('aria-pressed', String(o === e.currentTarget)); fill(); } }, text)));
  fill();
  const save = () => {
    const cents = C.parseAmount(amount.value), v = name.value.trim();
    if (!cents) { err.textContent = L.badAmount(C.plainAmount(699)); amount.focus(); return; }
    if (!v) { err.textContent = L.noName; name.focus(); return; }
    const first = s && s.every === every && from.value === shown ? s.from : from.value;
    attempt(err, async () => { await C.saveSub({ id: s?.id, name: v, cents, cat, day: +day.value, from: first, every }); subsSheet(); navigator.storage?.persist?.(); });
  };
  show(s ? L.editSub : L.newSub, btn(L.back, subsSheet, 'link quiet'), btn(s ? L.save : L.add, save),
    onSubmit(el('form', {}, field, err, often,
      el('div', { class: 'card fields' }, el('label', {}, L.name, name), el('label', {}, L.dayOfMonth, day), fromRow),
      catChips(live, cat, id => { cat = id; }),
      s && btn(L.stopSub, () => attempt(err, async () => { const undo = await C.removeSub(s.id); close(); toast(L.subStopped, undo); }), 'btn red')), save));
  if (!s) amount.focus();
}

// ---------- Bank movements ----------
// One file picker for the whole session: the page behind it can be redrawn while it is open.
const bankFile = el('input', { type: 'file', id: 'bankfile', accept: '.xls,.xlsx,.pdf,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hidden: true });
document.body.append(bankFile);
bankFile.addEventListener('change', async () => {
  const f = bankFile.files[0];
  if (!f) return;
  try {
    const found = await C.readBank(await f.arrayBuffer());
    found.rows.length ? bankSheet(found) : toast(L.nothingNew(found.known));
  } catch (e) { toast(e.message === L.notBank ? L.notBank : L.bankFailed); }
  bankFile.value = '';
});
function bankSheet({ rows, known, pending, unreadable, other, odd }) {
  const err = errorLine(), sums = el('div', { class: 'card subtotal two' }), list = el('div'), add = btn('', () => attempt(err, async () => {
    const chosen = rows.filter(r => r.on), undo = await C.addBank(rows);
    if (chosen.length) month = chosen[0].date.slice(0, 7);
    close(); toast(L.imported(chosen.length), undo); navigator.storage?.persist?.();
  }));
  let open = null;
  const refresh = () => {
    const on = rows.filter(r => r.on), of = kind => money(C.sum(on.filter(r => r.kind === kind)));
    add.textContent = L.importN(on.length); add.disabled = !on.length;
    sums.replaceChildren(...[[L.spent, of('expense'), 'red'], [L.income, of('income'), 'green']].map(([name, v, cls]) => el('div', {}, el('small', {}, name), el('div', { class: `total num ${cls}` }, v))));
  };
  const row = r => {
    const c = C.catOf({ cat: r.cat, type: r.kind }), mark = badge(c);
    if (!C.isFallback(c.id)) mark.style.color = colorOf(c);
    const why = r.twin ? L.already(r.twin.note || C.catOf(r.twin).name, money(r.twin.cents)) : r.own ? L.ownTransfer : r.skipped ? L.skippedBefore : null;
    const line = el('div', { class: `pick${r.on ? '' : ' off'}` },
      el('button', { type: 'button', class: 'tick', role: 'checkbox', 'aria-checked': String(r.on), 'aria-label': `${r.note} ${money(r.cents)}`, on: e => { r.on = !r.on; e.currentTarget.setAttribute('aria-checked', String(r.on)); line.classList.toggle('off', !r.on); refresh(); } }, icon('check')),
      el('button', { type: 'button', class: 'entry', 'aria-expanded': String(open === r), on: () => { open = open === r ? null : r; draw(); } }, mark,
        el('span', { class: 'what' }, r.note, el('small', {}, why || c.name)), el('span', { class: `num${r.kind === 'income' ? ' green' : ''}` }, (r.kind === 'income' ? '+' : '') + money(r.cents))));
    // A new category goes to every movement from the same shop.
    return open === r ? [line, el('div', { class: 'choose' }, catChips(C.liveCats(r.kind), c.id, id => { for (const o of rows) if (o.kind === r.kind && o.note === r.note) o.cat = id; open = null; draw(); }))] : [line];
  };
  const draw = () => {
    const by = new Map();
    for (const r of rows) by.set(r.date, [...(by.get(r.date) || []), r]);
    const top = sheet.scrollTop;
    list.replaceChildren(...[...by].map(([d, xs]) => el('section', {}, el('div', { class: 'dayhead' }, el('h2', {}, dayName(d))), el('div', { class: 'card list picks' }, xs.flatMap(row)))));
    sheet.scrollTop = top;
  };
  const extra = [known && L.known(known), pending && L.pending(pending), unreadable && L.unreadable(unreadable), other && L.otherCoin(other), odd && L.odd(odd)].filter(Boolean).join(' · ');
  refresh(); draw();
  show(L.bankTitle, btn(L.cancel, close, 'link quiet'), add, err, sums, extra && el('p', { class: 'dim help' }, extra), list);
}

function wealthSheet(fromSettings) {
  const s = C.start(), [field, amount] = amountField(s?.cents), err = errorLine(), leave = fromSettings ? settings : close;
  // A list of months: the iPhone's own month field can't be relied on everywhere.
  const now = C.today().slice(0, 7), options = Array.from({ length: 36 }, (_, i) => C.shiftMonth(now, -i));
  if (s && !options.includes(s.month)) options.push(s.month);
  const pick = el('select', { id: 'wealthmonth' }, options.map(m => el('option', { value: m }, cap(monthName(m)))));
  pick.value = s?.month || (month <= now && options.includes(month) ? month : now);
  const store = (cents, m) => { try { C.setStart(cents, m); } catch { err.textContent = L.saveFailed; return; } leave(); if (!fromSettings && cents) toast(L.wealthSaved); };
  const save = () => {
    const cents = C.parseAmount(amount.value);
    if (!cents) { err.textContent = L.badAmount(C.plainAmount(1000000)); amount.focus(); return; }
    store(cents, pick.value);
  };
  show(L.wealthTitle, btn(fromSettings ? L.back : L.cancel, leave, 'link quiet'), btn(L.save, save),
    onSubmit(el('form', {}, field, err, el('div', { class: 'card fields' }, el('label', {}, L.wealthMonth, pick)), s && btn(L.wealthRemove, () => store(null), 'btn red')), save));
  if (!s) amount.focus();
}

function restorePicker(err) {
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    err.textContent = '';
    try { const r = await C.restore(await file.files[0].text()); close(); toast(L.restored(r.added, r.updated, r.skipped)); }
    catch (e) { err.textContent = e instanceof DOMException ? L.restoreFailed : e.message; }
    file.value = '';
  });
  return file;
}
function settings() {
  const last = +setting.get('backupAt', 0), err = errorLine(), s = C.start();
  const cur = el('select', {}, C.CURRENCIES.map(c => el('option', { value: c }, c)));
  cur.value = C.currency(); cur.addEventListener('change', () => { setting.set('currency', cur.value); settings(); });
  const file = restorePicker(err);
  const line = (text, on, value = '›') => el('button', { type: 'button', on }, text, el('span', { class: 'dim num' }, value));
  const catList = kind => [el('h3', {}, L.kinds[kind].cats), el('div', { class: 'card list set' },
    C.liveCats(kind).map(c => el('button', { type: 'button', on: () => catSheet(kind, c) }, badge(c), el('span', { class: 'what' }, c.name), el('span', { class: 'dim' }, '›'))),
    el('button', { type: 'button', class: 'accent', on: () => catSheet(kind) }, L.addCat))];
  show(L.settings, el('span'), btn(L.done, close), err,
    el('h3', {}, L.wealth), el('div', { class: 'card list set' }, line(L.wealthTitle, () => wealthSheet(true), s ? money(s.cents) : L.notSet)),
    ...catList('expense'), ...catList('income'),
    el('h3', {}, L.data),
    el('div', { class: 'card list set' }, line(L.backup, () => doBackup()), line(L.restore, () => file.click()), el('label', {}, L.currency, cur)),
    el('p', { class: 'dim help' }, L.dataNote(C.entries.size, last && shortDate(last))), file);
}
function catSheet(kind, c) {
  const name = el('input', { id: 'catname', maxlength: 30, autocomplete: 'off', placeholder: L.name, 'aria-label': L.catName, value: c?.name || '' });
  const err = errorLine();
  let chosen = iconName(c);
  const grid = el('div', { class: 'icons', role: 'group', 'aria-label': L.icon }, PICKER.map(k => {
    const b = el('button', { type: 'button', 'aria-label': k.replaceAll('-', ' '), 'aria-pressed': String(k === chosen), on: () => { chosen = k; for (const o of grid.children) o.setAttribute('aria-pressed', String(o === b)); } }, icon(k));
    return b;
  }));
  const save = () => {
    const v = name.value.trim();
    if (!v) { err.textContent = L.noName; return; }
    if (C.nameTaken(kind, v, c?.id)) { err.textContent = L.nameTaken; return; }
    attempt(err, async () => { await C.saveCat(kind, c?.id, v, chosen); settings(); });
  };
  const n = c ? C.usedBy(c.id).length : 0;
  const del = c && !C.isFallback(c.id) && btn(L.removeCat, () => {
    if (n && !del.dataset.sure) { del.dataset.sure = 1; del.textContent = L.moveAndRemove(L.kinds[kind].count(n), C.fallbackCat(kind).name); return; }
    attempt(err, async () => { await C.removeCat(c.id); settings(); });
  }, 'btn red');
  show(c ? L.editCat : L.newCat, btn(L.back, settings, 'link quiet'), btn(L.save, save),
    onSubmit(el('form', {}, el('div', { class: 'card fields' }, el('label', {}, L.name, name)), err, grid, del), save));
  if (!c) name.focus();
}

// ---------- Files ----------
/** Share sheet on the phone, download on a computer. Returns false if cancelled. */
async function give(content, name, type) {
  const file = new File([content], name, { type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; throw e; }
  }
  const url = URL.createObjectURL(file), a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 6e4);
  return true;
}
/** `list` and `period` are given for a backup of part of the entries, which doesn't count as a full backup. */
async function doBackup(list, period) {
  try {
    if (!await give(C.backup(list), `${L.fileName} Backup ${period || C.today()}.json`, 'application/json')) return;
    if (!period) setting.set('backupAt', Date.now()); if (sheet.open) close(); else render(); toast(L.backupDone);
  } catch { if (sheet.open) close(); toast(L.backupFailed); }
}
function backupSheet() {
  const err = errorLine(), info = el('p', { class: 'dim help' }), now = C.today().slice(0, 7), all = [...C.entries.values()].map(x => x.date).sort();
  const end = ym => { const d = C.dayDate(C.shiftMonth(ym, 1) + '-01'); d.setDate(0); return C.ymd(d); };
  const from = el('input', { id: 'from', type: 'date' }), to = el('input', { id: 'to', type: 'date' });
  const periods = [[L.all, all[0] || C.today(), all.at(-1) || C.today()], [cap(monthName(month)), month + '-01', end(month)], [L.last3, C.shiftMonth(now, -2) + '-01', end(now)], [L.thisYear, now.slice(0, 4) + '-01-01', now.slice(0, 4) + '-12-31']];
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': L.period }, periods.map(([name, a, b], i) => el('button', { type: 'button', on: () => pick(i, a, b) }, name)));
  const refresh = () => {
    err.textContent = '';
    const list = from.value && to.value ? C.between(from.value, to.value) : [], of = kind => money(C.sum(list.filter(x => C.kindOf(x) === kind)));
    info.textContent = L.found(list.length, of('income'), of('expense'));
  };
  const pick = (i, a, b) => { from.value = a; to.value = b; [...chips.children].forEach((c, k) => c.setAttribute('aria-pressed', String(k === i))); refresh(); };
  for (const d of [from, to]) d.addEventListener('change', () => { for (const c of chips.children) c.setAttribute('aria-pressed', 'false'); refresh(); });
  const make = async () => {
    if (busy) return;
    if (!from.value || !to.value) { err.textContent = L.badDate; return; }
    if (from.value > to.value) { err.textContent = L.badPeriod; return; }
    const list = C.between(from.value, to.value);
    if (!list.length) { err.textContent = L.emptyPeriod; return; }
    busy = true; err.textContent = '';
    try { await doBackup(list, list.length < C.entries.size && `${from.value} - ${to.value}`); } finally { busy = false; }
  };
  const file = restorePicker(err);
  show(L.backupSheet, btn(L.cancel, close, 'link quiet'), btn(L.create, make), err, chips,
    el('div', { class: 'card fields' }, el('label', {}, L.from, from), el('label', {}, L.to, to)), info, btn(L.importBtn, () => file.click(), 'btn accent'), file);
  pick(0, periods[0][1], periods[0][2]);
}

// ---------- Start ----------
$('add').replaceChildren(icon('plus'));
$('add').addEventListener('click', () => entrySheet(tab === 'income' ? 'income' : 'expense'));
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return;
  // Left open overnight: move to the new day, unless a different one was chosen.
  const now = C.today();
  if (now !== lastDay) {
    if (form?.value === lastDay) form.value = now;
    if (month === lastDay.slice(0, 7)) month = now.slice(0, 7);
    lastDay = now;
  }
  if (!sheet.open && query === null) { try { await C.load(); await C.addDue(); } catch { return; } if (!sheet.open && query === null) render(); }
});
try { await C.open(); await C.addDue().catch(() => {}); render(); appear([...$('view').children], 0, 18); }
catch { $('add').hidden = true; $('view').replaceChildren(el('p', { class: 'empty' }, L.openFailed)); }
if (navigator.serviceWorker) {
  // When an update has finished downloading, switch to it, unless something is being typed.
  let running = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (running && !sheet.open && query === null) location.reload();
    running = navigator.serviceWorker.controller;
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}
