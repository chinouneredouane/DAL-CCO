/* Cross-check of one day: sector programme / feuille de mouvement / TQA. */
import { isPilot, secName, SECTORS } from './config.js';
import { addDays, day0, plain } from './docs.js';
import { sheetCovers, absences, tqaStatus, findPerson, zt, MIN, HOUR } from './engine.js';
const num = f => (f || '').replace(/^\D+/, '').replace(/[A-Z]$/, '');
const WORK = k => k && !['RLH', 'ROFF', 'CONG', 'OFF', 'TEMP', 'CA', 'CM', 'INPV', 'EOS', 'AVLB', 'OWN', '/', '>'].includes(k);

/* what the programme says for one person on one day */
export function programmed(prog, id, date) {
  for (const s of Object.keys(prog || {})) for (const R of Object.values(prog[s].months)) {
    const i = Math.round((day0(date) - day0(R.period.from)) / 864e5); if (i < 0 || i >= R.period.days) continue;
    const c = R.crews.find(x => x.id === id); if (!c) continue;
    const a = c.acts.filter(x => x.day === i), code = (c.codes[i] || '').split(' ')[0];
    const pad = R.timesAreDuty ? ((prog[s].settings || {}).reportMin ?? 75) * MIN : 0;
    if (a.length) return { sector: s, kind: a[0].kind, flt: a[0].flt, route: (a[0].route || []).filter((x, k, r) => x !== r[k - 1]), std: Date.parse(a[0].start) + (a[0].kind === 'FLT' ? pad : 0), end: a[0].end ? Date.parse(a[0].end) : null, dh: a[0].dh, text: a[0].kind === 'FLT' ? `${a[0].flt}${a[0].dh ? '*' : ''} ${a[0].route.filter((x, k, r) => x !== r[k - 1]).join('-')}` : a[0].kind };
    return { sector: s, kind: code === '>' ? 'NIGHT' : code, text: code === '>' ? 'end of the day before' : code || 'nothing' };
  }
  return null;
}
const covers = (R, date) => { const i = (day0(date) - day0(R.period.from)) / 864e5; return i >= 0 && i < R.period.days; };
export const programmeOf = (prog, s, date) => prog && prog[s] && Object.values(prog[s].months).find(R => covers(R, date));

export function crossCheck(D, S, db, date, sector) {
  if (db.sheets[date] && !sheetCovers(db, date, sector) && programmeOf(db.prog, sector, date)) return { ready: false, notCovered: db.sheets[date].sectors, rows: [], flights: [], ok: 0 };
  const prog = db.prog || {}, R = programmeOf(prog, sector, date), full = !!D.listed[date], partial = !full && !!D.preview[date];
  if (!R || (!full && !partial)) return { ready: false, needProg: !R, needSheet: !full && !partial, rows: [], flights: [], ok: 0 };
  const cabin = sector === 'CABIN', abs = absences(db, D, date), rows = []; let ok = 0;
  const repl = new Map(); for (const a of abs) if (a.date === date && a.repl) { const st = tqaStatus(a, D); if (st.who) repl.set(st.who.id, a); }
  const ids = new Set(R.crews.map(c => c.id));
  for (const id in D.byId) { const p = D.people[id]; if (p && (cabin ? !isPilot(p.rank) : isPilot(p.rank) && p.sector === sector) && D.byId[id].some(d => d.date === date && ['sheet', 'next'].includes(d.src))) ids.add(id); }
  for (const id of ids) {
    const p = D.people[id]; if (!p) continue;
    const P = programmed({ [sector]: prog[sector] }, id, date), mine = (D.byId[id] || []).filter(d => d.date === date && ['sheet', 'next'].includes(d.src));
    const a = mine.find(d => d.kind === 'FLT' || d.changed) || mine[0], isF = a && (a.kind === 'FLT' || a.changed);
    if (partial && !a) continue;                          // the next-day column only lists people on duty the day before
    const L = isF ? a.legs.map(l => D.legs.get(l.key)) : [], route = L.length ? L.reduce((r, l) => [...r, ...l.route.slice(r.length ? 1 : 0)], []) : a && isF ? [a.from, a.to] : [];
    const now = !a ? { text: 'not in the feuille' } : isF ? { text: `${a.code || ''} ${route.join('-')}`.trim(), std: L.length ? L[0].std : null } : { text: a.kind + (a.rep ? ` ${zt(a.rep)}-${zt(a.rel)}` : '') };
    let st = 'same', d = '';
    if (!P) st = 'unknown';
    else if (!a) { if (WORK(P.kind) && P.kind !== 'NIGHT') st = 'removed'; }
    else if (isF && P.kind === 'FLT') {
      const same = num(P.flt) === num(a.code) || (L.length && L.some(l => num(l.flt) === num(P.flt)));
      if (!same) st = 'flight';
      else if (P.route.length && route.length && P.route.join() !== route.join() && !(partial && !L.length)) st = 'route';
      else if (!partial && now.std && Math.abs(now.std - P.std) >= 5 * MIN) { st = 'time'; d = `STD ${zt(P.std)} in the programme, ${zt(now.std)} in the feuille`; }
    } else if (isF) st = 'added';
    else if (P.kind === 'FLT') st = 'removed';
    else if (P.kind !== a.kind && P.kind !== 'NIGHT' && !(P.kind === 'SBY' && a.kind === 'ASBY')) st = 'code';
    if (st === 'same') { ok++; continue; }
    // is it explained?
    const ab = abs.find(x => x.person && x.person.id === id), rp = repl.get(id), ch = db.changes.find(c => c.date === date && (c.outId === id || c.inId === id));
    let why = null;
    if (ab) why = `absent: ${ab.code || 'TQA'}${ab.date === date ? ` (TQA ${ab.group})` : `, since ${ab.date.slice(8)}/${ab.date.slice(5, 7)}`}`;
    else if (rp) why = `replaces ${rp.name} (TQA ${rp.group})`;
    else if (ch) why = 'changed in this app';
    rows.push({ id, p, st, prog: P, now, d, why, leg: L[0] && L[0].key });
  }
  // flights
  const pf = new Map(); for (const c of R.crews) { const x = programmed({ [sector]: prog[sector] }, c.id, date); if (x && x.kind === 'FLT' && !x.dh) pf.set(num(x.flt) + x.route.join('-'), x); }
  const sheet = D.all.filter(l => l.date === date && (cabin || l.sector === sector || !l.sector)), sn = new Set(sheet.map(l => num(l.flt)));
  const flights = [...pf.values()].filter(x => !sn.has(num(x.flt))).map(x => ({ t: `${x.flt} ${x.route.join('-')} is in the programme, not in the feuille` }));
  // each absence line against the programme
  const tqa = abs.filter(a => a.date === date && (cabin ? a.cabin : !a.cabin && (a.sector === sector || (a.person && a.person.sector === sector)))).map(a => {
    const x = a.person && programmed({ [sector]: prog[sector] }, a.person.id, date), s = tqaStatus(a, D);
    const on = x && x.kind === 'FLT' && num(x.flt) === num(a.fltNo);
    return { a, s, prog: !a.person ? 'not found in the programme' : !x ? 'not in the programme' : on ? `programmed on ${x.text}` : `programmed: ${x.text}, not ${a.flt}`, on: !!on };
  });
  const ord = { removed: 0, flight: 1, added: 2, route: 3, time: 4, code: 5, unknown: 6 };
  rows.sort((a, b) => !!a.why - !!b.why || ord[a.st] - ord[b.st] || a.p.name.localeCompare(b.p.name));
  return { ready: true, partial, rows, open: rows.filter(r => !r.why).length, flights, tqa, ok, total: rows.length + ok, period: R.period, source: R.source };
}
export const XT = { removed: 'Taken off', flight: 'Other flight', added: 'Added', route: 'Route changed', time: 'Time changed', code: 'Other activity', unknown: 'Not in the programme' };

/* one line per sector for the "Needs attention" list */
export const xAlerts = (D, S, db, date) => SECTORS.map(s => [s, crossCheck(D, S, db, date, s.id)]).filter(([, x]) => x.ready && x.open).map(([s, x]) => ({ lvl: 'warn', t: `${s.name}: ${x.open} difference${x.open > 1 ? 's' : ''} between the programme and the feuille`, d: 'No absence or change explains them', href: `/crosscheck/?s=${s.id}` }));
