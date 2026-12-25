// Small SVG charts: a line over time and stacked weekly columns.
const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}, text) => {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text != null) n.textContent = text;
  return n;
};
const time = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const shortDate = (s) => new Date(time(s)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmt = (n) => String(Math.round(n * 10) / 10);

function ticks(lo, hi, n = 4) {
  const raw = (hi - lo) / n || 1, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

function frame(host, h) {
  host.textContent = '';
  const w = host.clientWidth;
  const svg = el('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': host.dataset.label || 'Chart' });
  host.append(svg);
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true;
  host.append(tip);
  return { svg, w, tip };
}
function place(tip, host, x, y, lines) {
  tip.textContent = '';
  lines.forEach((t, i) => { const n = document.createElement(i ? 'span' : 'b'); n.textContent = t; tip.append(n); });
  tip.hidden = false;
  tip.style.left = `${Math.max(0, Math.min(x - tip.offsetWidth / 2, host.clientWidth - tip.offsetWidth))}px`;
  tip.style.top = `${Math.max(0, y - tip.offsetHeight - 12)}px`;
}

// points: [{date, y, tip:[..]}], line: optional smoothed values, unit: text after numbers
export function lineChart(host, { points, line, unit = 'kg' }) {
  const h = 184, pad = { t: 12, r: 66, b: 26, l: 38 };
  const { svg, w, tip } = frame(host, h);
  const ys = points.map((p) => p.y).concat(line || []);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 4) { const mid = (hi + lo) / 2; lo = mid - 2; hi = mid + 2; }
  const tk = ticks(lo, hi); lo = tk[0]; hi = tk.at(-1);
  const t0 = time(points[0].date), t1 = Math.max(time(points.at(-1).date), t0 + 864e5);
  const X = (d) => points.length === 1 ? (pad.l + w - pad.r) / 2 : pad.l + 6 + ((time(d) - t0) / (t1 - t0)) * (w - pad.l - pad.r - 12);
  const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);
  tk.forEach((v) => {
    svg.append(el('line', { x1: pad.l, x2: w - pad.r, y1: Y(v), y2: Y(v), class: 'grid' }));
    svg.append(el('text', { x: pad.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
  });
  const vals = line || points.map((p) => p.y);
  if (points.length > 1) svg.append(el('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)} ${Y(vals[i]).toFixed(1)}`).join(''), class: 'line' }));
  if (line) points.forEach((p) => svg.append(el('circle', { cx: X(p.date), cy: Y(p.y), r: 2.5, class: 'raw' })));
  const L = points.length - 1;
  svg.append(el('circle', { cx: X(points[L].date), cy: Y(vals[L]), r: 5, class: 'dot' }));
  svg.append(el('text', { x: X(points[L].date) + 10, y: Y(vals[L]) + 4, class: 'end' }, `${fmt(vals[L])} ${unit}`));
  svg.append(el('text', { x: points.length === 1 ? X(points[0].date) : pad.l, y: h - 6, 'text-anchor': points.length === 1 ? 'middle' : 'start' }, shortDate(points[0].date)));
  if (points.length > 1) svg.append(el('text', { x: w - pad.r, y: h - 6, 'text-anchor': 'end' }, shortDate(points[L].date)));
  const cross = el('line', { y1: pad.t, y2: h - pad.b, class: 'cross', visibility: 'hidden' });
  const spot = el('circle', { r: 5, class: 'dot', visibility: 'hidden' });
  svg.append(cross, spot);
  const show = (e) => {
    const x = e.clientX - svg.getBoundingClientRect().left;
    let k = 0;
    points.forEach((p, i) => { if (Math.abs(X(p.date) - x) < Math.abs(X(points[k].date) - x)) k = i; });
    const px = X(points[k].date), py = Y(vals[k]);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    spot.setAttribute('cx', px); spot.setAttribute('cy', py); spot.setAttribute('visibility', 'visible');
    place(tip, host, px, py, points[k].tip);
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); spot.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', hide);
}

// weeks: [{label, parts:[{key, n}], tip:[..]}]
export function weekChart(host, { weeks, goal }) {
  const h = 176, pad = { t: 14, r: 52, b: 26, l: 22 };
  const { svg, w, tip } = frame(host, h);
  const max = Math.max(goal + 1, ...weeks.map((k) => k.parts.reduce((n, p) => n + p.n, 0)));
  const Y = (v) => pad.t + (1 - v / max) * (h - pad.t - pad.b);
  const band = (w - pad.l - pad.r) / weeks.length, bw = Math.min(24, band - 8);
  for (let v = 0; v <= max; v += max > 5 ? 2 : 1) {
    svg.append(el('line', { x1: pad.l, x2: w - pad.r, y1: Y(v), y2: Y(v), class: 'grid' }));
    svg.append(el('text', { x: pad.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, v));
  }
  weeks.forEach((k, i) => {
    const x = pad.l + band * i + (band - bw) / 2;
    const parts = k.parts.filter((p) => p.n);
    let base = 0;
    parts.forEach((p, j) => {
      const top = Y(base + p.n), bottom = Y(base) - (j ? 2 : 0), r = j === parts.length - 1 ? 4 : 0;
      svg.append(el('path', { class: `fill-${p.key}`, d: `M${x} ${bottom}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + bw - r}Q${x + bw} ${top} ${x + bw} ${top + r}V${bottom}Z` }));
      base += p.n;
    });
    if (i % 2 === (weeks.length - 1) % 2) svg.append(el('text', { x: x + bw / 2, y: h - 6, 'text-anchor': 'middle' }, k.label));
    const hit = el('rect', { x: pad.l + band * i, y: 0, width: band, height: h, fill: 'transparent' });
    const show = () => place(tip, host, x + bw / 2, Y(base), k.tip);
    hit.addEventListener('pointerenter', show); hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', () => { tip.hidden = true; });
    svg.append(hit);
  });
  const g = el('line', { x1: pad.l, x2: w - pad.r, y1: Y(goal), y2: Y(goal), class: 'goal' });
  g.style.pointerEvents = 'none';
  svg.append(g, el('text', { x: w - pad.r + 6, y: Y(goal) + 4, class: 'end' }, `Goal ${goal}`));
}
