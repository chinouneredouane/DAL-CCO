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
