/* New programme, one sector at a time. Pure functions.
   Every flight, night stop and standby keeps its date, its times and its rank: only the name changes.
   Fixed: the days before the new start, training and checks, medical, leave, requested days off, flights with an instructor or a trainee.
   Each change is tested with the same rules engine as the sector, and is refused if a pilot ends with more broken rules than before. */
import { FTL } from '../sector/lib/rules.js';
const MIN = 6e4, HOUR = 36e5, DAY = 864e5, REST = ['RLH', 'OFF', 'OFFD'];
const first = c => (c || '').split(' ')[0], ymd = ms => new Date(ms).toISOString().slice(0, 10), t = s => Date.parse(s);
const lower = m => m && m !== m.toUpperCase();
const contains = (big, s) => { for (let i = 0; i + s.length <= big.length; i++) if (s.every((x, j) => big[i + j] === x)) return true; return false; };
/* measures to share: unit = a gap that matters, w = importance */
const K = { h: { u: 300, w: 3 }, dd: { u: 2, w: 1 }, n: { u: 1.5, w: 1.5 }, we: { u: 1.5, w: 1 }, es: { u: 2, w: .6 }, sb: { u: 1.5, w: 1 } }, KS = Object.keys(K);

export function joinMonths(months) {
  let R = null; for (const k of Object.keys(months || {}).sort()) { const m = months[k]; if (!m.crews || !m.crews.length) continue; R = (R && FTL.combine(R, m)) || structuredClone(m); } return R;
}
export const reach = months => { const R = joinMonths(months); return R ? R.period : null; };

/* the work of one pilot, cut into blocks that can move as a whole: a rotation from base to base, or one standby */
function blocksOf(c, W, N, S, locked) {
  const out = [], acts = [...c.acts].sort((a, b) => t(a.start) - t(b.start)); let loc = S.base, cur = null;
  const close = () => { if (cur) out.push(cur); cur = null; };
  for (const a of acts) {
    if (a.kind === 'FLT') {
      if (!cur) cur = { acts: [], fix: a.route[0] !== S.base, fly: true };
      else if (a.route[0] !== loc) cur.fix = true;
      cur.acts.push(a); loc = a.route[a.route.length - 1]; if (!a.end || a.mark || locked.has(a.flt + '|' + a.start)) cur.fix = true;
      if (loc === S.base && a.end) close();
    } else if (cur) { cur.fix = true; cur.acts.push(a); } else out.push({ acts: [a], fix: a.kind !== 'SBY' || !a.end, fly: false });
  }
  if (cur) { cur.fix = true; close(); }
  for (const b of out) {
    const ds = b.acts.flatMap(a => a.spanDays && a.spanDays.length ? a.spanDays : [a.day]); b.a = Math.min(...ds); b.b = Math.max(...ds);
    while (b.b + 1 < N && ['>', '/'].includes(c.codes[b.b + 1]) && !c.acts.some(a => a.day === b.b + 1)) b.b++;
  }
  // two pieces of work on the same day stay together
  out.sort((x, y) => x.a - y.a); const M = [];
  for (const b of out) { const p = M[M.length - 1]; if (p && b.a <= p.b) { p.acts.push(...b.acts); p.b = Math.max(p.b, b.b); p.fix = p.fix || b.fix; p.fly = p.fly || b.fly; } else M.push(b); }
  for (const b of M) { if (b.a < W || b.b >= N) b.fix = true; b.codes = c.codes.slice(b.a, b.b + 1); for (let d = b.a; d <= b.b; d++) if (['CA', 'CM', 'CONG', 'ROFF', 'INPV', 'TEMP'].includes(first(c.codes[d]))) b.fix = true; }
  return M;
}
function measure(b, t0, S) {
  const F = b.acts.filter(a => a.kind === 'FLT'), v = { h: F.reduce((s, a) => s + (a.dh ? 0 : a.block || 0), 0), dd: new Set(b.acts.flatMap(a => a.spanDays || [a.day])).size, n: 0, we: 0, es: 0, sb: b.acts.filter(a => a.kind === 'SBY').length };
  F.forEach((a, i) => { const x = F[i + 1]; if (x && a.route[a.route.length - 1] !== S.base) v.n += Math.max(0, x.day - Math.max(...(a.spanDays || [a.day]))); });
  for (const d of new Set(b.acts.flatMap(a => a.spanDays || [a.day]))) if ([5, 6].includes(new Date(t0 + d * DAY).getUTCDay())) v.we++;
  for (const a of b.acts) { const h = new Date(t(a.start) - (a.kind === 'FLT' ? S.reportMin * MIN : 0) + S.tzOffsetH * HOUR).getUTCHours(); if (h < 6) v.es++; }
  return v;
}

/* months: programme of ONE sector { 'YYYY-MM': roster }; start: first day that may change */
export function optimize(months, settings, start, { maxRounds = 40, stick = .12 } = {}) {
  const S = { ...FTL.DEFAULTS, ...(settings || {}) }, R = joinMonths(months); if (!R) return { ok: false, why: 'none' };
  const t0 = t(R.period.from + 'T00:00:00Z'), N = R.period.days, W = Math.round((t(start + 'T00:00:00Z') - t0) / DAY);
  if (W >= N) return { ok: false, why: 'short', to: R.period.to, from: R.period.from }; if (W < 0) return { ok: false, why: 'early', to: R.period.to, from: R.period.from };
  const M0 = Math.max(0, Math.round((t(start.slice(0, 7) + '-01T00:00:00Z') - t0) / DAY)), day = d => ymd(t0 + d * DAY);
  const neutral = S.neutralCodes || [], off = S.offCodes || [], isRest = k => REST.includes(first(k)), freeCode = k => !first(k) || isRest(k) || neutral.includes(first(k)), leave = k => off.includes(first(k)) && !isRest(k);
  // a flight flown with an instructor or a trainee is not touched, for anybody on board
  const locked = new Set(), marked = R.crews.flatMap(c => c.acts.filter(a => a.kind === 'FLT' && a.mark));
  for (const m of marked) for (const c of R.crews) for (const a of c.acts) if (a.kind === 'FLT' && a.end && m.end && t(a.start) < t(m.end) && t(a.end) > t(m.start) && (contains(a.route, m.route) || contains(m.route, a.route))) locked.add(a.flt + '|' + a.start);
  const fridays = {}; for (let d = M0; d < N; d++) if (new Date(t0 + d * DAY).getUTCDay() === 5) (fridays[day(d).slice(0, 7)] = fridays[day(d).slice(0, 7)] || []).push(d);

  const P = R.crews.filter(c => ['CP', 'FO'].includes(c.rank)).map(c => {
    const B = blocksOf(c, W, N, S, locked), fixed = B.filter(b => b.fix), mov = B.filter(b => !b.fix), free = Array(N).fill(false);
    for (let d = W; d < N; d++) free[d] = !fixed.some(b => d >= b.a && d <= b.b) && (freeCode(c.codes[d]) || mov.some(b => d >= b.a && d <= b.b));
    const base = { h: 0, dd: 0, n: 0, we: 0, es: 0, sb: 0 }; for (const b of fixed) if (b.a >= M0) { const v = measure(b, t0, S); KS.forEach(k => { base[k] += v[k]; }); }
    for (let d = M0; d < N; d++) { const k = first(c.codes[d]); if (!freeCode(k) && !off.includes(k) && !['>', '/'].includes(k) && !B.some(b => d >= b.a && d <= b.b)) base.dd++; }
    let avail = 0; for (let d = M0; d < N; d++) if (!leave(c.codes[d])) avail++;
    const flew = c.acts.some(a => a.kind === 'FLT' && !a.dh && !lower(a.mark)), trainee = c.acts.some(a => a.kind === 'FLT' && lower(a.mark));
    const why = trainee ? 'line training' : !flew ? 'no operating flight in the programme' : avail < 5 ? 'on leave' : null;
    mov.forEach(b => { b.v = measure(b, t0, S); b.own = c.id; });
    return { c, id: c.id, rank: c.rank, type: c.type, free, base, avail, why, blocks: mov, q: c.codes.slice(W).filter(isRest).length };
  });

  const build = p => {          // the line of the pilot with the blocks he holds now
    const codes = [...p.c.codes], mine = new Set(p.blocks), gone = p.orig.filter(b => !mine.has(b)), acts = p.c.acts.filter(a => !p.orig.some(b => b.acts.includes(a))).concat(p.blocks.flatMap(b => b.acts)).sort((a, b) => t(a.start) - t(b.start));
    const F = []; for (let d = W; d < N; d++) if (p.free[d]) F.push(d); const FS = new Set(F);
    for (const b of p.blocks) for (let d = b.a; d <= b.b; d++) { codes[d] = b.codes[d - b.a]; FS.delete(d); }
    const busy = d => d >= 0 && d < N && !FS.has(d) && !off.includes(first(codes[d])) && !(neutral.includes(first(codes[d])) || !first(codes[d]) || codes[d] === '/');
    const must = []; let shape = 0, run = 0;
    for (let d = Math.max(0, W - 10); d <= N; d++) { if (d < N && busy(d)) { run++; continue; } if (run >= S.maxConsecDutyDays) { shape += run > S.maxConsecDutyDays ? 1.5 : .4; must.push(d); if (run > S.maxConsecDutyDays) for (let k = 1; k < (S.restAfterExtended || 2); k++) must.push(d + k); } if (run && d + 1 < N && d >= W && busy(d + 1)) shape += .15; run = 0; }
    const rest = new Set(must.filter(d => FS.has(d))), q = Math.min(Math.max(p.q, rest.size), FS.size), take = L => { for (const d of L) { if (rest.size >= q) break; if (FS.has(d)) rest.add(d); } };
    for (const L of Object.values(fridays)) { const has = L.filter(d => rest.has(d) || (!FS.has(d) && off.includes(first(codes[d])))).length; if (has < S.minFridaysOff) take(L.filter(d => FS.has(d) && !rest.has(d)).slice(0, S.minFridaysOff - has)); }
    take(F.filter(d => isRest(p.c.codes[d]))); take(F.filter(d => rest.has(d - 1) || rest.has(d + 1))); take(F);
    for (const d of FS) codes[d] = rest.has(d) ? (isRest(p.c.codes[d]) ? p.c.codes[d] : 'RLH') : neutral.includes(first(p.c.codes[d])) || !first(p.c.codes[d]) ? p.c.codes[d] : 'AVLB';
    return { line: { ...p.c, codes, acts }, shape, gone };
  };
  const broken = line => {
    const E = FTL.evaluate({ period: R.period, crews: [line] }, S), L = E.alerts.filter(a => a.sev === 'VIOLATION' && a.rule !== 'Friday off'), b = E.stats[line.id].busy;
    for (const [m, F] of Object.entries(fridays)) { const n = F.filter(d => !b[d] && off.includes(first(line.codes[d]))).length; if (n < S.minFridaysOff) L.push({ rule: 'Friday off', day: F[0], msg: `${n} Friday off in ${m} (min ${S.minFridaysOff})` }); }
    return L.filter(a => !(a.rule === 'Consecutive duty days' && a.day + 12 < W));
  };
  for (const p of P) {
    p.orig = [...p.blocks]; p.viol0 = broken(p.c); p.viol = p.viol0; const s = build(p); p.shape = s.shape;
    p.x = { ...p.base }; p.blocks.forEach(b => KS.forEach(k => { p.x[k] += b.v[k]; })); p.x0 = { ...p.x };
  }
  let tested = 0, moves = 0;
  for (const rank of ['CP', 'FO']) {
    const G = P.filter(p => p.rank === rank && !p.why); if (G.length < 2) continue;
    const A = G.reduce((s, p) => s + p.avail, 0); G.forEach(p => { p.T = Object.fromEntries(KS.map(k => [k, G.reduce((s, q) => s + q.x[k], 0) * p.avail / A])); });
    const cost = (p, x) => KS.reduce((s, k) => s + K[k].w * ((x[k] - p.T[k]) / K[k].u) ** 2, 0), add = (x, a, b) => Object.fromEntries(KS.map(k => [k, x[k] + (a ? a.v[k] : 0) - (b ? b.v[k] : 0)]));
    const fits = (p, b, out) => { for (let d = b.a; d <= b.b; d++) if (!p.free[d]) return false; return !p.blocks.some(x => x !== out && x.a <= b.b && x.b >= b.a); };
    for (let round = 0; round < maxRounds; round++) {
      const C = [];
      for (const p of G) for (const a of p.blocks) for (const q of G) {
        if (q === p || (p.type && q.type && p.type !== q.type)) continue; const now = cost(p, p.x) + cost(q, q.x);
        const chg = (a.own === p.id ? stick : a.own === q.id ? -stick : 0);          // a change must be worth it
        if (fits(q, a, null)) { const g = cost(p, add(p.x, null, a)) + cost(q, add(q.x, a, null)) - now + chg; if (g < -.05 || p.viol.length) C.push({ g, p, q, a, b: null }); }
        if (p.id < q.id) for (const b of q.blocks) if (fits(q, a, b) && fits(p, b, a)) { const g = cost(p, add(p.x, b, a)) + cost(q, add(q.x, a, b)) - now + chg + (b.own === q.id ? stick : b.own === p.id ? -stick : 0); if (g < -.05 || p.viol.length || q.viol.length) C.push({ g, p, q, a, b }); }
      }
      // repairs of a broken rule first, then the best gains
      C.sort((x, y) => x.g - y.g); const dirty = new Set(); let done = 0, tries = 0;
      for (const m of C) {
        if (dirty.has(m.p) || dirty.has(m.q)) continue; if (++tries > 1500) break; tested++;
        const pb = m.p.blocks, qb = m.q.blocks; m.p.blocks = pb.filter(x => x !== m.a).concat(m.b || []); m.q.blocks = qb.filter(x => x !== m.b).concat(m.a);
        const u = build(m.p), v = build(m.q), vp = broken(u.line), vq = broken(v.line), less = m.p.viol.length + m.q.viol.length - vp.length - vq.length;
        const gain = m.g + u.shape + v.shape - m.p.shape - m.q.shape - 8 * less;
        if (vp.length <= m.p.viol.length && vq.length <= m.q.viol.length && gain < -.05) { m.p.x = add(m.p.x, m.b, m.a); m.q.x = add(m.q.x, m.a, m.b); Object.assign(m.p, { shape: u.shape, viol: vp }); Object.assign(m.q, { shape: v.shape, viol: vq }); dirty.add(m.p); dirty.add(m.q); done++; moves++; }
        else { m.p.blocks = pb; m.q.blocks = qb; }
      }
      if (!done) break;
    }
  }
  // result
  const sig = (c, d) => { const a = c.acts.filter(x => x.day === d); return a.length ? a.map(x => `${x.flt || x.kind} ${x.start.slice(11, 16)}-${x.end ? x.end.slice(11, 16) : ''}${x.dh ? ' DH' : ''}`).join(' + ') : c.codes[d] || ''; };
  const crews = P.map(p => {
    const moved = p.blocks.some(b => b.own !== p.id) || p.orig.some(b => !p.blocks.includes(b)), line = moved ? build(p).line : p.c, diff = [];
    for (let d = W; d < N; d++) { const a = sig(p.c, d), b = sig(line, d); if (a !== b) diff.push({ d, date: day(d), from: a, to: b, line }); }
    const rest = c => c.codes.slice(M0).filter(k => off.includes(first(k))).length;
    return { id: p.id, name: p.c.name, rank: p.rank, line, old: p.c, before: { ...p.x0, off: rest(p.c), viol: p.viol0 }, after: { ...p.x, off: rest(line), viol: p.viol }, diff, why: p.why, avail: p.avail };
  });
  const spread = (w, rank, k) => { const L = crews.filter(c => c.rank === rank && !c.why).map(c => c[w][k]); return L.length ? { min: Math.min(...L), max: Math.max(...L), avg: L.reduce((a, b) => a + b, 0) / L.length } : null; };
  const wActs = R.crews.flatMap(c => c.acts.filter(a => a.kind === 'FLT' && a.day >= W).map(a => ({ c, a }))), flown = wActs.filter(x => !x.a.dh);
  const seat = r => { const X = flown.filter(x => x.c.rank === r), Y = flown.filter(x => x.c.rank !== r); return X.filter(x => !Y.some(y => y.a.end && x.a.end && t(y.a.start) < t(x.a.end) && t(y.a.end) > t(x.a.start) && (contains(x.a.route, y.a.route) || contains(y.a.route, x.a.route)))).map(x => ({ flt: x.a.flt, date: day(x.a.day), route: x.a.route, name: x.c.name })); };
  return { ok: true, start, from: R.period.from, to: R.period.to, month: day(M0), W, M0, N, t0, crews, moves, tested, spread, S,
    facts: { duties: flown.length, perDuty: flown.length ? flown.reduce((s, x) => s + (x.a.block || 0), 0) / flown.length : 0, dh: wActs.length - flown.length, nights: crews.reduce((s, c) => s + c.before.n, 0), sby: R.crews.flatMap(c => c.acts.filter(a => a.kind === 'SBY' && a.day >= W)).length, noFo: seat('CP'), noCp: seat('FO') },
    changed: crews.reduce((s, c) => s + c.diff.length, 0), people: crews.filter(c => c.diff.length).length, viol: [crews.reduce((s, c) => s + c.before.viol.length, 0), crews.reduce((s, c) => s + c.after.viol.length, 0)] };
}
