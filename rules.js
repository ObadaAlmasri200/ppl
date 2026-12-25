// Every training decision lives here as plain functions of the saved data.
// Nothing here touches the screen or storage, so tests can run it directly.
import { EX, PLAN, WORKOUTS, KNEE_ALT } from './plan.js';

/* ---------- dates: always local 'YYYY-MM-DD' strings ---------- */
export const ymd = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const addDays = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (s) => new Date(utc(s)).getUTCDay(); // 0 is Sunday
export const weekStart = (s) => addDays(s, -weekday(s));

/* ---------- saved data ---------- */
export function blankState() {
  return {
    v: 1, rev: 0, ready: false,
    settings: { goal: 3, cutting: true, dbStep: 2.5, sound: true, lockTimer: true, ramadan: { on: null, start: '2027-02-08', end: '2027-03-09' } },
    starts: {}, swaps: {}, sessions: [], body: [], home: [],
    knee: { locked: false }, blockStart: null, lastExport: null, active: null,
  };
}

export const sorted = (state) =>
  [...state.sessions].sort((a, b) => a.date.localeCompare(b.date) || (a.start || 0) - (b.start || 0));

/* ---------- queue ---------- */
export function nextType(state) {
  const last = sorted(state).at(-1);
  return last ? WORKOUTS[(WORKOUTS.indexOf(last.type) + 1) % WORKOUTS.length] : WORKOUTS[0];
}

/* ---------- weights ---------- */
export const plateStep = (state, ex) => (EX[ex].load === 'dumbbell' ? state.settings.dbStep : 2.5);
export const addStep = (state, ex) =>
  EX[ex].step ?? (EX[ex].load === 'dumbbell' ? state.settings.dbStep : EX[ex].kind === 'lower' ? 5 : 2.5);
export function roundKg(state, ex, kg) {
  const step = plateStep(state, ex);
  const min = EX[ex].min ?? (EX[ex].load === 'barbell' ? 20 : step);
  return Math.max(min, Math.round(kg / step + 1e-9) * step);
}

/* ---------- history of one exercise ---------- */
export function history(state, ex) {
  const out = [];
  for (const session of sorted(state))
    for (const entry of session.entries)
      if (entry.ex === ex && entry.sets.length) out.push({ session, entry });
  return out;
}
export const workKg = (entry) => entry.sets.reduce((m, s) => Math.max(m, s.kg || 0), 0);
export const e1rm = (entry) => entry.sets.reduce((m, s) => Math.max(m, (s.kg || 0) * (1 + s.reps / 30)), 0);
const topReps = (entry) => Math.max(...entry.sets.map((s) => s.reps));
const avgReps = (entry) => {
  const w = workKg(entry);
  const at = entry.sets.filter((s) => (s.kg || 0) >= w);
  return at.reduce((n, s) => n + s.reps, 0) / at.length;
};
export const hitTop = (entry) =>
  entry.sets.length >= entry.target.sets &&
  entry.sets.every((s) => (s.kg || 0) >= workKg(entry) && s.reps >= entry.target.hi);
const inRange = (entry) =>
  entry.sets.length >= entry.target.sets && entry.sets.every((s) => s.reps >= entry.target.lo);

/* ---------- breaks ---------- */
export const gapLevel = (days) =>
  days >= 28 ? { level: 3, factor: 0.7, maxSets: 2 }
    : days >= 14 ? { level: 2, factor: 0.8, maxSets: 2 }
      : days >= 7 ? { level: 1, factor: 0.9, maxSets: 9 }
        : { level: 0, factor: 1, maxSets: 9 };

// Longest break between gym visits since this exercise was last done. Measured this way,
// Pull and Legs still get their lighter day when Push was the first workout back.
export function gapFor(state, ex, today) {
  const dates = sorted(state).map((s) => s.date).filter((d) => d <= today);
  const hist = history(state, ex).filter((h) => h.session.date <= today);
  const from = hist.length ? hist.at(-1).session.date : dates.at(-1);
  if (!from) return 0;
  const line = [...dates.filter((d) => d >= from), today];
  let max = 0;
  for (let i = 1; i < line.length; i++) max = Math.max(max, diffDays(line[i - 1], line[i]));
  return max;
}

/* ---------- Ramadan ---------- */
export const inRamadan = (state, today) => {
  const r = state.settings.ramadan;
  return r.on === true && today >= r.start && today <= r.end;
};
export const offerRamadan = (state, today) => {
  const r = state.settings.ramadan;
  return r.on === null && diffDays(today, r.start) <= 3 && today <= r.end;
};

/* ---------- knee ---------- */
export const isKnee = (ex) => EX[ex].move === 'knee';
export function kneeLevel(during, morning) {
  if (during == null && morning == null) return null;
  const d = during ?? 0, m = morning ?? 0;
  if (Math.max(d, m) >= 5 || (during != null && morning != null && m - d >= 2)) return 'red';
  return Math.max(d, m) >= 3 ? 'yellow' : 'green';
}
export function kneeDuring(session) {
  const scores = session.entries.filter((e) => isKnee(e.ex) && e.pain != null).map((e) => e.pain);
  return scores.length ? Math.max(...scores) : null;
}
export function kneeState(state) {
  let stage = 1, greens = 0, reds = 0, last = null;
  for (const s of sorted(state)) {
    const level = kneeLevel(kneeDuring(s), s.kneeMorning);
    const trained = s.entries.some((e) => isKnee(e.ex) && (e.sets.length || e.pain != null));
    if (!trained) continue;
    last = level;
    if (level === 'green') { greens++; reds = 0; if (greens >= 4) stage = 2; }
    else if (level === 'yellow') { reds = 0; if (stage === 1) greens = 0; }
    else if (level === 'red') { reds++; greens = 0; stage = 1; }
  }
  return { stage, greens, reds, last, locked: !!state.knee.locked, doctor: !!state.knee.locked || reds >= 2 };
}
export function offerFullSquat(state) {
  if (slotEx(state, PLAN.legs[0]) !== 'boxSquat' || state.knee.locked || state.knee.noSquatOffer) return false;
  const last = history(state, 'boxSquat').at(-1);
  const k = kneeState(state);
  return !!last && k.stage >= 2 && k.last === 'green' && workKg(last.entry) >= 60;
}
// The last leg session still waiting for its next-morning score.
export function morningDue(state, today) {
  const s = sorted(state).filter((x) => kneeDuring(x) != null).at(-1);
  if (!s || s.kneeMorning != null || s.morningSkipped) return null;
  const d = diffDays(s.date, today);
  return d >= 1 && d <= 3 ? s : null;
}

/* ---------- stalls and pain ---------- */
const blockHistory = (state, ex) =>
  history(state, ex).filter((h) => !state.blockStart || h.session.date >= state.blockStart).map((h) => h.entry);

export function stall(state, ex) {
  const all = blockHistory(state, ex).filter((e) => e.adj !== 'ramadan');
  const resetAt = all.findLastIndex((e) => ['gap', 'stall', 'knee'].includes(e.adj));
  const run = resetAt >= 0 ? all.slice(resetAt) : all;
  if (run.length < 4 || hitTop(run.at(-1))) return null;
  const base = run.at(-4), recent = run.slice(-3);
  let stuck;
  if (state.settings.cutting) {
    const power = EX[ex].load === 'body' ? topReps : e1rm;
    stuck = Math.max(...recent.map(power)) < 0.95 * power(base);
  } else {
    stuck = !recent.some((e) => workKg(e) > workKg(base) || (workKg(e) === workKg(base) && avgReps(e) > avgReps(base)));
  }
  if (!stuck) return null;
  return EX[ex].load === 'body' || all.some((e) => e.adj === 'stall') ? 'swap' : 'deload';
}
export const painful = (state, ex) =>
  history(state, ex).slice(-4).filter((h) => h.entry.pain >= 3).length >= 2;

export function swapReason(state, ex) {
  if (painful(state, ex)) return 'It hurt twice recently. Swap it for something that feels fine.';
  if (stall(state, ex) === 'swap') return 'You’ve been stuck here twice. Time for a new version.';
  return null;
}

/* ---------- today's target for one exercise ---------- */
export function prescribe(state, slot, ex, today, mode = 'full') {
  const def = EX[ex];
  const [lo, hi] = def.range ?? [slot.lo, slot.hi];
  const ramadan = inRamadan(state, today);
  const gap = gapLevel(gapFor(state, ex, today));
  const sets = Math.min(slot.sets, mode === 'short' || ramadan ? 2 : 9, gap.maxSets);
  const out = { sets, lo, hi, rest: slot.rest, kg: null, adj: null, why: '', calibrate: false, last: null };
  const hist = history(state, ex);
  const body = def.load === 'body';

  if (!hist.length) {
    if (body) return { ...out, why: 'First time. Find a number you can do cleanly.' };
    const start = state.starts[ex] ?? def.start ?? null;
    if (start != null) return { ...out, kg: start, why: 'Your starting weight.' };
    return { ...out, calibrate: true, why: 'First time: pick a weight you could lift about 12 times, and stop at 10.' };
  }

  const last = hist.at(-1).entry;
  const w = workKg(last);
  out.last = last;
  const set = (kg, adj, why) => ({ ...out, kg: body ? null : roundKg(state, ex, kg), adj, why });
  const same = (adj, why) => ({ ...out, kg: body ? null : w, adj, why });
  const pct = Math.round((1 - gap.factor) * 100);

  if (isKnee(ex)) {
    const k = kneeState(state);
    if (k.last === 'red') return set(w * Math.min(0.8, gap.factor), 'knee', 'Your knee was red last time, so this is lighter.');
    if (gap.level) return set(w * gap.factor, 'gap', `${pct}% lighter after your break.`);
    if (k.last === 'yellow') return same('knee', 'Knee was yellow: same weight, less depth.');
    if (k.last == null) return same(null, 'No knee score last time, so the weight stays.');
    if (ramadan) return same('ramadan', 'Ramadan: same weight, no pressure.');
    if (ex === 'boxSquat' || ex === 'squat') {
      if (k.stage === 1) return same(null, `Holding here: ${Math.min(k.greens, 4)} of 4 green Legs days in a row.`);
      if (!inRange(last)) return same(null, 'Get every set into the rep range first.');
      const up = set(w + 5, null, 'Knee is green: 5 kg more.');
      if (up.kg >= 80) up.why += ' Get your knee checked once before 80 kg.';
      return up;
    }
  } else {
    if (gap.level) return set(w * gap.factor, 'gap', body ? 'Take it easy after your break.' : `${pct}% lighter after your break.`);
    if (ramadan) return same('ramadan', 'Ramadan: same weight, no pressure.');
    const st = stall(state, ex);
    if (st === 'deload') return set(w * 0.9, 'stall', 'Stuck for 3 sessions: 10% lighter, then build back up.');
  }

  if (hitTop(last)) {
    if (body) return same(null, 'Top of the range. Slow each rep down.');
    const step = addStep(state, ex);
    return set(w + step, null, `You hit every rep: ${step} kg more.`);
  }
  return same(null, state.settings.cutting ? 'Match last time. One more rep is a bonus.' : 'Same weight. Aim for one more rep.');
}

/* ---------- building a workout ---------- */
export const slotEx = (state, slot) => (EX[state.swaps[slot.id]] ? state.swaps[slot.id] : slot.ex);

export function makeEntry(state, slot, ex, today, mode) {
  const p = prescribe(state, slot, ex, today, mode);
  return {
    slot: slot.id, ex, sets: [], pain: null, adj: p.adj, why: p.why, calibrate: p.calibrate, kg: p.kg, rest: p.rest,
    target: { sets: p.sets, lo: p.lo, hi: p.hi, kg: p.kg },
    last: p.last ? p.last.sets.map((s) => ({ kg: s.kg, reps: s.reps })) : null,
  };
}

export function buildEntries(state, type, mode, today) {
  let slots = PLAN[type].map((slot) => ({ slot, ex: slotEx(state, slot) }));
  if (state.knee.locked && slots.some((s) => isKnee(s.ex))) {
    const at = slots.findIndex((s) => isKnee(s.ex));
    slots = slots.filter((s) => !isKnee(s.ex));
    if (!slots.some((s) => s.ex === KNEE_ALT.ex)) slots.splice(at, 0, { slot: KNEE_ALT, ex: KNEE_ALT.ex });
  }
  if (mode === 'short') slots = slots.slice(0, 3);
  return slots.map(({ slot, ex }) => makeEntry(state, slot, ex, today, mode));
}

// Red score or a warning sign mid-workout: drop what's left of the knee work, add hip work.
export function stopKnee(state, active) {
  const entries = active.entries.map((e) =>
    isKnee(e.ex) && e.sets.length < e.target.sets ? { ...e, stopped: true } : e);
  if (!entries.some((e) => e.ex === KNEE_ALT.ex || e.slot === KNEE_ALT.id)) {
    const at = entries.findIndex((e) => e.stopped);
    if (at >= 0) entries.splice(at + 1, 0, makeEntry(state, KNEE_ALT, KNEE_ALT.ex, active.date, active.mode));
  }
  return { ...active, entries };
}

// The knee was re-scored below red: put everything back, unless the hip work already started.
export function resumeKnee(active) {
  return { ...active, entries: active.entries.filter((e) => e.slot !== KNEE_ALT.id || e.sets.length).map(({ stopped, ...e }) => e) };
}

export function swapOptions(state, ex, used = []) {
  return Object.keys(EX).filter((id) => id !== ex && EX[id].move === EX[ex].move && !EX[id].hidden && !used.includes(id));
}

export const allSlots = () => WORKOUTS.flatMap((t) => PLAN[t]);

/* ---------- weeks, blocks, reminders ---------- */
export function week(state, today) {
  const start = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return { date, sessions: sorted(state).filter((s) => s.date === date), home: state.home.includes(date) };
  });
  return { days, count: days.reduce((n, d) => n + d.sessions.length, 0) };
}

export function blockCount(state) {
  const list = sorted(state).filter((s) => !state.blockStart || s.date >= state.blockStart);
  let n = 0;
  list.forEach((s, i) => { n = i && diffDays(list[i - 1].date, s.date) >= 28 ? 1 : n + 1; });
  return n;
}

export function backupDue(state, today) {
  if (!state.sessions.length) return false;
  const first = state.lastExport ?? sorted(state)[0].date;
  const newer = state.sessions.filter((s) => !state.lastExport || s.date >= state.lastExport).length;
  return newer >= 3 && diffDays(first, today) >= 14;
}

// One suggestion at a time, most useful first.
export function suggestion(state, today) {
  const w = week(state, today);
  const last = sorted(state).at(-1);
  const gap = last ? gapLevel(diffDays(last.date, today)) : { level: 0 };
  const day = weekday(today);
  if (backupDue(state, today)) return { id: 'backup', text: 'Two weeks since your last backup. It takes ten seconds.', action: 'export', label: 'Back up now' };
  if (blockCount(state) >= 24) return { id: 'block', text: '24 sessions done. You can swap some smaller exercises for new versions, or keep going as you are.', action: 'block', label: 'See options' };
  if (gap.level) return { id: 'gap', text: `Welcome back. Weights are ${Math.round((1 - gap.factor) * 100)}% lighter this time${gap.maxSets === 2 ? ', with 2 sets each' : ''}.` };
  const trained = last?.date === today;
  if (last && w.count <= 1 && day >= 4 && !(trained && day === 6)) {
    const text = day === 4 ? 'Friday and Saturday are both good days to catch up this week.'
      : day === 5 && !trained ? 'Today or tomorrow would round off the week nicely.'
        : `${trained ? 'Tomorrow' : 'Today'} is a good day to round off the week.`;
    return { id: 'week', text };
  }
  const weigh = [...state.body].filter((b) => b.kg != null).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!weigh || diffDays(weigh.date, today) >= 3) return { id: 'weigh', text: 'Weigh in some morning this week, before breakfast.', action: 'weigh', label: 'Add weight' };
  if (w.count >= state.settings.goal) return { id: 'done', text: `Goal reached: ${w.count} sessions this week. Anything more is a bonus.` };
  return null;
}

/* ---------- after a workout ---------- */
export function bests(state, session) {
  const before = { ...state, sessions: state.sessions.filter((s) => s.id !== session.id && s.date <= session.date) };
  return session.entries.filter((e) => e.sets.length && EX[e.ex].load !== 'body').filter((e) => {
    const old = history(before, e.ex);
    return old.length && e1rm(e) > Math.max(...old.map((h) => e1rm(h.entry))) + 0.01;
  }).map((e) => e.ex);
}

/* ---------- backup files ---------- */
export function readBackup(text) {
  const raw = JSON.parse(text);
  if (!raw || raw.v !== 1 || !Array.isArray(raw.sessions)) throw new Error('This file is not a backup from this app.');
  const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const num = (n) => (Number.isFinite(n) ? n : null);
  const base = blankState();
  const s = raw.settings || {}, r = s.ramadan || {};
  const slots = new Set(allSlots().map((x) => x.id));
  return {
    ...base,
    ready: true,
    settings: {
      goal: Math.min(7, Math.max(1, num(s.goal) ?? 3)), cutting: s.cutting !== false,
      dbStep: [1, 2, 2.5].includes(s.dbStep) ? s.dbStep : 2.5, sound: s.sound !== false, lockTimer: s.lockTimer !== false,
      ramadan: { on: typeof r.on === 'boolean' ? r.on : null, start: isDate(r.start) ? r.start : base.settings.ramadan.start, end: isDate(r.end) ? r.end : base.settings.ramadan.end },
    },
    starts: Object.fromEntries(Object.entries(raw.starts || {}).filter(([k, v]) => EX[k] && num(v) != null)),
    swaps: Object.fromEntries(Object.entries(raw.swaps || {}).filter(([k, v]) => slots.has(k) && EX[v])),
    sessions: raw.sessions.filter((x) => x && isDate(x.date) && WORKOUTS.includes(x.type) && Array.isArray(x.entries)).map((x, i) => ({
      id: String(x.id ?? `r${i}`).replace(/[^\w-]/g, ''), date: x.date, type: x.type, mode: x.mode === 'short' ? 'short' : 'full',
      start: num(x.start), end: num(x.end), feel: ['easy', 'good', 'hard'].includes(x.feel) ? x.feel : null,
      note: typeof x.note === 'string' ? x.note.slice(0, 500) : '', kneeMorning: num(x.kneeMorning), morningSkipped: !!x.morningSkipped,
      cardio: x.cardio && num(x.cardio.min) != null ? { type: String(x.cardio.type).slice(0, 30), min: x.cardio.min } : null,
      entries: x.entries.filter((e) => e && EX[e.ex] && Array.isArray(e.sets) && e.target).map((e) => ({
        slot: String(e.slot).replace(/\W/g, ''), ex: e.ex, pain: num(e.pain), adj: ['gap', 'stall', 'knee', 'ramadan'].includes(e.adj) ? e.adj : null, stopped: !!e.stopped,
        target: { sets: num(e.target.sets) ?? 3, lo: num(e.target.lo) ?? 8, hi: num(e.target.hi) ?? 12, kg: num(e.target.kg) },
        sets: e.sets.filter((q) => q && num(q.reps) != null).map((q) => ({ kg: num(q.kg), reps: q.reps, t: num(q.t) })),
      })),
    })),
    body: (Array.isArray(raw.body) ? raw.body : []).filter((b) => b && isDate(b.date)).map((b) => ({ date: b.date, kg: num(b.kg), waist: num(b.waist) })),
    home: (Array.isArray(raw.home) ? raw.home : []).filter(isDate),
    knee: { locked: !!raw.knee?.locked, noSquatOffer: !!raw.knee?.noSquatOffer },
    blockStart: isDate(raw.blockStart) ? raw.blockStart : null,
    lastExport: isDate(raw.lastExport) ? raw.lastExport : null,
  };
}
