// Screens and taps. The training decisions are in rules.js.
import { EX, PLAN, WORKOUTS, LABEL, WARMUP, HOME, CARDIO } from './plan.js';
import * as R from './rules.js';
import { load, save, exportFile, onOtherTab } from './store.js';
import { lineChart, weekChart, shortDate } from './charts.js';
import * as sound from './sound.js';

const VERSION = '1.1.0';
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kgText = (n) => (n == null ? '' : `${Math.round(n * 100) / 100} kg`);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const longDate = (s) => new Date(`${s}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const midDate = (s) => new Date(`${s}T12:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const today = () => R.ymd();
const number = (text) => { const n = parseFloat(String(text).replace(',', '.')); return Number.isFinite(n) ? n : null; };

let state;
const ui = { view: 'today', open: null, sheet: null, month: null, lift: null, pick: null, summary: null };
let lastLog = 0;

const persist = () => save(state, () => toast('This phone could not save. Back up now.', 'export', 'Back up'));
function commit() { persist(); render(); }

/* ---------- helpers ---------- */
const before = (date, id) => ({ ...state, sessions: state.sessions.filter((s) => s.date <= date && s.id !== id) });
const complete = (e) => e.stopped || e.skipped || e.sets.length >= e.target.sets;
const setsDone = (a) => a.entries.reduce((n, e) => n + e.sets.length, 0);
const setsAll = (a) => a.entries.reduce((n, e) => n + (e.stopped || e.skipped ? e.sets.length : Math.max(e.target.sets, e.sets.length)), 0);
const minutes = (entries) => Math.round(6 + entries.reduce((m, e) => m + (e.target.sets * (45 + e.rest)) / 60 + 1.5, 0));
const hasCardio = (a) => a.type !== 'legs';
const live = (a) => a && !a.past;
const unit = (ex) => (EX[ex].secs ? 's' : '');
const range = (t, ex) => `${t.sets} × ${t.lo === t.hi ? t.lo : `${t.lo}–${t.hi}`}${unit(ex)}${EX[ex].perSide ? ' each side' : ''}`;
const setText = (s, ex) => (s.kg == null ? `${s.reps}${unit(ex) || ' reps'}` : `${Math.round(s.kg * 100) / 100} × ${s.reps}`);
const setsLine = (sets, ex) => {
  if (!sets.length) return '';
  const same = sets.every((s) => s.kg === sets[0].kg);
  if (same) return `${sets[0].kg == null ? '' : `${kgText(sets[0].kg)}: `}${sets.map((s) => s.reps + unit(ex)).join(', ')}`;
  return sets.map((s) => setText(s, ex)).join(', ');
};

let toastTimer;
function toast(text, act, label) {
  const t = $('toast');
  t.innerHTML = `<span>${esc(text)}</span>${act ? `<button data-do="${act}">${esc(label)}</button>` : ''}`;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), act ? 8000 : 3200);
}

const plate = (type, text = true) => {
  const kg = { push: 25, pull: 20, legs: 15 }[type];
  const dark = type === 'legs' ? '#17181a' : '#000';
  return `<svg class="plate" viewBox="0 0 470 470" aria-hidden="true">
    <circle cx="235" cy="235" r="232" fill="${dark}" opacity=".14"/><circle cx="235" cy="235" r="222" fill="var(--field)"/>
    <circle cx="235" cy="235" r="222" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="3"/>
    <circle cx="235" cy="235" r="146" fill="${dark}" opacity=".16"/><circle cx="235" cy="235" r="138" fill="var(--field)"/>
    <circle cx="235" cy="235" r="62" fill="#c9cacd"/><circle cx="235" cy="235" r="62" fill="none" stroke="#8d9095" stroke-width="4"/>
    <circle cx="235" cy="235" r="27" fill="#17181a"/>
    <path id="arc2" d="M235 413a178 178 0 0 1 0-356" fill="none"/>
    ${text ? `<text><textPath href="#arc2" startOffset="76%" text-anchor="middle">${kg} KG</textPath></text>` : ''}</svg>`;
};

const score = (act, value, extra = '') =>
  `<div class="score" role="group" aria-label="Pain from 0 to 10">${Array.from({ length: 11 }, (_, i) =>
    `<button data-do="${act}" data-n="${i}" ${extra} aria-pressed="${value === i}">${i}</button>`).join('')}</div>`;

/* ---------- Today ---------- */
function heroNew() {
  const t = today();
  const type = ui.pick ?? R.nextType(state);
  const full = R.buildEntries(state, type, 'full', t), short = R.buildEntries(state, type, 'short', t);
  const doneToday = state.sessions.some((s) => s.date === t);
  return `<div class="hero ${type}">${plate(type)}
    <div class="top"><span>${doneToday ? 'Done for today. Next up' : ui.pick ? 'Your pick' : 'Next workout'}</span></div>
    <h1>${LABEL[type]}</h1>
    <p class="meta">${plural(full.length, 'exercise')}, about ${minutes(full)}&nbsp;min${type === 'legs' ? '. No cardio today.' : ', then 10&nbsp;min cardio.'}</p>
    <button class="text" data-do="pick">Do a different one</button>
    <div class="go">
      <button class="main" data-do="start" data-mode="full" data-type="${type}">Start full workout</button>
      <div class="row"><button data-do="start" data-mode="short" data-type="${type}">Short, ${minutes(short)} min</button><button data-do="nottoday">Not today</button></div>
    </div></div>`;
}
const targets = () => {
  const list = R.buildEntries(state, ui.pick ?? R.nextType(state), 'full', today());
  return `<section><h2>${LABEL[ui.pick ?? R.nextType(state)]} targets</h2><ul class="list">${list.map((e) =>
    `<li><span>${EX[e.ex].name}</span><span>${e.kg != null ? `<b>${kgText(e.kg)}</b> · ` : ''}${range(e.target, e.ex)}</span></li>`).join('')}</ul></section>`;
};

function heroActive(a) {
  const idle = Date.now() - (a.last || a.start);
  const old = live(a) && idle > 3 * 36e5;
  return `<div class="hero ${a.type}">${plate(a.type)}
    <div class="top"><span>${a.past ? `Editing ${midDate(a.date)}` : old ? `Not saved yet, from ${midDate(a.date)}` : 'In progress'}</span></div>
    <h1>${LABEL[a.type]}</h1><p class="meta">${setsDone(a)} of ${setsAll(a)} sets logged.</p>
    <div class="go"><button class="main" data-do="${old && setsDone(a) ? 'finish' : 'resume'}">${old && setsDone(a) ? 'Save this workout' : 'Continue'}</button>
    <div class="row">${old && setsDone(a) ? '<button data-do="resume">Keep going</button>' : ''}<button data-do="ask-discard">${a.past ? 'Cancel changes' : 'Discard'}</button></div></div></div>`;
}

function viewToday() {
  const t = today(), w = R.week(state, t), due = R.morningDue(state, t), k = R.kneeState(state);
  const tip = R.suggestion(state, t);
  const kneeCard = due ? `<section><div class="note"><h3>How is your knee this morning, after Legs?</h3>${score('morning', null)}
      <p class="soft">0 is no pain, 10 is the worst.</p>
      <div class="acts"><button class="text" data-do="lock-ask">It swelled, locked or gave way</button><button class="text" data-do="morning-skip">Skip</button></div></div></section>` : '';
  const doctor = k.doctor ? `<section><div class="note bad"><h3>See an orthopaedic doctor or physiotherapist about your knee</h3>
      <p>${k.locked ? 'Knee exercises are off until you’ve been checked. Hips and hamstrings carry on as normal.' : 'It scored 5 or more, or got worse, two Legs days in a row.'}</p>
      ${k.locked ? '<button data-do="unlock-ask">I’ve been cleared to train it</button>' : ''}</div></section>` : '';
  const ram = R.offerRamadan(state, t) ? `<section><div class="note"><h3>Ramadan starts around ${shortDate(state.settings.ramadan.start)}</h3>
      <p>Switch to 2 sets per exercise at the same weights until ${shortDate(state.settings.ramadan.end)}? You can change the dates in Settings.</p>
      <div class="row"><button class="main" data-do="ramadan-yes">Yes, 2 sets</button><button data-do="ramadan-no">No thanks</button></div></div></section>` : '';
  const fresh = ui.update ? `<section style="padding-bottom:24px"><div class="note"><p>A new version is ready. Your log stays as it is.</p><button class="main" data-do="update">Update now</button></div></section>` : '';
  return `${fresh}${kneeCard}${kneeCard ? '<div style="height:24px"></div>' : ''}${state.active ? heroActive(state.active) : heroNew()}${doctor}${ram}
    <section><div class="between"><h2>This week</h2><span class="soft">${w.count} of ${state.settings.goal}${w.count > state.settings.goal ? ', bonus' : ''}</span></div>
    <ul class="days">${w.days.map((d, i) => { const s = d.sessions[0]; return `<li class="${d.date === t ? 'now' : ''}">${'SMTWTFS'[i]}<i class="${s ? s.type : ''}">${s ? LABEL[s.type] : d.home ? 'Home' : ''}</i></li>`; }).join('')}</ul></section>
    ${tip ? `<section><div class="note"><p>${esc(tip.text)}</p>${tip.action ? `<button data-do="${tip.action}">${esc(tip.label)}</button>` : ''}</div></section>` : ''}
    ${state.active ? '' : targets()}`;
}

/* ---------- Workout ---------- */
function goalReps(e) {
  const prev = e.last?.[e.sets.length];
  const { lo, hi } = e.target;
  if (e.calibrate) return 10;
  if (!prev || (prev.kg ?? null) !== (e.kg ?? null)) return e.sets.length ? Math.min(hi, Math.max(lo, e.sets.at(-1).reps)) : lo;
  return Math.min(hi, Math.max(lo, prev.reps + (state.settings.cutting ? 0 : EX[e.ex].secs ? 5 : 1)));
}

const chip = (e, n, goal) => (n === goal ? 'goal' : n >= e.target.lo && n <= e.target.hi ? 'in' : '');
function markGoal(e) {
  const goal = goalReps(e);
  document.querySelectorAll('.ex.open .reps button').forEach((b) => { b.className = chip(e, +b.dataset.n, goal); });
}
function exerciseOpen(a, e, i) {
  const d = EX[e.ex], full = e.stopped || (e.sets.length >= e.target.sets && !e.more);
  const from = d.secs ? Math.max(5, e.target.lo - 5) : Math.max(1, e.target.hi - 7), step = d.secs ? 5 : 1;
  const goal = goalReps(e), knee = R.isKnee(e.ex), level = knee ? R.kneeLevel(e.pain, null) : null;
  const reason = R.swapReason(before(a.date, a.id), e.ex);
  const kg = d.load === 'body' ? '' : `<div class="kg"><button data-do="kg" data-i="${i}" data-by="-1" aria-label="Less weight">−</button>
      <label><input id="kg-${i}" data-change="kg" data-i="${i}" inputmode="decimal" autocomplete="off" value="${e.kg ?? ''}" placeholder="0" aria-label="Weight in kg">${d.load === 'dumbbell' ? 'kg per hand' : 'kg'}</label>
      <button data-do="kg" data-i="${i}" data-by="1" aria-label="More weight">+</button></div>`;
  const reps = full ? '' : `<div><p class="between" style="margin-bottom:8px"><b>Set ${e.sets.length + 1} of ${Math.max(e.target.sets, e.sets.length + 1)}</b><span class="soft">Tap the ${d.secs ? 'seconds' : 'reps'} you did</span></p>
      <div class="reps">${Array.from({ length: 10 }, (_, k) => from + k * step).map((n) =>
        `<button data-do="log" data-i="${i}" data-n="${n}" class="${chip(e, n, goal)}">${n}</button>`).join('')}</div></div>`;
  return `<div class="ex open" id="ex-${i}">
    <div><div class="between"><h2>${d.name}</h2><b style="white-space:nowrap;flex:none">${range(e.target, e.ex)}</b></div><p class="soft">${d.cue}</p></div>
    ${reason ? `<p class="flag">${reason}</p>` : ''}
    ${e.why ? `<p class="why">${esc(e.why)}</p>` : ''}
    ${e.last ? `<p class="soft">Last time ${setsLine(e.last, e.ex)}</p>` : ''}
    ${full ? '' : kg}${reps}
    ${e.sets.length ? `<div class="sets">${e.sets.map((s, k) => `<button data-do="edit-set" data-i="${i}" data-k="${k}" aria-label="Fix set ${k + 1}">${setText(s, e.ex)}</button>`).join('')}</div>` : ''}
    ${knee && (e.sets.length || e.pain != null) ? `<div class="note" style="padding:0"><h3>Knee pain during this exercise?</h3>${score('knee', e.pain, `data-i="${i}"`)}
      ${level ? `<p class="level ${level}">${{ green: 'Green: carry on.', yellow: 'Yellow: same weight, less depth.', red: 'Red: no more knee exercises today. Tapped by mistake? Tap the right number.' }[level]}</p>` : ''}</div>` : ''}
    <div class="acts">${full && !e.stopped ? `<button class="text" data-do="more" data-i="${i}">Add a set</button>` : ''}
      ${e.sets.length ? '' : `<button class="text" data-do="swap" data-i="${i}">Swap</button>`}
      ${knee ? `<button class="text" data-do="lock-ask">Swelling or giving way</button>` : `<button class="text" data-do="hurt" data-i="${i}">${e.pain != null ? `Pain ${e.pain}/10` : 'It hurts'}</button>`}
      ${full ? '' : `<button class="text" data-do="skip" data-i="${i}">${e.sets.length ? 'Stop here' : 'Skip'}</button>`}</div>
    ${full ? `<button class="main wide" data-do="next">Next</button>` : ''}
  </div>`;
}

function viewWorkout() {
  const a = state.active;
  const warm = a.past ? '' : ui.open === 'warm'
    ? `<div class="ex open" id="ex-warm"><div class="between"><h2>Warm-up</h2><b>6 min</b></div><ul class="list">${WARMUP.filter((x) => !(x.knee && state.knee.locked)).map((x) => `<li><span>${x.name}</span><span>${x.dose}</span></li>`).join('')}</ul>
       <button class="main wide" data-do="warm">Warm-up done</button></div>`
    : `<div class="ex ${a.warm ? 'done' : ''}"><button data-do="open" data-i="warm"><span>Warm-up</span><span>6 min</span></button></div>`;
  const list = a.entries.map((e, i) => {
    if (ui.open === i && !(e.stopped && !e.sets.length)) return exerciseOpen(a, e, i);
    const off = (e.stopped || e.skipped) && !e.sets.length;
    const right = e.sets.length ? setsLine(e.sets, e.ex) : e.stopped ? 'Off for your knee' : e.skipped ? 'Skipped' : `${e.kg != null ? `${kgText(e.kg)} · ` : ''}${range(e.target, e.ex)}`;
    return `<div class="ex ${off ? 'off' : complete(e) ? 'done' : ''}"><button data-do="open" data-i="${i}" ${e.stopped && !e.sets.length ? 'disabled' : ''}><span>${EX[e.ex].name}</span><span>${right}</span></button></div>`;
  }).join('');
  const c = a.cardio, draft = a.cardioDraft || { type: CARDIO[0], min: 10 };
  const cardio = !hasCardio(a) && !c ? '' : ui.open === 'cardio'
    ? `<div class="ex open" id="ex-cardio"><div><h2>Cardio</h2><p class="soft">Easy enough to talk. No running while your knee recovers.</p></div>
       <div class="seg">${CARDIO.map((x) => `<button style="flex:1" data-do="cardio-type" data-v="${x}" aria-pressed="${draft.type === x}">${x}</button>`).join('')}</div>
       <div class="kg"><button data-do="cardio-min" data-by="-1" aria-label="Fewer minutes">−</button><label><input id="cmin" data-change="cmin" inputmode="numeric" value="${draft.min}" aria-label="Minutes">minutes</label><button data-do="cardio-min" data-by="1" aria-label="More minutes">+</button></div>
       <button class="main wide" data-do="cardio-save">Log cardio</button><div class="acts"><button class="text" data-do="cardio-skip">Skip cardio</button></div></div>`
    : `<div class="ex ${c ? 'done' : a.cardioSkipped ? 'off' : ''}"><button data-do="open" data-i="cardio"><span>Cardio</span><span>${c ? `${esc(c.type)}, ${c.min} min` : a.cardioSkipped ? 'Skipped' : '10 to 15 min'}</span></button></div>`;
  return `<div class="bar ${a.type}"><button data-do="close">Close</button>
    <p><span class="num">${LABEL[a.type]}</span><span id="clock">${a.past ? midDate(a.date) : clockText(a)}</span></p><button data-do="finish">${a.past ? 'Save' : 'Finish'}</button></div>
    <div class="${a.type}">${warm}${list}${cardio}</div>
    <div class="pad"><button class="wide ${ui.open == null ? 'main' : ''}" data-do="finish">${a.past ? 'Save workout' : 'Finish workout'}</button></div><div style="height:60px"></div>`;
}
function clockText(a) {
  const m = Math.floor((Date.now() - a.start) / 6e4), cap = a.cardio || (hasCardio(a) && !a.cardioSkipped) ? 70 : 60;
  return m >= cap ? `${m} min, time to wrap up` : `${m} of ${cap} min`;
}

function openNext() {
  const a = state.active;
  const i = a.entries.findIndex((e) => !complete(e));
  ui.open = i >= 0 ? i : hasCardio(a) && !a.cardio && !a.cardioSkipped ? 'cardio' : null;
  ui.jump = true;
}

/* ---------- History ---------- */
function viewHistory() {
  const t = today(), month = ui.month ?? t.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`, count = new Date(y, m, 0).getDate();
  const list = R.sorted(state).filter((s) => s.date.startsWith(month)).reverse();
  const cells = Array.from({ length: count }, (_, i) => {
    const date = R.addDays(first, i), s = state.sessions.filter((x) => x.date === date), one = s[0];
    return `<button data-do="day" data-date="${date}" class="${one ? one.type : ''} ${date === t ? 'now' : ''}" ${date > t ? 'disabled' : ''} aria-label="${longDate(date)}${one ? `, ${LABEL[one.type]}` : ''}">${i + 1}<span>${one ? LABEL[one.type] + (s.length > 1 ? '+' : '') : state.home.includes(date) ? 'Home' : ''}</span></button>`;
  }).join('');
  return `<h1 class="page">History</h1><section style="padding-top:12px">
    <div class="between"><button data-do="month" data-by="-1" aria-label="Previous month">‹</button><h2>${new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2><button data-do="month" data-by="1" aria-label="Next month" ${month >= t.slice(0, 7) ? 'disabled style="opacity:.3"' : ''}>›</button></div>
    <div class="cal">${[...'SMTWTFS'].map((d) => `<b>${d}</b>`).join('')}${'<span></span>'.repeat(R.weekday(first))}${cells}</div></section>
    <section><h2>${list.length ? `${plural(list.length, 'workout')} this month` : 'No workouts this month'}</h2>
    ${list.length ? list.map((s) => `<button class="entry ${s.type}" data-do="session" data-id="${s.id}"><i></i><span>${LABEL[s.type]}${s.mode === 'short' ? ', short' : ''}<small>${midDate(s.date)}${s.feel ? `, felt ${s.feel}` : ''}</small></span><small>${lengthText(s)}</small></button>`).join('')
      : '<p class="soft" style="margin-top:8px">Tap a past day to add a workout you forgot to log.</p>'}</section>`;
}
const lengthText = (s) => (s.end && s.start && s.end > s.start ? `${Math.max(1, Math.round((s.end - s.start) / 6e4))} min` : plural(setsDone(s), 'set'));

/* ---------- Progress ---------- */
const liftsDone = () => [...new Set(R.sorted(state).flatMap((s) => s.entries.filter((e) => e.sets.length && EX[e.ex].load !== 'body').map((e) => e.ex)))];
function liftData(ex) {
  return R.history(state, ex).map(({ session, entry }) => {
    const best = entry.sets.reduce((b, s) => ((s.kg || 0) * (1 + s.reps / 30) > (b.kg || 0) * (1 + b.reps / 30) ? s : b));
    return { date: session.date, y: Math.round(R.e1rm(entry) * 10) / 10, best, sets: entry.sets };
  });
}
const bodyRows = (key) => state.body.filter((b) => b[key] != null).sort((a, b) => a.date.localeCompare(b.date));
const weekAverage = (rows) => rows.map((r) => { const near = rows.filter((q) => { const d = R.diffDays(q.date, r.date); return d >= 0 && d < 7; }); return near.reduce((n, q) => n + q.kg, 0) / near.length; });
function weeksData() {
  const start = R.weekStart(today());
  return Array.from({ length: 8 }, (_, i) => {
    const from = R.addDays(start, (i - 7) * 7), to = R.addDays(from, 6);
    const inWeek = state.sessions.filter((s) => s.date >= from && s.date <= to);
    const parts = WORKOUTS.map((key) => ({ key, n: inWeek.filter((s) => s.type === key).length }));
    return { label: shortDate(from), parts, tip: [plural(inWeek.length, 'session'), `Week of ${shortDate(from)}`, parts.filter((p) => p.n).map((p) => `${LABEL[p.key]} ${p.n}`).join(', ')].filter(Boolean) };
  });
}

function viewProgress() {
  const lifts = liftsDone(), ex = lifts.includes(ui.lift) ? ui.lift : lifts[0];
  const L = ex ? liftData(ex) : [], kg = bodyRows('kg'), waist = bodyRows('waist'), avg = weekAverage(kg);
  const top = L.length ? L.reduce((a, b) => (b.y > a.y ? b : a)) : null;
  const change = (now, then, u) => { const d = Math.round((now - then) * 10) / 10; return d === 0 ? `Same as at the start` : `${d > 0 ? '+' : '−'}${Math.abs(d)} ${u} since the start`; };
  return `<h1 class="page">Progress</h1>
  <section style="padding-top:12px"><h2>Strength</h2>${ex ? `
    <select id="lift" data-change="lift" aria-label="Exercise" style="margin:10px 0 14px">${lifts.map((x) => `<option value="${x}" ${x === ex ? 'selected' : ''}>${EX[x].name}</option>`).join('')}</select>
    <p><span class="num big">${kgText(top.best.kg)} × ${top.best.reps}</span> <span class="soft">best set, ${shortDate(top.date)}</span></p>
    <p class="soft">Estimated most you could lift once. ${L.length > 1 ? change(L.at(-1).y, L[0].y, 'kg') + '.' : ''}</p>
    <div class="chart" data-chart="lift" data-label="Estimated one-rep strength over time for ${EX[ex].name}"></div>
    <details><summary>Show the numbers</summary><table><tr><th>Date</th><th>Sets</th><th>Estimate</th></tr>${[...L].reverse().map((r) => `<tr><td>${shortDate(r.date)}</td><td>${setsLine(r.sets, ex)}</td><td>${r.y}</td></tr>`).join('')}</table></details>`
    : '<p class="soft" style="margin-top:8px">Your lifts show up here after the first workout.</p>'}</section>
  <section><div class="between"><h2>Body weight</h2><button data-do="weigh">Add</button></div>${kg.length ? `
    <p style="margin-top:6px"><span class="num big">${kgText(Math.round(avg.at(-1) * 10) / 10)}</span> <span class="soft">7-day average</span></p>
    ${kg.length > 1 ? `<p class="soft">${change(avg.at(-1), avg[0], 'kg')}. Dots are single weigh-ins.</p>` : ''}
    <div class="chart" data-chart="kg" data-label="Body weight over time"></div>
    <details><summary>Show the numbers</summary><table><tr><th>Date</th><th>Weight</th><th></th></tr>${[...kg].reverse().map((r) => `<tr><td>${shortDate(r.date)}</td><td>${kgText(r.kg)}</td><td><button class="text" data-do="body-del" data-date="${r.date}" data-key="kg">Delete</button></td></tr>`).join('')}</table></details>`
    : '<p class="soft" style="margin-top:8px">Weigh in 3 or 4 mornings a week, before breakfast. The average matters, not one day.</p>'}</section>
  <section><h2>Waist</h2>${waist.length ? `
    <p style="margin-top:6px"><span class="num big">${waist.at(-1).waist} cm</span> <span class="soft">${shortDate(waist.at(-1).date)}</span></p>
    <div class="chart" data-chart="waist" data-label="Waist size over time"></div>
    <details><summary>Show the numbers</summary><table><tr><th>Date</th><th>Waist</th><th></th></tr>${[...waist].reverse().map((r) => `<tr><td>${shortDate(r.date)}</td><td>${r.waist} cm</td><td><button class="text" data-do="body-del" data-date="${r.date}" data-key="waist">Delete</button></td></tr>`).join('')}</table></details>`
    : '<p class="soft" style="margin-top:8px">Measure at belly-button height every 2 weeks.</p>'}</section>
  <section><h2>Sessions per week</h2><div class="chart" data-chart="weeks" data-label="Sessions per week for the last 8 weeks"></div>
    <div class="key">${WORKOUTS.map((k) => `<span><i style="background:var(--c-${k})"></i>${LABEL[k]}</span>`).join('')}</div></section>`;
}
function drawCharts() {
  document.querySelectorAll('[data-chart]').forEach((host) => {
    const kind = host.dataset.chart;
    if (kind === 'weeks') return weekChart(host, { weeks: weeksData(), goal: state.settings.goal });
    if (kind === 'lift') {
      const lifts = liftsDone(), ex = lifts.includes(ui.lift) ? ui.lift : lifts[0];
      return lineChart(host, { points: liftData(ex).map((r) => ({ date: r.date, y: r.y, tip: [`${r.y} kg`, `${kgText(r.best.kg)} × ${r.best.reps}`, shortDate(r.date)] })) });
    }
    const rows = bodyRows(kind);
    if (kind === 'kg') { const line = weekAverage(rows); return lineChart(host, { line, points: rows.map((r, i) => ({ date: r.date, y: r.kg, tip: [`${Math.round(line[i] * 10) / 10} kg average`, `${r.kg} kg that day`, shortDate(r.date)] })) }); }
    lineChart(host, { unit: 'cm', points: rows.map((r) => ({ date: r.date, y: r.waist, tip: [`${r.waist} cm`, shortDate(r.date)] })) });
  });
}

/* ---------- Settings ---------- */
function viewSettings() {
  const s = state.settings, k = R.kneeState(state), r = s.ramadan;
  const sw = (key, on, label) => `<button class="switch" role="switch" aria-checked="${on}" aria-label="${label}" data-do="toggle" data-key="${key}"></button>`;
  const seg = (key, opts, val) => `<div class="seg">${opts.map((o) => `<button data-do="choose" data-key="${key}" data-v="${o}" aria-pressed="${o === val}">${o}</button>`).join('')}</div>`;
  const knee = k.locked ? 'Knee exercises are off until a doctor or physio clears you.' : k.stage === 1 ? `Stage 1: box squat weight holds. ${Math.min(k.greens, 4)} of 4 green Legs days in a row.` : 'Stage 2: 5 kg more each time your knee stays green.';
  return `<h1 class="page">Settings</h1>
  <section style="padding-top:12px"><h2>Training</h2>
    <div class="set"><div>Weekly goal<small>Days beyond it are a bonus</small></div>${seg('goal', [2, 3, 4, 5], s.goal)}</div>
    <div class="set"><div>I’m cutting<small>Keeping your strength counts as success</small></div>${sw('cutting', s.cutting, 'I’m cutting')}</div>
    <div class="set"><div>Dumbbell steps<small>Kilos between two dumbbells at your gym</small></div>${seg('dbStep', [1, 2, 2.5], s.dbStep)}</div>
    <div class="set"><div>Lock screen countdown<small>Shows the rest left, and chimes while locked. Pauses music from other apps.</small></div>${sw('lockTimer', s.lockTimer, 'Lock screen countdown')}</div>
    <div class="set"><div>Chime when rest ends<small>${s.lockTimer ? 'Two soft notes, also on silent' : 'Plays over your music, but only with the app open and silent mode off'}</small></div>${sw('sound', s.sound, 'Chime when rest ends')}</div>
    <div class="set"><div>Hear the chime<small>Volume follows your phone’s buttons</small></div><button data-do="sound-test">Play</button></div>
    <div class="set"><div>Ramadan: 2 sets each<small>Same weights, between these dates</small></div>${sw('ramadan', r.on === true, 'Ramadan mode')}</div>
    <div class="row" style="padding:12px 0"><label>From<input type="date" id="ram-start" data-change="ram-start" value="${r.start}"></label><label>To<input type="date" id="ram-end" data-change="ram-end" value="${r.end}"></label></div></section>
  <section id="exercises"><h2>Exercises</h2><p class="soft">Tap one to change it for good. For one day only, use Swap during the workout.</p>
    ${WORKOUTS.map((t) => `<h3 style="margin-top:16px">${LABEL[t]}</h3>${PLAN[t].map((sl) => { const ex = R.slotEx(state, sl); return `<button class="entry ${t}" data-do="swap-slot" data-slot="${sl.id}"><i></i><span>${EX[ex].name}<small>${sl.sets} × ${(EX[ex].range ?? [sl.lo, sl.hi]).filter((v, i, x) => x.indexOf(v) === i).join('–')}</small></span><small>Change</small></button>`; }).join('')}`).join('')}</section>
  <section><h2>Knee</h2><p style="margin:8px 0 12px">${knee}</p>${k.locked ? '<button class="wide" data-do="unlock-ask">I’ve been cleared to train it</button>' : '<button class="wide" data-do="lock-ask">It swelled, locked or gave way</button>'}
    <p class="soft" style="margin-top:10px">General exercise guidance, not a diagnosis. Numbness, tingling or pain down an arm also needs a doctor.</p></section>
  <section><h2>Backup</h2><p style="margin:8px 0 12px">Your log lives only on this phone. Deleting the app deletes it. ${state.lastExport ? `Last backup ${midDate(state.lastExport)}.` : 'No backup yet.'}</p>
    <div class="row"><button class="main" data-do="export">Back up now</button><button data-do="import">Restore</button></div>
    <button class="text danger" data-do="erase-ask" style="margin-top:14px">Erase everything</button><div class="between"><p class="soft">Version ${VERSION}</p><button class="text" data-do="${ui.update ? 'update' : 'update-check'}">${ui.update ? 'Update now' : 'Check for updates'}</button></div></section>`;
}

/* ---------- First launch ---------- */
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function viewSetup() {
  if (isIos && !installed && !ui.inBrowser) {
    return `<div class="hero push">${plate('push', false)}<div class="top"></div><h1>Put it on your phone</h1></div>
    <section><ol class="steps"><li><span>Tap the <b>Share</b> button in Safari.</span></li><li><span>Choose <b>Add to Home Screen</b>.</span></li><li><span>Open it from the new icon and set it up there.</span></li></ol>
    <p class="soft" style="margin:18px 0">Do this before you log anything: Safari and the home screen app keep separate logs.</p>
    <button class="text" data-do="in-browser">Use it in the browser anyway</button></section>`;
  }
  const f = (id, label) => `<label>${label}<input id="${id}" inputmode="decimal" autocomplete="off" placeholder="Not sure"></label>`;
  return `<div class="hero push" style="min-height:300px">${plate('push', false)}<div class="top"></div><h1 style="font-size:clamp(64px,20vw,96px)">Push Pull Legs</h1></div>
  <section style="display:grid;gap:16px"><h2>Where do you start?</h2><p>Type the weight you want for your first sets, in kilos. Leave a box empty and the app helps you find it in the first session.</p>
    ${f('s-bench', 'Flat bench press')}${f('s-pulldown', 'Lat pulldown')}${f('s-boxSquat', 'Box squat')}${f('s-body', 'Your body weight today')}
    <button class="main" data-do="setup" style="min-height:60px">Start</button><button class="text" data-do="import">Restore a backup instead</button></section>`;
}

/* ---------- Sheets ---------- */
const sheets = {
  pick: () => `<h2>Which workout?</h2>${WORKOUTS.map((t) => `<button class="opt" data-do="pick-type" data-type="${t}">${LABEL[t]}${t === R.nextType(state) ? '<small>Next in line</small>' : ''}</button>`).join('')}`,
  nottoday: () => `<h2>No problem</h2><p>${LABEL[R.nextType(state)]} will be waiting. If you have 5 minutes at home:</p><ul class="list">${HOME.filter((x) => !(x.knee && state.knee.locked)).map((x) => `<li><span>${x.name}</span><span>${x.dose}</span></li>`).join('')}</ul><button class="main" data-do="home-done">I did the 5 minutes</button><button data-do="sheet-close">Rest today</button>`,
  swap: ({ i }) => {
    const e = state.active.entries[i], used = state.active.entries.map((x) => x.ex);
    return `<h2>Swap ${EX[e.ex].name.toLowerCase()}</h2>${R.allSlots().some((x) => x.id === e.slot) ? `<div class="seg">${[['today', 'Just today'], ['always', 'From now on']].map(([v, l]) => `<button style="flex:1" data-do="swap-keep" data-v="${v}" aria-pressed="${(ui.sheet.keep || 'today') === v}">${l}</button>`).join('')}</div>` : ''}
      ${R.swapOptions(state, e.ex, used).map((x) => { const last = R.history(state, x).at(-1); return `<button class="opt" data-do="swap-do" data-i="${i}" data-ex="${x}">${EX[x].name}<small>${last ? setsLine(last.entry.sets, x) : 'New'}</small></button>`; }).join('')}<button class="text" data-do="sheet-close">Keep it</button>`;
  },
  slot: ({ slot }) => {
    const sl = R.allSlots().find((x) => x.id === slot), ex = R.slotEx(state, sl), type = WORKOUTS.find((t) => PLAN[t].includes(sl));
    const used = PLAN[type].map((x) => R.slotEx(state, x)), opts = R.swapOptions(state, ex, used);
    if (sl.ex !== ex && !opts.includes(sl.ex)) opts.unshift(sl.ex);
    return `<h2>${EX[ex].name}</h2><p>Replace it from now on with:</p>${opts.map((x) => `<button class="opt" data-do="slot-do" data-slot="${slot}" data-ex="${x}">${EX[x].name}${x === sl.ex ? '<small>Original</small>' : ''}</button>`).join('')}<button class="text" data-do="sheet-close">Keep it</button>`;
  },
  set: ({ i, k }) => {
    const e = state.active.entries[i], s = e.sets[k], d = EX[e.ex];
    const box = (id, val, label) => `<div class="kg"><button data-do="set-by" data-f="${id}" data-by="-1" aria-label="Less">−</button><label><input id="set-${id}" data-change="set-${id}" inputmode="decimal" value="${val}" aria-label="${label}">${label}</label><button data-do="set-by" data-f="${id}" data-by="1" aria-label="More">+</button></div>`;
    return `<h2>Set ${k + 1}, ${d.name.toLowerCase()}</h2>${d.load === 'body' ? '' : box('kg', s.kg ?? 0, 'kg')}${box('reps', s.reps, d.secs ? 'seconds' : 'reps')}<button class="main" data-do="sheet-close">Done</button><button class="text danger" data-do="set-del">Delete this set</button>`;
  },
  hurt: ({ i }) => `<h2>How much does it hurt?</h2><p>3 or more twice on the same exercise and the app suggests a swap.</p>${score('hurt-set', state.active.entries[i].pain)}<p class="soft">Sharp pain means stop. Numbness, tingling or pain down an arm means see a doctor.</p>`,
  lock: () => `<h2>Swelling, locking or giving way?</h2><p>Those need a doctor or physiotherapist before you load the knee again. The app will take out every knee exercise until you say you’ve been cleared.</p><button class="main" data-do="lock">Yes, turn knee exercises off</button><button data-do="sheet-close">No, it’s fine</button>`,
  unlock: () => `<h2>Cleared by a doctor or physio?</h2><p>Knee exercises come back. Start light and keep scoring them.</p><button class="main" data-do="unlock">Yes, I’ve been cleared</button><button data-do="sheet-close">Not yet</button>`,
  finish: () => {
    const a = state.active, left = a.entries.filter((e) => !complete(e)).length;
    const ask = a.entries.some((e) => R.isKnee(e.ex) && e.sets.length) && R.kneeDuring(a) == null;
    return `<h2>How was it?</h2>${left ? `<p>${plural(left, 'exercise')} not finished. That’s fine, it still counts.</p>` : ''}
      <div class="seg">${['easy', 'good', 'hard'].map((f) => `<button style="flex:1" data-do="feel" data-v="${f}" aria-pressed="${a.feel === f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>
      ${ask ? `<h3>Worst knee pain during Legs?</h3>${score('finish-knee', null)}` : ''}
      <label>Note<textarea id="note" data-change="note" maxlength="500" placeholder="Slept badly, new machine, anything">${esc(a.note)}</textarea></label>
      <button class="main" data-do="save">Save workout</button><button class="text" data-do="sheet-close">Back to the workout</button>`;
  },
  discard: () => `<h2>${state.active.past ? 'Drop these changes?' : 'Discard this workout?'}</h2><p>${state.active.editing ? 'The saved workout stays as it was.' : `${plural(setsDone(state.active), 'logged set')} will be deleted.`}</p><button class="danger" data-do="discard">${state.active.past ? 'Drop changes' : 'Discard'}</button><button data-do="sheet-close">Keep it</button>`,
  summary: ({ id }) => {
    const s = state.sessions.find((x) => x.id === id), best = R.bests(state, s), t = today();
    const ups = s.entries.filter((e) => e.sets.length && EX[e.ex].load !== 'body').map((e) => {
      const sl = R.allSlots().find((x) => x.id === e.slot); if (!sl) return null;
      const p = R.prescribe(state, sl, e.ex, t); return p.kg != null && p.kg !== R.workKg(e) ? { ex: e.ex, from: R.workKg(e), to: p.kg } : null;
    }).filter(Boolean);
    return `<h2>${LABEL[s.type]} done</h2><p>${lengthText(s)}, ${plural(setsDone(s), 'set')}${s.cardio ? `, ${s.cardio.min} min cardio` : ''}. That’s ${R.week(state, s.date).count} this week.</p>
      ${best.length ? `<h3>New best</h3><ul class="list">${best.map((x) => `<li><span>${EX[x].name}</span><b>${setsLine([R.history(state, x).at(-1).entry.sets.reduce((b, q) => (q.kg * (1 + q.reps / 30) > b.kg * (1 + b.reps / 30) ? q : b))], x)}</b></li>`).join('')}</ul>` : ''}
      ${ups.length ? `<h3>Next time</h3><ul class="list">${ups.map((u) => `<li><span>${EX[u.ex].name}</span><span>${kgText(u.from)} → <b>${kgText(u.to)}</b></span></li>`).join('')}</ul>` : ''}
      ${R.offerFullSquat(state) ? '<div class="note"><h3>Your knee stayed green at 60 kg</h3><p>Ready to try a normal-depth back squat at 60 kg next time?</p><div class="row"><button class="main" data-do="squat-yes">Yes</button><button data-do="squat-no">Not yet</button></div></div>' : ''}
      <button class="main" data-do="sheet-close">Close</button>`;
  },
  session: ({ id }) => {
    const s = state.sessions.find((x) => x.id === id), level = R.kneeLevel(R.kneeDuring(s), s.kneeMorning);
    return `<h2>${LABEL[s.type]}${s.mode === 'short' ? ', short' : ''}</h2><p class="soft">${longDate(s.date)}, ${lengthText(s)}${s.feel ? `, felt ${s.feel}` : ''}</p>
      <ul class="list">${s.entries.filter((e) => e.sets.length).map((e) => `<li><span>${EX[e.ex].name}${e.pain && !R.isKnee(e.ex) ? `<br><small>Pain ${e.pain}/10</small>` : ''}</span><span>${setsLine(e.sets, e.ex)}</span></li>`).join('')}
      ${s.cardio ? `<li><span>${esc(s.cardio.type)}</span><span>${s.cardio.min} min</span></li>` : ''}
      ${level ? `<li><span>Knee</span><span class="level ${level}">${level[0].toUpperCase() + level.slice(1)}: ${R.kneeDuring(s) ?? '–'} during${s.kneeMorning != null ? `, ${s.kneeMorning} next morning` : ''}</span></li>` : ''}</ul>
      ${s.note ? `<p>${esc(s.note)}</p>` : ''}
      <div class="row"><button data-do="edit" data-id="${id}">Edit</button><button class="danger" data-do="del-ask" data-id="${id}">Delete</button></div><button class="main" data-do="sheet-close">Close</button>`;
  },
  del: ({ id }) => { const s = state.sessions.find((x) => x.id === id); return `<h2>Delete this workout?</h2><p>${LABEL[s.type]} on ${longDate(s.date)}. This can’t be undone.</p><button class="danger" data-do="del" data-id="${id}">Delete</button><button data-do="sheet-close">Keep it</button>`; },
  add: ({ date }) => `<h2>${longDate(date)}</h2><p>Add a workout you did that day:</p>${WORKOUTS.map((t) => `<button class="opt" data-do="add-past" data-date="${date}" data-type="${t}">${LABEL[t]}</button>`).join('')}<button class="text" data-do="sheet-close">Cancel</button>`,
  weigh: () => `<h2>Weigh in</h2><label>Date<input type="date" id="w-date" value="${today()}" max="${today()}"></label><div class="row"><label>Weight, kg<input id="w-kg" inputmode="decimal" autocomplete="off"></label><label>Waist, cm<input id="w-waist" inputmode="decimal" autocomplete="off" placeholder="Optional"></label></div><button class="main" data-do="weigh-save">Save</button><button class="text" data-do="sheet-close">Cancel</button>`,
  block: () => `<h2>24 sessions done</h2><p>Keep your main lifts if they’re still moving. The smaller exercises are the ones worth changing.</p><button class="main" data-do="block-swap">Choose new versions</button><button data-do="block-keep">Keep everything the same</button>`,
  erase: () => `<h2>Erase everything?</h2><p>Every workout, weigh-in and setting on this phone will be deleted. This can’t be undone. Back up first if you might want it back.</p><button class="danger" data-do="erase">Erase everything</button><button class="main" data-do="sheet-close">Keep my log</button>`,
  restore: ({ data }) => `<h2>Restore this backup?</h2><p>It holds ${plural(data.sessions.length, 'workout')} and ${plural(data.body.length, 'weigh-in')}. It replaces the ${plural(state.sessions.length, 'workout')} on this phone.</p><button class="main" data-do="restore">Restore</button><button data-do="sheet-close">Cancel</button>`,
};
const openSheet = (name, data = {}) => { $('toast').classList.remove('show'); ui.sheet = { name, ...data }; renderSheet(); };
function renderSheet() {
  const s = ui.sheet;
  $('sheet').innerHTML = s ? `<div class="shade" data-do="shade"><div class="sheet" role="dialog" aria-modal="true">${sheets[s.name](s)}</div></div>` : '';
  document.body.style.overflow = s ? 'hidden' : '';
}

/* ---------- drawing ---------- */
const ICONS = {
  today: '<path d="M4 12h16M7 7v10M17 7v10M3.5 9.5v5M20.5 9.5v5"/>', history: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  progress: '<path d="M4 19h16M5 15l5-5 4 3 6-7"/>', settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
let drawn = null;
function render() {
  const y = scrollY, view = !state.ready ? 'setup' : ui.view === 'workout' && !state.active ? (ui.view = 'today') : ui.view;
  $('app').innerHTML = { setup: viewSetup, today: viewToday, workout: viewWorkout, history: viewHistory, progress: viewProgress, settings: viewSettings }[view]();
  const tabs = $('tabs');
  tabs.hidden = view === 'workout' || view === 'setup';
  tabs.innerHTML = `<div>${Object.keys(ICONS).map((k) => `<button data-do="tab" data-v="${k}" ${k === view ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>`;
  renderSheet();
  if (view === 'progress') drawCharts();
  scrollTo(0, view === drawn ? y : 0);
  drawn = view;
  if (ui.jump) { ui.jump = false; const o = $(`ex-${ui.open}`); if (o) scrollTo(0, Math.max(0, o.getBoundingClientRect().top + scrollY - (document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0))); }
  tick(); wake();
}

/* ---------- rest timer, clock, screen, sound ---------- */
let rung = 0;
function tick() {
  const a = state.active, bar = $('rest');
  if (live(a) && a.restEnd && Date.now() >= a.restEnd && rung !== a.restEnd) {
    rung = a.restEnd;
    if (Date.now() - a.restEnd < 3000) sound.due(a.restEnd);
  }
  const show = ui.view === 'workout' && live(a) && a.restEnd && Date.now() < a.restEnd + 6e4;
  bar.hidden = !show;
  if (ui.view === 'workout' && live(a) && $('clock')) $('clock').textContent = clockText(a);
  if (!show) return;
  const left = Math.ceil((a.restEnd - Date.now()) / 1000), over = left <= 0;
  if (!bar.firstChild || bar.dataset.end !== String(a.restEnd)) {
    bar.dataset.end = a.restEnd;
    bar.innerHTML = `<i></i><div><span class="num"></span><p></p><button data-do="rest-more">+30 s</button><button data-do="rest-skip">Skip</button></div>`;
  }
  bar.classList.toggle('over', over);
  bar.querySelector('.num').textContent = over ? 'Go' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  bar.querySelector('i').style.transform = `scaleX(${Math.min(1, Math.max(0, left / a.restTotal))})`;
  const e = upNext(a);
  bar.querySelector('p').textContent = e ? `Next: ${EX[e.ex].name}, set ${e.sets.length + 1}` : 'Rest';
  bar.querySelectorAll('button')[1].textContent = over ? 'Close' : 'Skip';
}
setInterval(() => state && tick(), 250);
function upNext(a) {
  const open = typeof ui.open === 'number' ? a.entries[ui.open] : null;
  return open && !complete(open) ? open : a.entries.find((e) => !complete(e)) ?? null;
}
// Runs after every tap, because phones only let a tap start sound.
function syncRest() {
  const a = state.active;
  if (!live(a) || !a.restEnd) { sound.stop(); return; }
  if (a.restEnd <= Date.now()) return;
  const e = upNext(a);
  sound.rest({
    end: a.restEnd, lock: state.settings.lockTimer, chime: state.settings.sound, album: LABEL[a.type],
    title: e ? `Rest, then set ${e.sets.length + 1} of ${Math.max(e.target.sets, e.sets.length + 1)}` : 'Rest',
    next: e ? `${EX[e.ex].name}${e.kg != null ? `, ${kgText(e.kg)}` : ''}` : LABEL[a.type],
  });
}
function skipRest() { if (state.active) { state.active.restEnd = null; persist(); } sound.stop(); tick(); }
sound.controls({ skip: skipRest, resume: syncRest });
let lockP = null;
async function wake() {
  const want = ui.view === 'workout' && live(state.active) && document.visibilityState === 'visible';
  try {
    if (want && !lockP) { lockP = navigator.wakeLock?.request('screen') ?? null; const l = await lockP; l?.addEventListener('release', () => { lockP = null; }); }
    else if (!want && lockP) { const l = await lockP; lockP = null; l?.release(); }
  } catch { lockP = null; }
}
let seen = today();
document.addEventListener('visibilitychange', () => {
  if (!state) return;
  if (document.visibilityState !== 'visible') { keepNote(); if (state.active) persist(); return; }
  // Redraw only for a new day, and never over something half typed.
  if (seen !== today() && state.ready && !ui.sheet && !document.activeElement?.matches('input, textarea')) { seen = today(); render(); }
  else { tick(); wake(); }
  if (sound.cutOff()) { sound.again(); syncRest(); }
  checkUpdate();
});

/* ---------- workout actions ---------- */
function begin(type, mode, date = today(), past = false) {
  const now = Date.now(), view = before(date);
  state.active = { id: `w${now.toString(36)}`, date, type, mode, start: past ? null : now, last: now, past, warm: false, entries: R.buildEntries(view, type, mode, date), cardio: null, feel: null, note: '', kneeMorning: null, restEnd: null };
  ui.view = 'workout'; ui.pick = null; ui.sheet = null;
  if (past) openNext(); else ui.open = 'warm';
  drawn = null; commit();
}
function edit(id) {
  const s = state.sessions.find((x) => x.id === id);
  state.active = structuredClone({ ...s, past: true, editing: true, last: Date.now(), entries: s.entries.map((e) => ({ ...e, kg: e.sets.at(-1)?.kg ?? e.target.kg, rest: 0, why: '', last: null, skipped: !e.sets.length })) });
  ui.view = 'workout'; ui.open = null; ui.sheet = null; drawn = null; commit();
}
function finishSave() {
  const a = state.active, n = $('note');
  if (n) a.note = n.value.trim();
  if (!setsDone(a)) { openSheet('discard'); return; }
  const now = Date.now(), recent = now - a.last < 20 * 6e4;
  const session = {
    id: a.id, date: a.date, type: a.type, mode: a.mode, start: a.start, end: a.past ? (a.end ?? null) : recent ? now : a.last,
    cardio: a.cardio, feel: a.feel, note: a.note, kneeMorning: a.kneeMorning ?? null, morningSkipped: !!a.morningSkipped,
    entries: a.entries.map(({ slot, ex, sets, pain, adj, stopped, target }) => ({ slot, ex, sets, pain, adj, stopped: !!stopped, target })),
  };
  state.sessions = state.sessions.filter((s) => s.id !== a.id).concat(session);
  state.active = null;
  const wasPast = a.past;
  ui.view = wasPast ? 'history' : 'today'; ui.open = null; ui.sheet = wasPast ? null : { name: 'summary', id: session.id };
  if (wasPast) { ui.month = a.date.slice(0, 7); toast('Saved'); }
  commit();
}
const entryOf = (d) => state.active.entries[+d.i];
function touch() { state.active.last = Date.now(); }

const actions = {
  tab: (d) => { ui.view = d.v; ui.sheet = null; ui.month = null; render(); },
  pick: () => openSheet('pick'),
  'pick-type': (d) => { ui.pick = d.type; ui.sheet = null; render(); },
  start: (d) => begin(d.type, d.mode),
  nottoday: () => openSheet('nottoday'),
  'home-done': () => { const t = today(); if (!state.home.includes(t)) state.home.push(t); ui.sheet = null; commit(); toast('Nice. That’s logged.'); },
  resume: () => { ui.view = 'workout'; openNext(); if (!state.active.past && !state.active.warm && !setsDone(state.active)) ui.open = 'warm'; render(); },
  close: () => { if (state.active.past) { openSheet('discard'); return; } ui.view = 'today'; render(); },
  'ask-discard': () => openSheet('discard'),
  discard: () => { const p = state.active.past; state.active = null; ui.sheet = null; ui.view = p ? 'history' : 'today'; commit(); },
  open: (d) => { ui.open = d.i === 'warm' || d.i === 'cardio' ? d.i : +d.i; ui.jump = true; if (typeof ui.open === 'number') delete entryOf(d).skipped; render(); },
  warm: () => { state.active.warm = true; touch(); openNext(); commit(); },
  next: () => { openNext(); render(); },
  kg: (d) => { const e = entryOf(d), st = R.plateStep(state, e.ex); e.kg = Math.max(0, Math.round(((e.kg ?? 0) + st * +d.by) * 100) / 100); commit(); },
  log: (d) => {
    if (Date.now() - lastLog < 1200) return; // a double tap must not log two sets
    const e = entryOf(d), a = state.active;
    if (EX[e.ex].load !== 'body' && !(e.kg > 0)) { toast('Set the weight first.'); $(`kg-${d.i}`)?.focus(); return; }
    lastLog = Date.now();
    e.sets.push({ kg: EX[e.ex].load === 'body' ? null : e.kg, reps: +d.n, t: Date.now() });
    delete e.more; touch();
    const done = e.sets.length >= e.target.sets;
    if (done && !(R.isKnee(e.ex) && e.pain == null)) openNext();
    if (live(a)) { a.restTotal = e.rest; a.restEnd = a.entries.every(complete) ? null : Date.now() + e.rest * 1000; }
    commit();
  },
  more: (d) => { entryOf(d).more = true; render(); },
  skip: (d) => { entryOf(d).skipped = true; openNext(); commit(); },
  'edit-set': (d) => openSheet('set', { i: +d.i, k: +d.k }),
  'set-by': (d) => {
    const e = state.active.entries[ui.sheet.i], s = e.sets[ui.sheet.k];
    const st = d.f === 'kg' ? R.plateStep(state, e.ex) : EX[e.ex].secs ? 5 : 1;
    s[d.f] = Math.max(d.f === 'kg' ? 0 : 1, Math.round(((s[d.f] ?? 0) + st * +d.by) * 100) / 100); commit();
  },
  'set-del': () => { state.active.entries[ui.sheet.i].sets.splice(ui.sheet.k, 1); ui.sheet = null; commit(); },
  swap: (d) => openSheet('swap', { i: +d.i }),
  'swap-keep': (d) => { ui.sheet.keep = d.v; renderSheet(); },
  'swap-do': (d) => {
    const a = state.active, old = entryOf(d), sl = R.allSlots().find((x) => x.id === old.slot) ?? { id: old.slot, sets: old.target.sets, lo: old.target.lo, hi: old.target.hi, rest: old.rest };
    if (ui.sheet.keep === 'always' && R.allSlots().includes(sl)) state.swaps[sl.id] = d.ex;
    a.entries[+d.i] = R.makeEntry(before(a.date, a.id), sl, d.ex, a.date, a.mode);
    ui.sheet = null; commit();
  },
  'swap-slot': (d) => openSheet('slot', { slot: d.slot }),
  'slot-do': (d) => { const sl = R.allSlots().find((x) => x.id === d.slot); if (sl.ex === d.ex) delete state.swaps[d.slot]; else state.swaps[d.slot] = d.ex; ui.sheet = null; commit(); toast(`Changed to ${EX[d.ex].name.toLowerCase()}`); },
  hurt: (d) => openSheet('hurt', { i: +d.i }),
  'hurt-set': (d) => { state.active.entries[ui.sheet.i].pain = +d.n; ui.sheet = null; commit(); if (+d.n >= 5) toast('Stop this one if it’s sharp. Skip or swap it.'); },
  knee: (d) => {
    const e = entryOf(d); e.pain = +d.n; touch();
    if (R.kneeLevel(e.pain, null) === 'red') { state.active = R.stopKnee(before(state.active.date, state.active.id), state.active); openNext(); toast('Knee exercises stopped. Hip work instead.'); }
    else if (e.stopped) { state.active = R.resumeKnee(state.active); toast('Knee exercises are back on.'); }
    else if (complete(e)) openNext();
    commit();
  },
  'finish-knee': (d) => { const e = state.active.entries.find((x) => R.isKnee(x.ex) && x.sets.length); keepNote(); e.pain = +d.n; commit(); },
  'cardio-type': (d) => { const a = state.active; a.cardioDraft = { min: 10, ...a.cardioDraft, type: d.v }; commit(); },
  'cardio-min': (d) => { const a = state.active, c = { type: CARDIO[0], min: 10, ...a.cardioDraft }; c.min = Math.max(1, c.min + +d.by); a.cardioDraft = c; commit(); },
  'cardio-save': () => { const a = state.active; a.cardio = { type: CARDIO[0], min: 10, ...a.cardioDraft }; delete a.cardioSkipped; a.restEnd = null; touch(); openNext(); commit(); },
  'cardio-skip': () => { state.active.cardioSkipped = true; state.active.cardio = null; openNext(); commit(); },
  'rest-more': () => { const a = state.active; a.restEnd = Math.max(a.restEnd, Date.now()) + 3e4; a.restTotal = Math.max(a.restTotal, (a.restEnd - Date.now()) / 1000); persist(); tick(); },
  'rest-skip': skipRest,
  finish: () => { if (setsDone(state.active)) openSheet('finish'); else openSheet('discard'); },
  feel: (d) => { keepNote(); state.active.feel = d.v; persist(); renderSheet(); },
  save: finishSave,
  'squat-yes': () => { state.swaps.legs1 = 'squat'; ui.sheet = null; commit(); toast('Back squat is in, starting at 60 kg.'); },
  'squat-no': () => { state.knee.noSquatOffer = true; commit(); },
  month: (d) => { const [y, m] = (ui.month ?? today().slice(0, 7)).split('-').map(Number); ui.month = R.ymd(new Date(y, m - 1 + +d.by, 1)).slice(0, 7); render(); },
  day: (d) => { const s = R.sorted(state).filter((x) => x.date === d.date); if (s.length) openSheet('session', { id: s[0].id }); else if (state.active) toast('Finish the open workout first.'); else openSheet('add', { date: d.date }); },
  session: (d) => openSheet('session', { id: d.id }),
  edit: (d) => { if (state.active) { toast('Finish the open workout first.'); return; } edit(d.id); },
  'del-ask': (d) => openSheet('del', { id: d.id }),
  del: (d) => { state.sessions = state.sessions.filter((s) => s.id !== d.id); ui.sheet = null; commit(); toast('Deleted'); },
  'add-past': (d) => begin(d.type, 'full', d.date, d.date !== today()),
  weigh: () => { openSheet('weigh'); $('w-kg').focus(); },
  'weigh-save': () => {
    const date = $('w-date').value, kg = number($('w-kg').value), waist = number($('w-waist').value);
    if (!date || (kg == null && waist == null)) return toast('Type your weight or waist.');
    if ((kg != null && (kg < 30 || kg > 250)) || (waist != null && (waist < 40 || waist > 200))) return toast('That number looks off. Check it?');
    const old = state.body.find((b) => b.date === date) ?? { date, kg: null, waist: null };
    state.body = state.body.filter((b) => b.date !== date).concat({ date, kg: kg ?? old.kg, waist: waist ?? old.waist });
    ui.sheet = null; commit(); toast('Saved');
  },
  'body-del': (d) => { state.body = state.body.map((b) => (b.date === d.date ? { ...b, [d.key]: null } : b)).filter((b) => b.kg != null || b.waist != null); commit(); },
  morning: (d) => { const s = R.morningDue(state, today()); s.kneeMorning = +d.n; commit(); const l = R.kneeLevel(R.kneeDuring(s), +d.n); toast({ green: 'Green. Good.', yellow: 'Yellow: same weight next time, less depth.', red: 'Red: next Legs day will be 20% lighter.' }[l]); },
  'morning-skip': () => { R.morningDue(state, today()).morningSkipped = true; commit(); },
  'lock-ask': () => openSheet('lock'),
  lock: () => { state.knee.locked = true; if (state.active && !state.active.past) { state.active = R.stopKnee(before(state.active.date, state.active.id), state.active); if (ui.view === 'workout') openNext(); } ui.sheet = null; commit(); toast('Knee exercises are off. Please get it checked.'); },
  'unlock-ask': () => openSheet('unlock'),
  unlock: () => { state.knee.locked = false; ui.sheet = null; commit(); },
  'ramadan-yes': () => { state.settings.ramadan.on = true; commit(); },
  'ramadan-no': () => { state.settings.ramadan.on = false; commit(); },
  toggle: (d) => { const s = state.settings; if (d.key === 'ramadan') s.ramadan.on = !(s.ramadan.on === true); else s[d.key] = !s[d.key]; commit(); },
  choose: (d) => { state.settings[d.key] = +d.v; commit(); },
  block: () => openSheet('block'),
  'block-swap': () => { state.blockStart = today(); ui.view = 'settings'; ui.sheet = null; commit(); $('exercises').scrollIntoView(); },
  'block-keep': () => { state.blockStart = today(); ui.sheet = null; commit(); },
  export: async () => { const r = await exportFile(state, today()); if (r === 'cancelled') return; state.lastExport = today(); commit(); toast('Backup saved'); },
  import: () => {
    const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.hidden = true; document.body.append(f);
    f.oncancel = () => f.remove();
    f.onchange = async () => { f.remove(); try { openSheet('restore', { data: R.readBackup(await f.files[0].text()) }); } catch { toast('That file isn’t a backup from this app.'); } };
    f.click();
  },
  restore: () => { const rev = state.rev; state = { ...ui.sheet.data, rev, active: null }; ui.sheet = null; ui.view = 'today'; commit(); toast('Backup restored'); },
  'erase-ask': () => openSheet('erase'),
  erase: () => { const rev = state.rev; state = { ...R.blankState(), rev }; ui.sheet = null; ui.view = 'today'; commit(); },
  setup: () => {
    for (const ex of ['bench', 'pulldown', 'boxSquat']) { const n = number($(`s-${ex}`).value); if (n > 0) state.starts[ex] = n; }
    const kg = number($('s-body').value); if (kg >= 30 && kg <= 250) state.body.push({ date: today(), kg, waist: null });
    state.ready = true; navigator.storage?.persist?.().catch(() => {}); commit();
  },
  'in-browser': () => { ui.inBrowser = true; render(); },
  update: () => { navigator.serviceWorker.getRegistration().then((r) => (r?.waiting ? r.waiting.postMessage('go') : location.reload())); },
  'update-check': async () => { await checkUpdate(true); if (!ui.update) toast('Checking. If there is an update, it shows up here.'); },
  'sound-test': () => { sound.test(state.settings.lockTimer).then(() => toast('You should hear two soft notes.'), (e) => toast(`Your phone blocked the sound (${e.name}).`)); },
  'sheet-close': () => { if (ui.sheet?.name === 'finish') { keepNote(); persist(); } ui.sheet = null; render(); },
};
function keepNote() { const n = $('note'); if (n && state.active) state.active.note = n.value; }

const changes = {
  kg: (v, d) => { const n = number(v), e = entryOf(d); if (n != null && n >= 0 && n <= 500) { e.kg = n; markGoal(e); persist(); } },
  cmin: (v) => { const n = number(v); if (n >= 1 && n <= 180) { state.active.cardioDraft = { type: CARDIO[0], ...state.active.cardioDraft, min: Math.round(n) }; persist(); } },
  note: (v) => { if (state.active) { state.active.note = v; persist(); } },
  lift: (v) => { ui.lift = v; render(); },
  'ram-start': (v) => { if (v) { state.settings.ramadan.start = v; commit(); } },
  'ram-end': (v) => { if (v) { state.settings.ramadan.end = v; commit(); } },
  'set-kg': (v) => { const n = number(v); if (n != null && n >= 0 && n <= 500) { state.active.entries[ui.sheet.i].sets[ui.sheet.k].kg = n; persist(); } },
  'set-reps': (v) => { const n = number(v); if (n >= 1 && n <= 600) { state.active.entries[ui.sheet.i].sets[ui.sheet.k].reps = Math.round(n); persist(); } },
};

document.addEventListener('click', (ev) => {
  if (!state) return;
  const b = ev.target.closest('[data-do]'), act = b?.dataset.do;
  if (act === 'shade') { if (ev.target === b) actions['sheet-close'](); }
  else if (b) actions[act]?.(b.dataset);
  if (act !== 'sound-test') syncRest();
});
// Text boxes count as you type. Waiting for "change" loses the number when the next tap is a rep button.
document.addEventListener('input', (ev) => { const k = ev.target.dataset?.change; if (k && ev.target.matches('input:not([type=date]), textarea')) changes[k](ev.target.value, ev.target.dataset); });
document.addEventListener('change', (ev) => { const k = ev.target.dataset?.change; if (k && ev.target.matches('select, input[type=date]')) changes[k](ev.target.value, ev.target.dataset); });
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && ui.sheet) actions['sheet-close']();
  if (ev.key === 'Enter' && ev.target.matches('input')) ev.target.blur();
});
let width = innerWidth;
addEventListener('resize', () => { if (state && innerWidth !== width) { width = innerWidth; if (ui.view === 'progress') drawCharts(); } });

/* ---------- start ---------- */
state = await load();
if (live(state.active) && Date.now() - state.active.last < 3 * 36e5) {
  ui.view = 'workout'; openNext();
  if (!state.active.warm && !setsDone(state.active)) ui.open = 'warm';
}
render();
onOtherTab((s) => { if (s.rev > state.rev) { state = s; render(); } });

let reg = null, checked = Date.now();
async function checkUpdate(force) {
  if (!reg || (!force && Date.now() - checked < 36e5)) return;
  checked = Date.now();
  await reg.update().catch(() => {});
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  reg = await navigator.serviceWorker.register('./sw.js').catch(() => null);
  const offer = () => {
    ui.update = true;
    if (ui.view === 'workout' || ui.sheet || !state.ready) return; // never in the middle of something
    render(); toast('A new version is ready.', 'update', 'Update');
  };
  if (reg?.waiting && navigator.serviceWorker.controller) offer();
  reg?.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(); }); });
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
}
