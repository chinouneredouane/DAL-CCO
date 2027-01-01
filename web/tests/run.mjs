// npm test : checks with invented names (no real crew data in the repository)
import assert from 'assert';
import { parseSheet, parseTQA, rowsOfText, kindOf, phones, parseCrewList } from '../src/lib/docs.js';
import { parseProgramme, chain, parseAH } from '../src/lib/planning.js';
import { DEFAULTS as S } from '../src/lib/config.js';
import * as E from '../src/lib/engine.js';
const sheet = `Tassili Airlines Duty Sheet (Any port 00:00-24:00 UTC)
Date: 05/01/2027
2374 ALG ELU 06:20 07:30 7T-VCM ALG LLLL CP 90001 ALPHA, ANIS 05:05 11:00 0661000001 2132 05:30 ALG AAE ALG 13:20 . . . . . . . .
2375 ELU ALG 08:10 09:20 ALG FO 90002 BRAVO, Badis 05:05 11:00 0558000002 0770 00 00 03 RLH 00:00 00:00 . . . . . .
ALG PU 90003 CHARLIE CYLIA 05:05 11:00 RLH 00:00 00:00 . . . . . .
ALG CA 90004 DELTA DALIA 05:05 11:00 EOS 00:00 00:00 . . . . . .
1122 ALG HME 07:45 09:00 7T-VCA ALG CP 90005 ECHO, ELIAS 06:30 12:00 AVLB 00:00 00:00 . . . . . .
1123 HME ALG 10:00 11:15 ALG FO 90006 FOXTROT, FARES 06:30 12:00 1810 05:30 ALG HME 08:20 . . . . . .
1504 HRM QSF 16:30 17:45 7T-VCS ALG CP 90007 GOLF, GHANI 15:15 20:10 1510 08:15 HRM ALG 12:55 . . . . . .
1505 QSF HRM 18:15 19:30 ALG FO 90008 HOTEL, HANI 15:15 20:10 1510 08:15 HRM ALG 12:55 . . . . . .
AH 6456 ALG BMW 22:10 00:50 7T-VCD ALG CP 90009 INDIA, ILYES 20:55 03:35 . . . . . .
AH 6456 BMW AZR 01:50 03:05 ALG FO 90010 JULIET, JAWAD 20:55 03:35 . . . . . .
SBY ALG ALG 04:00 18:00 ALG CP 90011 KILO, KARIM 04:00 18:00 0560000011 RLH 00:00 00:00 . . . . . .
ALG CP 90012 LIMA, LOTFI 04:00 18:00 0560000012 RLH 00:00 00:00 . . . . . .
EOS ALG ALG ALG FO 90013 MIKE, Mohamed Said EOS . . . . . .
ALG FO 90014 NOVEMBER, NADIR 0541000014 2220 ALG ORN IAM . . . . . .`;
assert.equal(kindOf(sheet), 'sheet');
const sh = parseSheet(sheet);
assert.equal(sh.unread.length, 0); assert.equal(sh.date, '2027-01-05'); assert.equal(sh.stats.flights, 4);
assert.equal(sh.blocks[3].legs[1].std - sh.blocks[3].legs[0].std, (3 * 60 + 40) * 6e4, 'leg after midnight');
assert.equal(sh.blocks[5].crew[0].name, 'MIKE, Mohamed Said'); assert.equal(sh.blocks[5].crew[1].next.code, '2220');
assert.deepEqual(phones('0661 00 00 01 0770000002'), ['0661000001', '0770000002']);
const db = E.emptyDb(); E.importSheet(db, S, sh);
let D = E.derive(db, S);
assert.equal(D.people['90001'].sector, 'Q400'); assert.equal(D.people['90007'].sector, 'Q200'); assert.equal(D.people['90011'].sector, null);
// RULE 1: only the same sector, unknown sectors never proposed
const leg = f => D.all.find(l => l.flt === f && l.date === '2027-01-05');
let R = E.rotFor(D, S, leg('2374'), '90001'), C = E.candidates(D, S, db, R, 'CP', { exclude: new Set(['90001']) });
assert.equal(C.list.length, 0); assert.ok(C.confirm.some(p => p.id === '90011'));
db.people['90011'].sector = 'Q400'; db.people['90012'].sector = 'B738'; D = E.derive(db, S);
C = E.candidates(D, S, db, E.rotFor(D, S, leg('2374'), '90001'), 'CP', { exclude: new Set(['90001']) });
assert.deepEqual(C.list.map(x => x.p.id), ['90011']); assert.ok(C.list[0].ok);
// a change moves the duty and keeps the first pilot out
db.changes.push({ id: 'c1', date: '2027-01-05', legKeys: R.legKeys, outId: '90001', inId: '90011', rank: 'CP' }); D = E.derive(db, S);
assert.deepEqual(leg('2374').crew.filter(c => c.rank === 'CP').map(c => c.id), ['90011']);
// deadhead: standby at ALG, flight from HRM, no own flight, AH does not serve HRM
db.people['90012'].sector = 'Q200'; D = E.derive(db, S);
C = E.candidates(D, S, db, E.rotFor(D, S, leg('1504'), '90007'), 'CP', { exclude: new Set(['90007']) });
assert.equal(C.list[0].dh.to, 'HRM'); assert.equal(C.list[0].dh.own.length, 0); assert.equal(C.list[0].dh.ah[0].road, 'HRM');
// own network is preferred: a flight of another sector may carry the pilot
const dh = E.deadheads(D, S, db, 'ALG', 'HME', { after: leg('1122').std - 36e5, by: leg('1122').sta + 36e5 });
assert.equal(dh.own[0].legs[0].flt, '1122');
// delay knocks on to the next flight of the same aircraft
db.ops[leg('2374').key] = { delay: 90 }; D = E.derive(db, S); assert.equal(leg('2375').delay, 75);
// absences
const t = parseTQA(rowsOfText('SECTEUR\tPN PREVU\nB738\tECO\tCDB\tABS\tPRG\tABSENT\tLIMMA\tSBY\tSF1122\tALG-HME'), 'TRAITEMENT QUOTIDIEN DES ABSENCES –PNT- JOURNEE DU LUNDI 5 JANVIER 2027');
assert.equal(t.items.length, 1); assert.equal(t.notes.length, 1, 'wrong weekday is reported');
// programme messages
const P = parseProgramme(`JEUDI 31 DECEMBRE 2026 :\nQ SF2340 ALG1550 1700ELU\n SF2341 ELU1735 1845ALG.\nB738\n1846 CZL ORN 09:15 10:30\nATR 72 : 31/12/2026\nSF1500 ALG0600 0700TLM`, S);
assert.deepEqual(P.legs.map(l => l.sector), ['Q400', 'Q400', 'B738', 'ATR72']);
const RT = chain(P.legs, S); assert.equal(RT.length, 3); assert.ok(RT.find(r => r.from === 'CZL').issues.some(i => /positioned/.test(i.t)));
assert.equal(parseAH('AH 6222 ALG HME 06:30 08:10 135', S).list[0].days, '135');
assert.equal(parseCrewList('90020 OSCAR, OMAR CP 0661 00 00 20').out[0].phones[0], '0661000020');
console.log('all checks passed');
// ---- sectors: programme, feuille and TQA together
const { crossCheck } = await import('../src/lib/xcheck.js');
const act = (day, flt, route, a, b) => ({ kind: 'FLT', flt, day, start: `2027-01-0${day + 1}T${a}:00Z`, end: `2027-01-0${day + 1}T${b}:00Z`, route, dh: false, block: 100, spanDays: [day] });
const prog = (type, crews) => ({ settings: {}, months: { '2027-01': { source: 't', period: { from: '2027-01-01', to: '2027-01-31', days: 31 }, crews: crews.map(([id, name, rank, codes, acts]) => ({ id, name, rank, type, codes: Object.assign(Array(31).fill('RLH'), codes), acts })) } } });
const d3 = E.emptyDb(), sh2 = parseSheet(sheet + '\nAircraft type : B738 DH8B DH8D\n'); assert.deepEqual(sh2.sectors, ['B738', 'Q200', 'Q400']);
E.importSheet(d3, S, sh2);
d3.prog = { Q400: prog('DH8D', [['90001', 'ALPHA, ANIS', 'CP', { 4: '2374' }, [act(4, '2374', ['ALG', 'ELU', 'ALG'], '06:20', '09:20')]], ['90002', 'BRAVO, Badis', 'FO', {}, []], ['90030', 'PAPA, PAUL', 'FO', { 4: '2374' }, [act(4, '2374', ['ALG', 'ELU', 'ALG'], '06:20', '09:20')]]]),
  ATR72: prog('AT76', [['90040', 'ROMEO, RACHID', 'CP', { 4: '1500' }, [act(4, '1500', ['ALG', 'TLM', 'ALG'], '06:00', '09:00')]]]) };
E.importTqa(d3, parseTQA(rowsOfText('DH8D\tPAPA\tOPL\tCM\tPRG\tCM 03 JOURS\tBRAVO\tSBY\tSF2374\tALG-ELU'), 'TRAITEMENT QUOTIDIEN DES ABSENCES –PNT- JOURNEE DU MARDI 5 JANVIER 2027'));
let D3 = E.derive(d3, S), x = crossCheck(D3, S, d3, '2027-01-05', 'Q400');
assert.equal(x.ok, 1); assert.equal(x.rows.length, 2); assert.equal(x.open, 0, 'both differences are explained by the TQA');
x = crossCheck(D3, S, d3, '2027-01-05', 'ATR72'); assert.deepEqual(x.notCovered, ['B738', 'Q200', 'Q400']);
assert.ok(D3.all.some(l => l.flt === '1500' && l.sector === 'ATR72' && l.date === '2027-01-05'), 'a fleet missing from the feuille is shown from its programme');
assert.equal(D3.people['90040'].sector, 'ATR72'); assert.ok(!D3.all.some(l => l.date === '2027-01-05' && l.sector === 'Q400' && l.prelim), 'no double flight when the feuille covers the sector');
console.log('sector checks passed');
// ---- RULE 0: a purser or PNC is never a pilot
{
  const pil = p => ['CP', 'FO'].includes(p.rank), d = E.emptyDb(); E.importSheet(d, S, sh2);
  // a pasted list cannot turn a purser into a Captain, nor a pilot into cabin crew
  let r = E.importPeople(d, parseCrewList('90003 CHARLIE CYLIA CP\n90021 QUEBEC, QAIS PU\n90022 CA FO SIERRA, SAMI PU').out, 'Q400', false);
  assert.equal(r.n, 0); assert.equal(r.skipped.length, 2); assert.equal(d.people['90003'].rank, 'PU');
  r = E.importPeople(d, parseCrewList('90001 ALPHA, ANIS CA').out, null, true); assert.equal(r.n, 0); assert.equal(d.people['90001'].rank, 'CP');
  // a sector programme that calls her a Captain: she stays cabin crew, is reported and never proposed
  d.prog = { Q400: prog('DH8D', [['90003', 'CHARLIE CYLIA', 'CP', {}, []], ['90011', 'KILO, KARIM', 'CP', {}, []]]) };
  let x = E.derive(d, S), l = x.all.find(q => q.flt === '2374' && q.date === '2027-01-05');
  assert.equal(x.people['90003'].rank, 'PU'); assert.equal(x.people['90003'].role, 'CP'); assert.ok(E.alertsOf(x, S, d, '2027-01-05').some(a => /cabin crew, but/.test(a.t)));
  for (const rk of ['CP', 'FO']) { const C = E.candidates(x, S, d, E.rotFor(x, S, l, '90001'), rk); assert.ok([...C.list.map(q => q.p), ...C.confirm].every(pil), 'only pilots for a pilot seat'); }
  assert.ok(E.candidates(x, S, d, E.rotFor(x, S, l, '90003'), 'PU').list.every(q => q.p.rank === 'PU')); assert.ok(E.candidates(x, S, d, E.rotFor(x, S, l, '90004'), 'CA').list.every(q => !pil(q.p)));
  // a forced change is ignored
  d.changes.push({ id: 'z', date: '2027-01-05', legKeys: [l.key], outId: '90001', inId: '90003', rank: 'CP' }); x = E.derive(d, S); assert.ok(!x.legs.get(l.key).crew.some(c => c.rank === 'CP'));
  // a feuille that prints a purser as Captain does not count her as a pilot
  d.changes = []; d.prog = {}; E.importSheet(d, S, parseSheet(sheet.replace('PU 90003', 'CP 90003').replace('05/01/2027', '06/01/2027'))); x = E.derive(d, S);
  assert.equal(x.people['90003'].rank, 'PU'); assert.equal(x.people['90003'].sector, null); l = x.all.find(q => q.flt === '2374' && q.date === '2027-01-06'); assert.equal(l.crew.filter(c => c.rank === 'CP').length, 1); assert.ok(E.crewCheck(l, x.people, S).some(c => /not counted as a pilot/.test(c.t)));
  // the door of a sector
  const { onlySector } = await import('../src/sector/lib/source.js'); const R = onlySector({ crews: [{ id: '1', name: 'A', rank: 'CP', type: 'DH8D' }, { id: '2', name: 'B', rank: 'PU', type: 'DH8D' }, { id: '3', name: 'C', rank: 'FO', type: 'DH8D' }] }, 'Q400', new Set(['3'])); assert.deepEqual(R.crews.map(c => c.id), ['1']); assert.deepEqual(R.leftOut, ['B', 'C']);
  assert.equal(parseTQA(rowsOfText('PNC\tTANGO\tCP\tCM\t/\tCM\tUNIFORM\tSBY\tSF2374\tALG'), '–PNC- JOURNEE DU MARDI 5 JANVIER 2027').items[0].rank, 'CA');
  console.log('role checks passed');
}
// ---- duty days in a row, alerts and call order
{
  const { FTL } = await import('../src/sector/lib/rules.js'); const { dutyRun } = await import('../src/lib/callrules.js');
  const day = (d, a, b) => ({ kind: 'SBY', day: d, start: new Date(Date.UTC(2027, 0, d + 1, a)).toISOString(), end: new Date(Date.UTC(2027, 0, d + 1, b)).toISOString(), route: [], block: 0, spanDays: [d] });
  const mk = (duty, rest, tail = []) => { const codes = Array(31).fill('EOS'); codes[14] = 'RLH'; codes[21] = 'RLH'; codes[28] = 'RLH'; codes[7] = codes[7]; const acts = duty.map(d => { codes[d] = 'SBY'; return day(d, 6, 14); }); rest.forEach(d => { codes[d] = 'RLH'; }); return { source: 't', period: { from: '2027-01-01', to: '2027-01-31', days: 31 }, crews: [{ id: '1', name: 'A', rank: 'CP', type: 'B738', codes, acts: [...acts, ...tail] }] }; };
  const cons = (R, n) => FTL.evaluateWithHistory(R, null, {}, n).alerts.filter(a => a.rule === 'Consecutive duty days'), run = (a, n) => [...Array(n)].map((_, i) => a + i);
  assert.equal(cons(mk(run(2, 7), [9, 10])).length, 0, '7 days then 2 RLH: no alert');
  assert.equal(cons(mk(run(2, 7), [9])).length, 1, '7 days then 1 RLH: alert'); assert.equal(cons(mk(run(2, 6), [8])).length, 0); assert.equal(cons(mk(run(2, 8), [10, 11])).length, 1);
  // the last duty ends after midnight local: the programmed RLH stays a rest day
  const R = mk(run(2, 7), [9, 10]); R.crews[0].acts[6].end = '2027-01-09T23:30:00Z'; assert.equal(cons(R).length, 0, 'release after midnight');
  // end of month: answered by the next month
  const E1 = mk(run(24, 7), []), nx = c => ({ period: { from: '2027-02-01', to: '2027-02-28', days: 28 }, crews: [{ id: '1', codes: c, acts: [] }] });
  assert.equal(cons(E1)[0].sev, 'WARNING'); assert.equal(cons(E1, nx(['RLH', 'RLH'])).length, 0); assert.equal(cons(E1, nx(['RLH', 'SBY']))[0].sev, 'VIOLATION');
  // rest exactly at the minimum is respected
  const L = mk([], []); L.crews[0].codes[2] = L.crews[0].codes[3] = 'SBY'; L.crews[0].acts = [day(2, 6, 20), day(3, 8, 12)]; assert.equal(FTL.evaluate(L, { warnMarginMin: 30 }).alerts.filter(a => a.rule === 'Min rest').length, 0); L.crews[0].acts[1] = day(3, 7, 12); assert.equal(FTL.evaluate(L, {}).alerts.filter(a => a.rule === 'Min rest').length, 1);
  assert.equal(dutyRun(3, ['duty', 'duty', 'duty', 'rest', 'rest'], S).lvl, 'ok'); assert.equal(dutyRun(4, ['duty', 'duty', 'duty', 'rest'], S).lvl, 'no', 'joins two duty series'); assert.equal(dutyRun(2, ['rest'], S), null);
  // call order: EOS, available, standby, RLH, and low hours first
  const d = E.emptyDb(), fl = (dd, b) => ({ kind: 'FLT', flt: '9' + dd, day: dd, start: `2027-01-${String(dd + 1).padStart(2, '0')}T08:00:00Z`, end: `2027-01-${String(dd + 1).padStart(2, '0')}T10:00:00Z`, route: ['ALG', 'ORN', 'ALG'], dh: false, block: b, spanDays: [dd] });
  const P = (id, code, h) => [id, id + ', X', 'CP', { 9: code, 15: '915' }, [...(code === 'SBY' ? [{ ...day(9, 5, 20) }] : []), fl(15, h)]];
  d.prog = { B738: prog('B738', [['1', 'OUT, X', 'CP', { 9: '99' }, [fl(9, 100)]], P('RL', 'RLH', 10), P('S2', 'SBY', 900), P('S1', 'SBY', 300), P('AV', 'AVLB', 999), P('E2', 'EOS', 800), P('E1', 'EOS', 200)]) };
  const x = E.derive(d, S), l = x.all.find(q => q.flt === '99'), C = E.candidates(x, S, d, E.rotFor(x, S, l, '1'), 'CP');
  assert.deepEqual(C.list.map(q => q.p.id), ['E1', 'E2', 'AV', 'S1', 'S2', 'RL']); assert.equal(C.list[0].hours, 200);
  console.log('duty days, alerts and call order checks passed');
}
// ---- cabin crew programme, duties changed by hand, and what must be checked
{
  const CD = await import('../src/lib/cabinduty.js'), X = await import('../src/lib/xcheck.js'), d = E.emptyDb(); E.importSheet(d, S, sh2);
  const sheetCab = act(4, '2374', ['ALG', 'ELU', 'ALG'], '06:20', '09:20');
  d.prog = { CABIN: prog('', [['90003', 'CHARLIE CYLIA', 'PU', { 4: '2374' }, [sheetCab]], ['90004', 'DELTA DALIA', 'CA', { 4: 'SBY' }, []]]), Q400: prog('DH8D', [['90001', 'ALPHA, ANIS', 'CP', { 4: '2374', 6: '2400' }, [sheetCab, act(6, '2400', ['ALG', 'ORN', 'ALG'], '10:00', '13:00')]], ['90002', 'BRAVO, Badis', 'FO', { 4: '2374' }, [sheetCab]]]) };
  const get = () => { const D = E.derive(d, S); return { D, L: X.mustCheck(D, S, d, { sectors: ['CABIN', 'Q400'], viewed: '2027-01-05', from: '2027-01-05' }) }; };
  let { D, L } = get(); const q = L.filter(i => i.date === '2027-01-05'); assert.deepEqual(q.map(i => i.id), ['90004']);
  assert.ok(L.some(i => i.date === '2027-01-07' && /2400.*no cabin crew/.test(i.t)), 'pilots programmed without cabin crew');
  // "Checked" removes it; a different mismatch comes back
  d.checked = { [q[0].sig]: 'x' }; assert.ok(!get().L.some(i => i.id === '90004' && i.date === '2027-01-05')); d.checked = {};
  // correcting the duty from the feuille removes it too
  let R = d.prog.CABIN.months['2027-01']; R = CD.setDuty(R, D.people['90004'], '2027-01-05', CD.dutyFromSheet(D, '90004', '2027-01-05'), S); d.prog.CABIN.months['2027-01'] = R; assert.ok(!get().L.some(i => i.id === '90004' && i.date === '2027-01-05')); assert.equal(Object.keys(R.edits).length, 1);
  // pasted duties; a pilot is refused
  ({ D } = get()); const P = CD.parseDuties('90003 07/01 2400\n90004 07/01 SBY 05:00 15:00\n90004 08/01-09/01 RLH\n90001 07/01 RLH\n90003 07/01 9999\nzzz', { D, year: 2027, find: () => null });
  assert.equal(P.out.length, 4); assert.equal(P.bad.length, 3); assert.ok(/is a pilot/.test(P.bad[0].why)); assert.deepEqual(P.out[0].duty.route, ['ALG', 'ORN', 'ALG']); assert.throws(() => CD.setDuty(R, D.people['90001'], '2027-01-07', { code: 'RLH' }, S));
  for (const x of P.out) R = CD.setDuty(R, x.p, x.date, x.duty, S); d.prog.CABIN.months['2027-01'] = R; L = get().L; assert.ok(L.some(i => /2400.*cabin crew 1 of 2/.test(i.t)));
  assert.equal(R.crews.find(c => c.id === '90004').codes[8], 'RLH');
  // a newer programme of the month, with my changes kept
  assert.equal(CD.reapply(prog('', [['90003', 'C', 'PU', {}, []], ['90004', 'D', 'CA', {}, []]]).months['2027-01'], R.edits, D.people, S).crews[0].codes[6], '2400');
  console.log('cabin crew update and must-be-checked checks passed');
}
// ---- weather
{
  const W = await import('../src/lib/wx.js'), now = Date.parse('2026-12-29T21:40:00Z'), h = s => Date.parse(s + ':00Z');
  const m = W.readMetar('DAAG 292130Z 16002KT 8000 FEW013 09/07 Q1026=', now); assert.equal(m.t, h('2026-12-29T21:30')); assert.equal(m.vis, 8000); assert.equal(m.temp, 9); assert.equal(m.qnh, 1026); assert.equal(W.level(m), 0);
  assert.equal(W.readMetar('DAAT 292100Z 01004KT CAVOK 09/M10 Q1024', now).dew, -10); assert.equal(W.level(W.readMetar('DAOF 292100Z 09028G38KT 0800 BLSA VV003 20/M02 Q1012', now)), 2);
  const t = W.readTaf('TAF DAAG 291700Z 2918/3018 VRB02KT 9999 FEW023 PROB30 3002/3008 4000 BR BECMG 3010/3012 22010KT=', now); assert.equal(t.to, h('2026-12-30T18:00')); assert.equal(t.groups.length, 3);
  let a = W.at(t, h('2026-12-30T05:00')); assert.equal(a.level, 1); assert.match(W.say(a.bad), /30% chance of mist, 4000 m/); a = W.at(t, h('2026-12-30T13:00')); assert.equal(a.level, 0); assert.equal(a.base.wind.spd, 10); assert.equal(W.at(t, h('2026-12-31T05:00')), null);
  const f = W.readTaf('TAF AMD DABC 311700Z 3118/0118 00000KT 9999 SCT020 TEMPO 0100/0106 0400 FG VV001 FM010800 27015KT CAVOK', h('2026-12-31T20:00')); assert.equal(f.to, h('2027-01-01T18:00')); a = W.at(f, h('2027-01-01T03:00')); assert.equal(a.level, 2); assert.match(W.say(a.bad), /at times fog, 400 m, ceiling 100 ft/); assert.equal(W.at(f, h('2027-01-01T09:00')).level, 0);
  assert.equal(W.wxWord('+TSRA'), 'heavy thunderstorm with rain'); assert.equal(W.wxWord('VCTS'), 'thunderstorm nearby'); assert.equal(W.wxWord('FEW023'), null); assert.equal(W.wxWord('BLSA'), 'blowing sand');
  const legs = [{ key: 'k', flt: '1', route: ['ALG', 'CZL'], arr: 'CZL', eta: h('2027-01-01T03:00') }], n2 = h('2026-12-31T20:00'), wx = { m: {}, t: { DABC: f.raw } }; assert.equal(W.wxAlerts(legs, wx, n2).length, 1); assert.equal(W.destinations(legs, wx, n2)[0].level, 2); assert.equal(W.icao('DAEF'), 'DAEF');
  console.log('weather checks passed');
}
// ---- new programme of a sector
{
  const { optimize } = await import('../src/lib/optimize.js'), { syn } = await import('./synthetic.mjs'), fix = ['CONG', 'CRM', 'ROFF', 'SIM'];
  const key = L => L.flatMap(c => c.acts.map(x => c.rank + (x.flt || x.kind) + x.start + x.end)).sort().join();
  for (const [a, b, type, seed, n] of [[14, 13, 'B738', 7, 6], [8, 8, 'DH8D', 11, 4], [4, 3, 'DH8B', 5, 2]]) {
    const R = syn(a, b, type, '2027-01-01', 31, seed, n), copy = JSON.stringify(R), r = optimize({ '2027-01': R }, {}, '2027-01-11'), N = r.crews.map(c => c.line); assert.equal(JSON.stringify(R), copy, 'the loaded programme is not modified');
    assert.ok(r.ok && r.moves > 0); assert.equal(key(R.crews), key(N), 'same flights, same rank');
    for (const c of R.crews) { const x = r.crews.find(q => q.id === c.id), m = x.line; assert.deepEqual(m.codes.slice(0, 10), c.codes.slice(0, 10)); assert.deepEqual(m.acts.filter(q => q.day < 10), c.acts.filter(q => q.day < 10)); c.codes.forEach((k, d) => { if (fix.includes(k)) assert.equal(m.codes[d], k); }); c.acts.filter(q => q.mark).forEach(q => assert.ok(m.acts.includes(q) || m.acts.some(z => z.mark && z.start === q.start)));
      assert.ok(x.after.viol.length <= x.before.viol.length); const ds = m.acts.flatMap(q => q.spanDays); assert.equal(new Set(ds).size, ds.length, 'one duty a day'); }
    for (const k of ['CP', 'FO']) { const p = r.spread('before', k, 'h'), q = r.spread('after', k, 'h'); assert.ok(q.max - q.min <= p.max - p.min); }
    assert.ok(optimize({ '2027-01': R }, {}, '2027-01-11', { stick: 1 }).changed <= r.changed);
  }
  const J = syn(4, 4, 'DH8D'), r = optimize({ '2027-01': J }, {}, '2027-02-05'); assert.equal(r.ok, false); assert.equal(r.why, 'short'); assert.equal(optimize({}, {}, '2027-01-11').why, 'none');
  const F2 = syn(6, 6, 'DH8D', '2027-02-01', 28, 3, 3), two = optimize({ '2027-01': syn(6, 6, 'DH8D', '2027-01-01', 31, 11, 3), '2027-02': F2 }, {}, '2027-01-25'); assert.ok(two.ok && two.to === '2027-02-28' && two.viol[1] <= two.viol[0]);
  console.log('new programme checks passed');
}
