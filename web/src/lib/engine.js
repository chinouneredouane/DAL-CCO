/* The rules of the app. Pure functions: database in, flights / duties / proposals out.
   RULE 1: a pilot only flies in his own sector. A pilot whose sector is not confirmed is never proposed.
   RULE 0: a purser or PNC is never a pilot. If any document says cabin crew, the person is cabin crew until the CCO confirms otherwise.
   RULE 2: aircraft of every sector (and Air Algerie) may be used to carry a pilot as a passenger (deadhead). */
import { SECTORS, AH_ROUTES, isPilot, secName } from './config.js';
import { CALL_ORDER, dutyRun, byHours } from './callrules.js';
import { clean, day0, isoOf, addDays, plain } from './docs.js';

export const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const two = n => String(n).padStart(2, '0');
export const zt = ms => { const d = new Date(ms); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
export const dur = m => { const a = Math.max(0, Math.round(m)); return a >= 60 ? `${Math.floor(a / 60)}h${two(a % 60)}` : `${a} min`; };
export const emptyDb = () => ({ v: 1, sheets: {}, tqa: {}, people: {}, changes: [], ops: {}, planned: {}, ah: [], settings: {}, log: [] });
export const sectorOfReg = (S, reg) => reg ? S.fleet[reg] || (/^7T-VU/.test(reg) ? 'ATR72' : null) : null;
export const legKey = l => `${isoOf(l.std)}|${l.flt}|${l.dep}-${l.arr}|${zt(l.std)}`;

export function fdpMax(S, n) { return Math.max(S.fdpMinH * 60, S.fdpBaseH * 60 - S.fdpPerSectorMin * Math.max(0, n - S.fdpFreeSectors)); }

/* surname match that forgives a typing error */
export function lev(a, b) { const p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let q = p[0]; p[0] = i; for (let j = 1; j <= b.length; j++) { const t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, q + (a[i - 1] === b[j - 1] ? 0 : 1)); q = t; } } return p[b.length]; }
export function findPerson(people, name, { cabin, sector, ids } = {}) {
  const q = clean(name); if (q.length < 3) return null;
  let best = null;
  for (const p of people) {
    if (cabin != null && isPilot(p.rank) === cabin) continue;
    const full = clean(p.name), sur = clean(p.name.split(',')[0]);
    const words = plain(p.name).toUpperCase().split(/[\s,]+/).map(clean).filter(Boolean);
    let d = full === q || sur === q ? 0 : words[0] === q ? 0.2 : full.startsWith(q) ? 0.4 : words.includes(q) && q.length > 4 ? 0.8 : Math.min(lev(sur, q), words[0].length > 4 ? lev(words[0], q) : 9) + 1;
    if (d > (q.length >= 8 ? 3 : q.length >= 6 ? 2 : 0.9)) continue;
    if (ids && !ids.has(p.id)) d += 0.5;
    if (sector && p.sector && p.sector !== sector) d += 1.5;
    if (!best || d < best.d) best = { p, d };
  }
  return best && { person: best.p, exact: best.d < 1 };
}

/* Everything the screens need, computed once per change. */
/* limits of one sector: its own Settings when it has some, else the general ones */
const LIM = ['reportMin', 'postMin', 'restBaseH', 'restAwayH', 'fdpBaseH', 'fdpPerSectorMin', 'fdpFreeSectors', 'fdpMinH', 'maxConsecDutyDays', 'restAfterExtended'];
export const limits = (S, db, sector) => { const x = db.prog && db.prog[sector] && db.prog[sector].settings; return x ? { ...S, ...Object.fromEntries(LIM.filter(k => Number.isFinite(x[k])).map(k => [k, x[k]])) } : S; };

/* does the feuille of that day include this sector? */
export const sheetCovers = (db, date, sec) => { const x = db.sheets[date]; return !!x && (sec === 'CABIN' || !x.sectors || x.sectors.includes(sec)); };
export function derive(db, S) {
  const people = Object.fromEntries(Object.entries(db.people).map(([k, v]) => [k, { ...v }]));
  const prog = db.prog || {};
  // RULE 0: whoever is in the cabin crew programme is cabin crew, whatever another document says
  if (prog.CABIN) for (const R of Object.values(prog.CABIN.months)) for (const c of R.crews) { const o = people[c.id]; if (o && isPilot(o.rank) && !isPilot(c.rank) && !o.roleOk) Object.assign(o, { role: o.rank, rank: 'CA', sector: null }); }
  // the programme of a sector says who belongs to it
  for (const sec of Object.keys(prog)) { const M = Object.values(prog[sec].months).sort((a, b) => b.period.from.localeCompare(a.period.from)), seen = new Set();
    for (const R of M) for (const c of R.crews) { if (seen.has(c.id)) continue; seen.add(c.id); const o = people[c.id], cab = sec === 'CABIN'; if (cab === isPilot(c.rank)) continue;
      if (!cab && o && !isPilot(o.rank)) { o.role = o.role || c.rank; continue; }   // known as cabin crew: never enters a pilot sector
      if (cab && o && isPilot(o.rank)) continue;
      const p = people[c.id] = { base: S.base, phones: [], ...o, id: c.id, name: o ? o.name : c.name, rank: o ? o.rank : ['CC', 'ST', 'SP'].includes(c.rank) ? 'CA' : c.rank, sector: cab ? null : sec, src: 'programme' };
      if (!cab && o && o.src === 'programme' && o.sector !== sec) p.conflict = o.sector; else if (!cab && o && o.src === 'flight' && o.sector && o.sector !== sec) p.conflict = o.sector; else if (p.conflict === sec) delete p.conflict; } }
  const legs = new Map(), duties = [];       // duties: one crew member, one duty
  const addLeg = l => { const k = legKey(l); if (!legs.has(k)) legs.set(k, { key: k, date: l.date || isoOf(l.std), flt: l.flt, dep: l.dep, arr: l.arr, std: l.std, sta: l.sta, reg: l.reg || null, sector: l.sector || sectorOfReg(S, l.reg), crew: [], route: l.route || [l.dep, l.arr], prelim: !!l.prelim, planned: !!l.planned }); return legs.get(k); };
  const sheetDates = Object.keys(db.sheets).sort();
  const listed = {};                         // date -> ids present in the duty sheet
  for (const date of sheetDates) {
    listed[date] = new Set();
    for (const b of db.sheets[date].blocks) {
      const ks = b.kind === 'FLT' ? b.legs.map(l => ({ key: addLeg({ ...l, date }).key, dh: l.dh })) : [];
      for (const c of b.crew) {
        listed[date].add(c.id);
        duties.push({ id: c.id, rank: c.rank, mark: c.mark, date, kind: b.kind, rep: c.rep ?? null, rel: c.rel ?? null, legs: ks,
          from: ks.length ? b.legs[0].dep : S.base, to: ks.length ? b.legs[b.legs.length - 1].arr : S.base, src: 'sheet', next: c.next, code: ks.length ? b.legs[0].flt : null });
      }
    }
  }
  // the day after a sheet, seen through "NEXT DAY INFO", when its own sheet is not loaded yet
  const preview = {};
  for (const date of sheetDates) {
    const nd = addDays(date, 1); if (db.sheets[nd]) continue;
    preview[nd] = true;
    for (const d of duties.filter(x => x.date === date && x.src === 'sheet')) {
      const n = d.next; if (!n || n.code === '/') continue;
      if (/\d/.test(n.code)) {
        // some lines come without times: use the times given to a colleague on the same flight
        const t = n.rep ? n : (duties.find(x => x.date === date && x.next && x.next.rep && x.next.code === n.code && x.next.route.join() === n.route.join()) || {}).next;
        const std = t ? t.rep + S.reportMin * MIN : null, sta = t ? t.rel - S.postMin * MIN : null;
        // too short for a report before departure: the crew travels as passengers
        const dh = !!t && n.route.length === 2 && sta - std < 35 * MIN;
        const L = t ? addLeg({ flt: n.code, dep: n.route[0], arr: n.route[n.route.length - 1], route: n.route, std: dh ? t.rep + S.dhReportMin * MIN : std, sta, date: nd, prelim: true }) : null;
        duties.push({ id: d.id, rank: d.rank, mark: '', date: nd, kind: 'FLT', rep: t ? t.rep : null, rel: t ? t.rel : null, legs: L ? [{ key: L.key, dh }] : [], from: n.route[0], to: n.route[n.route.length - 1], src: 'next', code: n.code });
      } else duties.push({ id: d.id, rank: d.rank, mark: '', date: nd, kind: n.code, rep: n.rep || null, rel: n.rel || null, legs: [], from: S.base, to: S.base, src: 'next' });
    }
  }
  // the programme of each sector fills the days and the people that no daily document covers
  const have = new Set(duties.map(d => d.id + '|' + d.date)), LS = {};
  for (const sec of Object.keys(prog)) { const X = LS[sec] = limits(S, db, sec);
    for (const R of Object.values(prog[sec].months)) for (const c of R.crews) c.codes.forEach((code, i) => {
      const date = addDays(R.period.from, i); if (have.has(c.id + '|' + date) || !code || code === '/' || code === '>') return;
      const acts = c.acts.filter(a => a.day === i); if (sheetCovers(db, date, sec) && (acts.length || S.groundCodes.includes(code.split(' ')[0]))) return;   // the feuille lists everybody on duty that day
      const base = { id: c.id, rank: people[c.id] ? people[c.id].rank : c.rank, mark: '', date, from: S.base, to: S.base, src: 'month' };
      if (!acts.length) { duties.push({ ...base, kind: code.split(' ')[0], rep: null, rel: null, legs: [] }); return; }
      for (const a of acts) {
        const f = a.kind === 'FLT', s = Date.parse(a.start), e = a.end ? Date.parse(a.end) : s + 3 * HOUR;
        if (!f) { duties.push({ ...base, kind: a.kind, rep: s, rel: e, legs: [] }); continue; }
        const std = s + (R.timesAreDuty ? X.reportMin * MIN : 0), sta = e - (R.timesAreDuty ? X.postMin * MIN : 0), rt0 = a.route.filter((x, k) => x !== a.route[k - 1]), rt = rt0.length > 1 ? rt0 : [S.base, S.base];
        const n = a.flt.replace(/^\D+/, ''), same = [...legs.values()].find(l => l.prelim && l.date === date && l.flt.replace(/^\D+/, '') === n && l.route.join() === rt.join());
        const L = same || addLeg({ flt: a.flt, dep: rt[0], arr: rt[rt.length - 1], route: rt, std, sta: Math.max(sta, std + 20 * MIN), date, prelim: true, sector: sec === 'CABIN' ? null : sec });
        if (sec !== 'CABIN') { L.sector = sec; if (!L.prog) { L.prog = true; L.std = std; L.sta = Math.max(sta, std + 20 * MIN); } }
        duties.push({ ...base, mark: a.mark || '', kind: 'FLT', code: a.flt, rep: std - X.reportMin * MIN, rel: sta + X.postMin * MIN, legs: [{ key: L.key, dh: !!a.dh }], from: rt[0], to: rt[rt.length - 1] });
      }
    });
  }
  // flights created in Planning
  for (const p of Object.values(db.planned)) {
    const ks = p.legs.map(l => ({ key: addLeg({ ...l, date: p.date, sector: p.sector, planned: true }).key, dh: false }));
    for (const c of p.crew) if (people[c.id]) duties.push({ id: c.id, rank: people[c.id].rank, mark: '', date: p.date, kind: 'FLT', rep: p.rep, rel: p.rel, legs: ks, from: p.legs[0].dep, to: p.legs[p.legs.length - 1].arr, src: 'planned', planned: p.id });
  }
  // crew changes made in the app
  for (const ch of db.changes) {
    const keys = new Set(ch.legKeys);
    if (ch.outId) {
      const d = duties.find(x => x.id === ch.outId && x.legs.some(l => keys.has(l.key)));
      if (d) {
        const gone = d.legs.filter(l => keys.has(l.key)); d.legs = d.legs.filter(l => !keys.has(l.key)); d.changed = ch.id;
        if (!d.legs.length) { d.removed = true; d.kind = ch.code || 'OUT'; d.to = d.from; }
        else { const last = legs.get(d.legs[d.legs.length - 1].key); d.rel = last.sta + S.postMin * MIN; d.to = last.arr; }
        if (!gone.length) continue;
      }
    }
    if (ch.inId && people[ch.inId] && isPilot(ch.rank) === isPilot(people[ch.inId].rank)) {
      const L = ch.legKeys.map(k => legs.get(k)).filter(Boolean).sort((a, b) => a.std - b.std); if (!L.length) continue;
      const prelim = L[0].prelim;
      duties.push({ id: ch.inId, rank: people[ch.inId].rank, mark: '', date: ch.date, kind: 'FLT', rep: ch.dh && ch.dh.rep ? Math.min(ch.dh.rep, L[0].std - S.reportMin * MIN) : L[0].std - S.reportMin * MIN, rel: L[L.length - 1].sta + S.postMin * MIN, legs: L.map(l => ({ key: l.key, dh: false })), from: ch.dh ? ch.dh.from : L[0].dep, to: L[L.length - 1].arr, src: 'change', change: ch.id, prelim });
      duties.filter(x => x.id === ch.inId && x.date === ch.date && ['SBY', 'ASBY', 'EOS', 'AVLB', 'RLH'].includes(x.kind)).forEach(x => { x.used = ch.id; });
    }
  }
  // learn who is on each leg, then the sector of flights known only by their crew
  const byId = {};
  for (const d of duties) { (byId[d.id] = byId[d.id] || []).push(d); if (!d.removed) for (const l of d.legs) legs.get(l.key).crew.push({ id: d.id, rank: isPilot(d.rank) && !isPilot(people[d.id].rank) ? people[d.id].rank : d.rank, claimed: d.rank, dh: l.dh, mark: d.mark, duty: d }); }
  for (const id in byId) byId[id].sort((a, b) => (a.rep ?? day0(a.date)) - (b.rep ?? day0(b.date)));
  const ord = { CP: 0, FO: 1, PU: 2, SA: 3, CA: 4, CC: 4, STG: 5 };
  for (const l of legs.values()) {
    l.crew.sort((a, b) => a.dh - b.dh || ord[a.rank] - ord[b.rank] || (b.mark || '').localeCompare(a.mark || ''));
    if (!l.sector) { const s = new Set(l.crew.filter(c => isPilot(c.rank) && !c.dh).map(c => people[c.id] && people[c.id].sector).filter(Boolean)); if (s.size === 1) l.sector = [...s][0]; }
  }
  // sector hints for pilots seen only on standby: same rotation tomorrow as a pilot whose sector is confirmed
  for (const p of Object.values(people)) if (isPilot(p.rank) && !p.sector) {
    const l = (byId[p.id] || []).flatMap(d => d.legs.filter(x => !x.dh).map(x => legs.get(x.key))).find(x => x.sector);
    if (l) p.hint = { sector: l.sector, why: `same flight ${l.flt} on ${l.date.slice(8)}/${l.date.slice(5, 7)}` };
    else {
      // same rotation number as a flight of a known type
      const n = (byId[p.id] || []).flatMap(d => d.legs.map(x => legs.get(x.key).flt));
      const k = n.length && [...legs.values()].find(x => x.sector && n.includes(x.flt));
      if (k) p.hint = { sector: k.sector, why: `flight ${k.flt} was flown by ${secName(k.sector)} on ${k.date.slice(8)}/${k.date.slice(5, 7)}` };
    }
  }
  // operations: cancelled, blocked, delay (with the knock-on delay for the next flights of the same aircraft)
  const all = [...legs.values()].sort((a, b) => a.std - b.std || a.flt.localeCompare(b.flt)), lastOf = {};
  for (const l of all) {
    const o = db.ops[l.key] || {}; l.op = o; l.cancelled = o.status === 'cancelled'; l.blocked = o.status === 'blocked';
    let etd = l.std + (o.delay || 0) * MIN; l.knock = 0;
    const p = l.reg && lastOf[l.reg];
    if (p && p.moved && !l.cancelled) { const m = p.eta + S.turnMin * MIN; if (m > etd) { l.knock = Math.round((m - etd) / MIN); etd = m; } }
    l.etd = etd; l.eta = etd + (l.sta - l.std); l.delay = Math.round((etd - l.std) / MIN); l.moved = l.delay > 0;
    if (l.reg && !l.cancelled) lastOf[l.reg] = l;
  }
  const dates = [...new Set(all.map(l => l.date))].sort();
  return { people, legs, all, duties, byId, dates, sheetDates, preview, listed };
}

export function stateOf(l, now, S) {
  if (l.cancelled) return 'cnl';
  if (now >= l.eta + S.postMin * MIN) return l.blocked ? 'blk' : 'done';
  if (l.blocked) return 'blk';
  if (now >= l.eta) return 'lnd';
  if (now >= l.etd) return 'air';
  if (now >= l.etd - S.reportMin * MIN) return 'rep';
  return 'sch';
}

/* What is missing or wrong on one flight */
export function crewCheck(l, people, S) {
  const ops = l.crew.filter(c => !c.dh); if (l.prelim && !ops.length) return [];
  const n = r => ops.filter(c => c.rank === r).length, out = [];
  if (!ops.length) return out;
  const cp = n('CP'), fo = n('FO'), cab = ops.filter(c => ['PU', 'SA', 'CA', 'CC'].includes(c.rank)).length, need = S.cabinMin[l.sector];
  if (!cp) out.push({ lvl: 'error', miss: 'CP', t: 'No Captain' });
  if (!fo && cp < 2) out.push({ lvl: 'error', miss: 'FO', t: 'No First Officer' });
  if (need && cab < need) out.push({ lvl: l.prelim ? 'warn' : 'error', miss: 'CA', t: `Cabin crew ${cab} of ${need}` });
  for (const c of ops) if (isPilot(c.claimed) && !isPilot(c.rank)) out.push({ lvl: 'error', t: `${people[c.id].name} is cabin crew but is written as ${c.claimed === 'CP' ? 'Captain' : 'First Officer'}: not counted as a pilot` });
  if (l.sector) for (const c of ops) { const p = people[c.id]; if (isPilot(c.rank) && p && p.sector && p.sector !== l.sector) out.push({ lvl: 'error', t: `${p.name.split(',')[0]} belongs to ${secName(p.sector)}, not ${secName(l.sector)}` }); }
  return out;
}

/* ---- deadhead ---- */
const ABROAD = /^(MPL|TLS|MRS|LYS|ORY|CDG|BOD|LIL|NCE|MAD|BCN|ALC|IST|TUN|GVA|LHR|STN|FRA|FCO|MXP|JED|MED)$/, inland = a => !ABROAD.test(a);
const usable = (l, S) => !l.cancelled && !l.blocked && (!l.prelim || l.route.length === 2);
/* own network first (every sector), then Air Algerie */
export function deadheads(D, S, db, from, to, { after, by, now = 0, soonest = false }) {
  if (from === to) return { own: [], late: [], maybe: [], ah: [] };
  const L = D.all.filter(l => usable(l, S) && l.etd >= after && l.etd >= now && l.etd < by + 14 * HOUR);
  const T = (db.ah || []).flatMap(a => { const out = []; for (let d = isoOf(after); d <= isoOf(by + 14 * HOUR); d = addDays(d, 1)) { if (a.date && a.date !== d) continue; if (a.days && !a.days.includes(String(new Date(day0(d)).getUTCDay() || 7))) continue; const s = day0(d) + a.std * MIN, e = day0(d) + a.sta * MIN + (a.sta <= a.std ? DAY : 0); if (s >= after && s >= now) out.push({ flt: a.flt, dep: a.dep, arr: a.arr, etd: s, eta: e, ah: true }); } return out; });
  const paths = X => {
    const out = X.filter(l => l.dep === from && l.arr === to).map(l => [l]);
    for (const a of X) if (a.dep === from && a.arr !== to) for (const b of X) if (b.dep === a.arr && b.arr === to && inland(a.arr) && b.etd >= a.eta + S.dhConnectMin * MIN && b.etd <= a.eta + 10 * HOUR) out.push([a, b]);
    return out.map(p => ({ legs: p, etd: p[0].etd, eta: p[p.length - 1].eta, rep: p[0].etd - S.dhReportMin * MIN, ah: p.some(x => x.ah), approx: p.some(x => x.prelim) }));
  };
  const best = A => { const seen = new Set(); return A.sort((a, b) => soonest ? a.eta - b.eta || a.legs.length - b.legs.length : a.legs.length - b.legs.length || b.etd - a.etd).filter(p => { const k = p.legs.map(x => x.flt + x.etd).join(); if (seen.has(k)) return false; seen.add(k); return true; }); };
  const ownAll = paths(L), own = best(ownAll.filter(p => p.eta <= by)).slice(0, 3);
  const late = ownAll.filter(p => p.eta > by).sort((a, b) => a.eta - b.eta).slice(0, 1);
  // tomorrow's flights known only by their route: they pass there, the time of each leg is not known yet
  const maybe = D.all.filter(l => l.prelim && l.route.length > 2 && !l.cancelled && l.etd >= after && l.std - S.reportMin * MIN < by && l.route.indexOf(from) >= 0 && l.route.indexOf(to, l.route.indexOf(from) + 1) > 0).slice(0, 2);
  const timed = best(paths([...T, ...L]).filter(p => p.ah && p.eta <= by)).slice(0, 3);
  const ah = timed.map(p => ({ ...p, timed: true }));
  if (!ah.length) {
    const R = AH_ROUTES, dir = R.filter(r => r.dep === from && r.arr === to);
    if (dir.length) ah.push({ route: [from, to], flts: [[...new Set(dir.map(r => r.flt))]] });
    else if (R.some(r => r.dep === to && r.arr === from)) ah.push({ route: [from, to], flts: [[]], back: [...new Set(R.filter(r => r.dep === to && r.arr === from).map(r => r.flt))] });
    else for (const v of ['ALG', 'ORN', 'CZL', 'OGX', 'AZR', 'ELU']) { const a = R.filter(r => r.dep === from && r.arr === v), b = R.filter(r => r.dep === v && r.arr === to); if (a.length && b.length) { ah.push({ route: [from, v, to], flts: [[...new Set(a.map(r => r.flt))], [...new Set(b.map(r => r.flt))]] }); break; } }
    if (!ah.length) for (const n of S.near[to] || []) if (R.some(r => r.dep === from && r.arr === n) || R.some(r => r.dep === n && r.arr === from)) ah.push({ route: [from, n], flts: [[...new Set(R.filter(r => r.dep === from && r.arr === n).map(r => r.flt))]], road: to });
  }
  return { own, late, maybe, ah };
}

/* ---- who can take this work? ----
   rot: { date, rep, rel, std, from, to, sectors, sector, legKeys } */
export function rotFor(D, S, leg, outId) {
  let keys = [leg.key];
  const c = outId && leg.crew.find(x => x.id === outId);
  if (c) keys = c.duty.legs.filter(l => !l.dh && D.legs.get(l.key).std >= leg.std).map(l => l.key);
  else {   // empty seat: the rest of the work of the crew already on it
    const ref = leg.crew.find(x => !x.dh); if (ref) keys = ref.duty.legs.filter(l => !l.dh && D.legs.get(l.key).std >= leg.std).map(l => l.key);
  }
  const L = keys.map(k => D.legs.get(k)).filter(l => !l.cancelled); const A = L.length ? L : [leg], z = A[A.length - 1];
  return { date: leg.date, sector: leg.sector, legKeys: A.map(l => l.key), std: A[0].etd, rep: A[0].etd - S.reportMin * MIN, rel: z.eta + S.postMin * MIN, end: z.eta, from: A[0].dep, to: z.arr,
    sectors: A.reduce((s, l) => s + l.route.length - 1, 0), route: A.reduce((r, l) => [...r, ...l.route.slice(r.length ? 1 : 0)], []), flt: A.map(l => l.flt).filter((x, i, a) => a.indexOf(x) === i).join(' / '), prelim: A.some(l => l.prelim) };
}

const GROUPS = CALL_ORDER;
export const groupName = k => (GROUPS.find(g => g[0] === k) || [k, k])[1];

export function absences(db, D, date) {
  const out = [];
  for (const t of Object.values(db.tqa)) t.items.forEach((it, i) => {
    if (date < t.date || date > addDays(t.date, it.days - 1)) return;
    const f = findPerson(Object.values(D.people), it.name, { cabin: it.cabin, sector: it.sector });
    out.push({ ...it, date: t.date, group: t.group, idx: i, person: f && f.person, exact: f && f.exact });
  });
  return out;
}

/* Flight hours of the month: from the programme of the sector when it is loaded, else from the feuilles loaded. */
export function monthHours(D, db, date, sector) {
  const ym = date.slice(0, 7), P = db.prog && db.prog[sector] && Object.values(db.prog[sector].months).find(r => date >= r.period.from && date <= r.period.to), out = new Map();
  const legsOf = d => d.legs.filter(x => !x.dh).reduce((n, x) => { const l = D.legs.get(x.key); return n + (l.cancelled || l.prelim && l.route.length > 2 ? 0 : (l.sta - l.std) / MIN); }, 0);
  if (P && !P.blockMissing) { for (const c of P.crews) out.set(c.id, c.acts.reduce((n, a) => n + (a.dh ? 0 : a.block || 0), 0)); }
  else for (const id in D.byId) out.set(id, 0);
  const src = P && !P.blockMissing ? ['change', 'planned'] : ['sheet', 'change', 'planned'];
  for (const d of D.duties) if (!d.removed && src.includes(d.src) && d.date.startsWith(ym) && out.has(d.id)) out.set(d.id, out.get(d.id) + legsOf(d));
  return { of: id => out.has(id) ? Math.round(out.get(id)) : null, from: src.length === 2 ? 'programme' : 'feuilles' };
}

export function candidates(D, S, db, rot, rank, { exclude = new Set(), now = 0 } = {}) {
  S = limits(S, db, rot.sector);
  const pilot = isPilot(rank), cabinSet = ['PU', 'SA', 'CA', 'CC'];
  const absent = new Map(absences(db, D, rot.date).filter(a => a.person).map(a => [a.person.id, a]));
  const list = [], confirm = [], out = [], H = monthHours(D, db, rot.date, pilot ? rot.sector : 'CABIN');
  for (const p of Object.values(D.people)) {
    if (exclude.has(p.id)) continue;
    if (pilot ? p.rank !== rank : rank === 'PU' ? p.rank !== 'PU' : !cabinSet.includes(p.rank)) continue;
    if (pilot && !p.sector) { if (!p.hint || p.hint.sector === rot.sector) confirm.push(p); continue; }
    if (pilot && p.sector !== rot.sector) continue;            // RULE 1
    if (absent.has(p.id)) { out.push({ p, why: `${absent.get(p.id).code || 'absent'} (absence sheet)` }); continue; }
    const mine = (D.byId[p.id] || []).filter(d => !d.removed && !d.used);
    const today = mine.filter(d => d.date === rot.date);
    const code = today.map(d => d.kind);
    const leave = code.find(k => S.leaveCodes.includes(k)); if (leave) { out.push({ p, why: leave }); continue; }
    const sb = today.find(d => d.kind === 'ASBY') || today.find(d => d.kind === 'SBY');
    const isFree = d => d === sb || ['EOS', 'AVLB'].includes(d.kind) || S.offCodes.includes(d.kind);
    const busy = mine.find(d => !isFree(d) && d.rep != null && d.rep < rot.rel && d.rel > rot.rep);
    if (busy) {
      // same day, but his own flight leaves later: last resort, somebody must then cover his flight
      if (!(busy.kind === 'FLT' && busy.rep > rot.rep && busy.date === rot.date)) { out.push({ p, why: busy.kind === 'FLT' ? `on duty ${zt(busy.rep)}-${zt(busy.rel)}Z` : `${busy.kind} ${zt(busy.rep)}-${zt(busy.rel)}Z` }); continue; }
    }
    const gnd = today.find(d => S.groundCodes.includes(d.kind) && d.rep == null); if (gnd) { out.push({ p, why: gnd.kind }); continue; }
    // another flight the same day: before (rest decides) or too soon after (he cannot do both)
    const flt = today.filter(d => d.kind === 'FLT' && d.rep != null), soon = !busy && flt.find(d => d.rep >= rot.rel && (d.rep - rot.rel) / HOUR < S.restAwayH), did = flt.some(d => d.rel <= rot.rep);
    if (soon && soon.date !== rot.date) { out.push({ p, why: 'next duty too close' }); continue; }
    const g = busy || soon ? 'LATER' : did ? 'DONE' : sb ? sb.kind : code.includes('EOS') ? 'EOS' : code.includes('AVLB') ? 'AVLB' : code.some(k => S.offCodes.includes(k)) ? 'RLH' : 'NONE';
    const notes = []; let ok = true, soft = 0;
    const say = (lvl, t) => { notes.push({ lvl, t }); if (lvl === 'no') ok = false; };
    if (sb && sb.rep) { const cov = rot.rep >= sb.rep && rot.rep <= sb.rel; say(cov ? 'ok' : 'warn', `${sb.kind} ${zt(sb.rep)}-${zt(sb.rel)}Z ${cov ? 'covers the report time' : rot.rep < sb.rep ? 'starts after the report time' : 'ends before the report time'}`); if (!cov) soft++; }
    const his = busy || soon;
    if (his) say('warn', `flies later (${his.code || (his.legs[0] && D.legs.get(his.legs[0].key).flt) || 'flight'}, report ${zt(his.rep)}Z ${his.from}): that flight then needs a crew`);
    if (g === 'NONE') say('warn', 'nothing in the documents for this day: check AIMS');
    if (g === 'RLH') say('warn', 'on a rest day: agreement and a new rest day are needed');
    // where he is, and his rest
    const prev = mine.filter(d => d !== sb && d.rel != null && d.rel <= rot.rep).pop();
    const offSince = prev && mine.some(d => (S.offCodes.includes(d.kind) || ['SBY', 'ASBY', 'EOS'].includes(d.kind)) && d.date > prev.date && d.date <= rot.date);
    const near = mine.find(d => d.kind === 'FLT' && d.rep != null && d.rep >= rot.rep && d.rep - rot.rep < 24 * HOUR);
    const loc = sb ? S.base : prev && !offSince ? prev.to : near && !today.some(isFree) ? near.from : S.base;
    if (prev) { const rest = (rot.rep - prev.rel) / MIN, need = (prev.to === S.base ? S.restBaseH : S.restAwayH) * 60; if (rest < 48 * 60) say(rest >= need ? 'ok' : 'no', `rest ${dur(rest)} before report (min ${dur(need)})`); }
    let fdpFrom = rot.rep, dh = null;
    if (loc !== rot.from) {
      const by = rot.std - S.dhBeforeStdMin * MIN, after = Math.max(prev ? prev.rel : 0, rot.rep - 20 * HOUR, now ? now + S.callOutMin * MIN : 0);
      dh = { from: loc, to: rot.from, ...deadheads(D, S, db, loc, rot.from, { after, by, now }) };
      const o = dh.own[0] || dh.ah.find(x => x.timed);
      if (o) { const rested = rot.rep - (o.eta + S.postMin * MIN) >= S.restAwayH * HOUR; if (!rested) fdpFrom = Math.min(fdpFrom, o.rep); dh.pick = { ...o, rested }; say('ok', `deadhead ${o.legs.map(l => l.flt).join(' + ')} ${loc}-${rot.from}, lands ${zt(o.eta)}Z${o.approx ? ' (approx.)' : ''}`); }
      else { say('warn', `at ${loc}: deadhead to ${rot.from} needed, ${dh.maybe.length ? 'own flight time to confirm' : dh.ah.length ? 'ask Air Algérie' : 'no flight found'}`); soft++; }
    }
    const fdp = (rot.end - fdpFrom) / MIN, mx = fdpMax(S, rot.sectors);
    if (fdp > mx) say('no', `flight duty ${dur(fdp)} over the maximum ${dur(mx)} for ${rot.sectors} sectors`);
    const nx = mine.find(d => d.rep != null && d !== sb && d !== his && d.rep >= rot.rel);
    if (nx && (nx.rep - rot.rel) / HOUR < 48) { const r = (nx.rep - rot.rel) / MIN, need = (rot.to === S.base ? S.restBaseH : S.restAwayH) * 60; if (r < need) soft++; say(r >= need ? 'ok' : 'warn', `${dur(r)} before the next duty (${nx.kind === 'FLT' ? nx.code || (nx.legs[0] && D.legs.get(nx.legs[0].key).flt) || 'flight' : nx.kind} ${zt(nx.rep)}Z ${nx.date.slice(8)}/${nx.date.slice(5, 7)})${r >= need ? '' : ': move that duty'}`); }
    if (rot.to !== S.base) say('info', `ends at ${rot.to}: night stop or return to ${S.base}`);
    // days in a row, only as far as the documents go
    const state = d => { const x = mine.filter(q => q.date === d); if (x.some(q => q.kind === 'FLT' || /SBY/.test(q.kind) || S.groundCodes.includes(q.kind))) return 'duty'; if (x.some(q => S.offCodes.includes(q.kind) || S.leaveCodes.includes(q.kind))) return 'rest'; if (x.length) return 'free'; return mine.some(q => q.rep != null && q.date < d && q.rel > day0(d)) ? 'duty' : null; };
    let before = 0; while (before < 12 && state(addDays(rot.date, -1 - before)) === 'duty') before++;
    const run = dutyRun(before, Array.from({ length: 9 }, (_, i) => state(addDays(rot.date, 1 + i))), S); if (run) say(run.lvl, run.t);
    list.push({ p, g, ok, notes, dh, loc, soft, hours: H.of(p.id), hoursFrom: H.from });
  }
  // RULE 3: rules respected first, then EOS, available, standby, RLH, then the lowest flight hours
  const gi = x => GROUPS.findIndex(k => k[0] === x.g);
  list.sort((a, b) => b.ok - a.ok || gi(a) - gi(b) || a.soft - b.soft || byHours(a.hours, b.hours) || a.p.name.localeCompare(b.p.name));
  confirm.sort((a, b) => !!b.hint - !!a.hint);
  return { list, confirm, out };
}

/* ---- positioning: who ends the day away from base ---- */
export function awayList(D, S, db, date) {
  const out = [];
  for (const id in D.byId) {
    const p = D.people[id]; if (!p) continue;
    const mine = D.byId[id].filter(d => !d.removed && d.kind === 'FLT' && d.date === date && d.rel != null); if (!mine.length) continue;
    const last = mine[mine.length - 1]; if (last.to === S.base) continue;
    const nx = D.byId[id].find(d => d !== last && !d.removed && d.date > date && d.date <= addDays(date, 1));
    const cont = nx && nx.kind === 'FLT' && nx.from === last.to;
    out.push({ id, p, at: last.to, since: last.rel, last, next: nx, cont, dh: cont ? null : deadheads(D, S, db, last.to, S.base, { after: last.rel, by: last.rel + 30 * HOUR, soonest: true }) });
  }
  return out.sort((a, b) => a.cont - b.cont || a.at.localeCompare(b.at));
}

/* ---- things the CCO must look at ---- */
export function alertsOf(D, S, db, date, extra = []) {
  const out = [], L = D.all.filter(l => l.date === date && !l.cancelled);
  const seen = new Set();
  const part = L.filter(l => l.prelim && !l.prog && crewCheck(l, D.people, S).some(c => c.miss));
  if (part.length) out.push({ lvl: 'warn', t: `Programme known only from the day before: ${part.length} flight${part.length > 1 ? 's' : ''} with crew still unknown`, d: 'Load the duty sheet of this day to see the full crews and the time of each leg', href: '/update/' });
  for (const l of L) {
    if (l.blocked) out.push({ lvl: 'error', t: `${l.flt} ${l.dep}-${l.arr} is blocked`, d: l.op.note || 'Find a crew or release the flight', leg: l.key });
    for (const c of crewCheck(l, D.people, S)) { if (l.prelim && c.miss && !(l.prog && c.miss !== 'CA')) continue; const k = l.crew.filter(x => !x.dh).map(x => x.id).sort().join() + c.t; if (seen.has(k)) continue; seen.add(k); out.push({ lvl: c.lvl, t: `${l.flt} ${l.route.join('-')}: ${c.t}`, d: l.prog ? `In the ${secName(l.sector)} programme` : l.prelim ? 'From the next-day column of the duty sheet: confirm with the full sheet' : `STD ${zt(l.std)}Z ${l.reg || ''}`, leg: l.key }); }
    if (l.reg && !l.sector) { const k = 'reg' + l.reg; if (!seen.has(k)) { seen.add(k); out.push({ lvl: 'warn', t: `Aircraft ${l.reg} has no sector`, d: 'Add it to the fleet in Settings', href: '/settings/' }); } }
  }
  // delay effects on crew
  for (const d of D.duties) if (d.date === date && !d.removed && d.legs.some(x => D.legs.get(x.key).moved)) {
    const A = d.legs.map(x => D.legs.get(x.key)), end = A[A.length - 1].eta, op = d.legs.filter(x => !x.dh).length; if (!op || d.rep == null) continue;
    const f = (end - d.rep) / MIN, mx = fdpMax(S, A.reduce((s, l) => s + l.route.length - 1, 0));
    if (f > mx) out.push({ lvl: 'error', t: `${D.people[d.id].name}: flight duty ${dur(f)} with the delay (max ${dur(mx)})`, d: `${A.map(l => l.flt).join(' / ')}`, leg: A[A.length - 1].key });
    const nx = (D.byId[d.id] || []).find(x => x !== d && x.rep != null && x.rep > end); if (nx) { const r = (nx.rep - end) / MIN - S.postMin, need = (A[A.length - 1].arr === S.base ? S.restBaseH : S.restAwayH) * 60; if (r < need) out.push({ lvl: 'warn', t: `${D.people[d.id].name}: only ${dur(r)} rest after the delay (min ${dur(need)})`, d: `next duty ${zt(nx.rep)}Z`, leg: A[A.length - 1].key }); }
  }
  for (const a of absences(db, D, date)) {
    if (a.date !== date) continue;
    const st = tqaStatus(a, D);
    if (st.lvl !== 'ok') out.push({ lvl: st.lvl, t: `${a.name} absent (${a.code}) on ${a.flt}`, d: st.t, href: '/treatment/' });
  }
  for (const x of extra) out.push(x);
  const un = Object.values(D.people).filter(p => isPilot(p.rank) && !p.sector).length;
  if (un) out.push({ lvl: 'warn', t: `${un} pilot${un > 1 ? 's' : ''} without a confirmed sector`, d: 'They are never proposed until you confirm the sector', href: '/pilots/?f=none' });
  for (const p of Object.values(D.people)) if (p.role) out.push({ lvl: 'error', t: `${p.name}: cabin crew, but one document says ${p.role === 'CP' ? 'Captain' : 'First Officer'}`, d: 'Kept as cabin crew and never proposed as a pilot. Check in Cabin crew', href: '/cabin/' });
  for (const p of Object.values(D.people)) if (p.conflict) out.push({ lvl: 'error', t: `${p.name}: registered ${secName(p.sector)}, seen flying ${secName(p.conflict)}`, d: 'Check the sector', href: '/pilots/' });
  return out.sort((a, b) => (a.lvl === 'error' ? 0 : 1) - (b.lvl === 'error' ? 0 : 1));
}

/* is the replacement written in the absence sheet really on the flight? */
export function tqaStatus(a, D) {
  const L = D.all.filter(l => l.date === a.date && l.flt.replace(/^AH /, '') === a.fltNo.replace(/^AH /, '').replace(/\/.*/, ''));
  const still = a.person && L.some(l => l.crew.some(c => c.id === a.person.id && !c.dh));
  if (!D.listed[a.date]) return { lvl: 'warn', t: 'Load the duty sheet of that day to check it' };
  if (!L.length) return { lvl: 'warn', t: `Flight ${a.flt} is not in the duty sheet` };
  if (!a.repl) return { lvl: still ? 'error' : 'warn', t: 'No replacement written in the absence sheet' };
  const on = L.flatMap(l => l.crew.filter(c => !c.dh).map(c => D.people[c.id])).filter(Boolean);
  const f = findPerson(on, a.repl, { cabin: a.cabin });
  if (!f) return { lvl: 'error', t: `Replacement ${a.repl} is not on ${a.flt} in the duty sheet` };
  if (still) return { lvl: 'error', t: `${a.name} is still on ${a.flt} in the duty sheet`, who: f.person };
  return { lvl: 'ok', who: f.person, t: `${f.person.name} is on ${a.flt}${f.exact ? '' : ` (written ${a.repl} in the absence sheet)`}` };
}

/* ---- import a parsed document into the database ---- */
export function learn(db, S, sheet) {
  const seen = {}; let added = 0, sect = 0;
  for (const b of sheet.blocks) for (const c of b.crew) {
    const o = db.people[c.id]; if (!o) added++;
    const clash = o && isPilot(o.rank) !== isPilot(c.rank) && !o.roleOk, cabinRank = clash ? (isPilot(o.rank) ? c.rank : o.rank) : c.rank;
    const p = db.people[c.id] = { sector: null, src: null, ...o, id: c.id, name: c.name, rank: o && o.roleOk ? (isPilot(o.rank) === isPilot(c.rank) ? c.rank : o.rank) : cabinRank, ...(clash ? { role: isPilot(o.rank) ? o.rank : c.rank, sector: null } : {}), base: c.base, phones: c.phones.length ? c.phones : (o && o.phones) || [] };
    if (b.kind === 'FLT' && isPilot(c.rank) && isPilot(p.rank)) for (const l of b.legs) { const s = !l.dh && sectorOfReg(S, l.reg); if (s) (seen[p.id] = seen[p.id] || new Set()).add(s); }
  }
  for (const id in seen) {
    const p = db.people[id], s = [...seen[id]];
    if (s.length > 1) { p.conflict = s.find(x => x !== p.sector); continue; }
    if (!p.sector) { p.sector = s[0]; p.src = 'flight'; sect++; delete p.conflict; }
    else if (p.sector !== s[0]) p.conflict = s[0]; else delete p.conflict;
  }
  return { added, sect };
}
export function importSheet(db, S, sheet) {
  const old = db.sheets[sheet.date];
  // two sheets of the same day for different fleets complete each other; the same fleets replace the earlier version
  const both = old && old.sectors && sheet.sectors && !old.sectors.some(s => sheet.sectors.includes(s));
  if (both) { const ids = new Set(sheet.blocks.flatMap(b => b.crew.map(c => c.id))); db.sheets[sheet.date] = { ...sheet, sectors: [...old.sectors, ...sheet.sectors], blocks: [...old.blocks.map(b => ({ ...b, crew: b.kind === 'FLT' ? b.crew : b.crew.filter(c => !ids.has(c.id)) })), ...sheet.blocks], unread: [...old.unread, ...sheet.unread], stats: { ...sheet.stats, people: new Set([...ids, ...old.blocks.flatMap(b => b.crew.map(c => c.id))]).size } }; }
  else db.sheets[sheet.date] = sheet;
  // keep 45 days
  Object.keys(db.sheets).sort().slice(0, -45).forEach(k => delete db.sheets[k]);
  return { ...learn(db, S, sheet), replaced: !!old && !both, added2: both };
}
export function importTqa(db, t) { db.tqa[`${t.date}|${t.group}`] = t; }
export function importPeople(db, list, sector, cabin) {
  let n = 0, skipped = [];
  for (const x of list) {
    const o = db.people[x.id], rank = x.rank || (o && o.rank) || (cabin ? 'CA' : null);
    if (!rank || isPilot(rank) === !!cabin) { skipped.push({ ...x, why: !rank ? 'position missing' : cabin ? 'is a pilot' : 'cabin crew, cannot be a pilot' }); continue; }
    if (o && isPilot(o.rank) !== isPilot(rank)) { skipped.push({ ...x, why: isPilot(o.rank) ? 'known as a pilot' : 'cabin crew, cannot be a pilot' }); continue; }   // a list never changes a role
    if (!cabin && o && o.sector && o.sector !== sector) { skipped.push({ ...x, why: `already ${secName(o.sector)}` }); continue; }   // never move a pilot by accident
    db.people[x.id] = { base: S0, ...o, id: x.id, name: x.name || o.name, rank, phones: x.phones && x.phones.length ? x.phones : (o && o.phones) || [], sector: cabin ? null : sector, src: 'list' }; n++;
  }
  return { n, skipped };
}
const S0 = 'ALG';
export { SECTORS };
