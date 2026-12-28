/* Programme messages (telex, email, copied text or PDF text) -> flights -> rotations, sector by sector. */
import { sectorOfType } from './config.js';
import { plain, WDAYS, MONTH_WORDS, day0, isoOf } from './docs.js';
import { MIN, HOUR, DAY, fdpMax, sectorOfReg, dur } from './engine.js';

const two = n => String(n).padStart(2, '0');
const hm = s => { const d = s.replace(/\D/g, '').padStart(4, '0'); return +d.slice(0, 2) * 60 + +d.slice(2); };
const T = '\\d{1,2}[:Hh]\\d{2}|\\d{4}';
const reDay = new RegExp(`(?:${WDAYS.join('|')})?\\s*(\\d{1,2})\\s*(${Object.keys(MONTH_WORDS).sort((a, b) => b.length - a.length).join('|')})\\.?\\s*(\\d{4}|\\d{2})\\b`);
const reNum = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/;
const reA = new RegExp(`(?:\\b([A-Z]{2,3})\\s?)?(?<!\\d)(\\d{3,4}[A-Z]?)\\s+([A-Z]{3,4})\\s*(${T})\\s*[-/]?\\s*(${T})\\s*([A-Z]{3,4})\\b`);          // SF2340 ALG1550 1700ELU
const reB = new RegExp(`(?:\\b([A-Z]{2,3})\\s?)?(?<!\\d)(\\d{3,4}[A-Z]?)\\s+([A-Z]{3,4})\\s*[-/ ]\\s*([A-Z]{3,4})\\s+(${T})\\s*[-/ ]\\s*(${T})`);     // 2340 ALG ELU 15:50 17:00

export function sectorIn(line) {
  const u = line.toUpperCase();
  if (/\b(B?73[78]\w{0,2}|B738|BOEING|738\s?NG)\b/.test(u)) return 'B738';
  if (/\b(Q\s?400|DH8D|DH4|DASH\s?8?\s?-?\s?Q?400)\b/.test(u)) return 'Q400';
  if (/\b(Q\s?200|DH8B|DH2|DASH\s?8?\s?-?\s?Q?200)\b/.test(u)) return 'Q200';
  if (/\b(ATR\s?-?\s?\d*|AT7\w|AT76)\b/.test(u)) return 'ATR72';
  if (/^\s*Q\s/.test(u)) return 'Q400';
  return null;
}

export function parseProgramme(text, S, { date: defDate = null, sector: defSector = null } = {}) {
  const up = plain(text || '').toUpperCase().replace(/[«»"]/g, ' ');
  const local = /\b(HORLOC|HEURES?\s+LOCALES?|HL|LOCAL\s+TIME|LT)\b/.test(up) && !/\b(HORTU|HEURES?\s+TU|UTC|GMT)\b/.test(up);
  const legs = [], unread = []; let date = defDate, sector = defSector, dated = false;
  up.split(/\r?\n/).forEach((raw, i) => {
    let ln = raw.trim(); if (!ln || /^[-=_*\s:.]+$/.test(ln)) return;
    let m;
    if ((m = ln.match(reDay))) { date = `${m[3].length < 4 ? 20 + m[3] : m[3]}-${two(MONTH_WORDS[m[2]])}-${two(+m[1])}`; dated = true; ln = ln.replace(m[0], ' '); }
    else if ((m = ln.match(reNum))) { date = `${m[3].length < 4 ? 20 + m[3] : m[3]}-${two(+m[2])}-${two(+m[1])}`; dated = true; ln = ln.replace(m[0], ' '); }
    const reg = (ln.match(/\b7T-?\s?([A-Z]{3})\b/) || [])[1], sx = (reg && sectorOfReg(S, '7T-' + reg)) || sectorIn(ln); if (sx) sector = sx;
    const a = ln.match(reA), b = a ? null : ln.match(reB);
    if (!a && !b) { if (/\d{3,4}/.test(ln) && /\b[A-Z]{3}\d{4}|\d{4}[A-Z]{3}|\d\d:\d\d/.test(ln)) unread.push({ line: i + 1, text: raw.trim() }); return; }
    const [al, flt, dep, arr, std, sta] = a ? [a[1], a[2], a[3], a[6], a[4], a[5]] : [b[1], b[2], b[3], b[4], b[5], b[6]];
    if (!date) { unread.push({ line: i + 1, text: raw.trim(), why: 'no date before this flight' }); return; }
    const base = day0(date) - (local ? S.tzOffsetH * HOUR : 0);
    let s = base + hm(std) * MIN, e = base + hm(sta) * MIN; if (e <= s) e += DAY;
    const p = legs[legs.length - 1]; if (p && p.date === date && p.arr === dep && s < p.sta && p.sta - s > 6 * HOUR) { s += DAY; e += DAY; }
    legs.push({ date, flt: (al && !['SF', 'DTH', 'Q'].includes(al) ? al + ' ' : '') + flt, dep, arr, std: s, sta: e, reg: reg ? '7T-' + reg : null, sector });
  });
  return { legs, unread, local, dated };
}

/* legs of a day and sector that follow each other = one rotation */
export function chain(legs, S) {
  const out = [], used = new Set(), L = [...legs].sort((a, b) => a.std - b.std);
  for (const f of L) {
    if (used.has(f)) continue; const c = [f]; used.add(f);
    for (let cur = f; ;) { const n = L.find(l => !used.has(l) && l.date === cur.date && l.sector === cur.sector && l.dep === cur.arr && l.std >= cur.sta && (!l.reg || !cur.reg || l.reg === cur.reg)); if (!n) break; c.push(n); used.add(n); cur = n; }
    out.push(rotation(c, S));
  }
  return out;
}
export function rotation(L, S) {
  const a = L[0], z = L[L.length - 1], rep = a.std - S.reportMin * MIN, rel = z.sta + S.postMin * MIN, fdp = (z.sta - rep) / MIN, max = fdpMax(S, L.length), issues = [];
  L.forEach((l, i) => {
    const b = (l.sta - l.std) / MIN; if (b < 20 || b > 300) issues.push({ lvl: 'warn', t: `${l.flt}: block time ${dur(b)} looks wrong` });
    const n = L[i + 1]; if (n && (n.std - l.sta) / MIN < S.turnMin) issues.push({ lvl: 'no', t: `${l.arr}: only ${dur((n.std - l.sta) / MIN)} on the ground between ${l.flt} and ${n.flt}` });
  });
  if (fdp > max) { issues.push({ lvl: 'no', t: `Flight duty ${dur(fdp)} is over the maximum ${dur(max)} for ${L.length} sectors: split it between two crews` }); }
  if (a.dep !== S.base) issues.push({ lvl: 'warn', t: `Starts at ${a.dep}, not ${S.base}: the crew must be positioned` });
  if (z.arr !== S.base) issues.push({ lvl: 'warn', t: `Ends at ${z.arr}: night stop or return to ${S.base}` });
  return { key: `${a.date}-${a.sector || '?'}-${a.flt}-${a.std}`, date: a.date, sector: a.sector, legs: L, legKeys: [], std: a.std, rep, rel, end: z.sta, from: a.dep, to: z.arr, sectors: L.length, route: [a.dep, ...L.map(l => l.arr)], flt: [...new Set(L.map(l => l.flt))].join(' / '), fdp, fdpMax: max, issues };
}

/* Air Algerie timetable pasted by the user: "AH 6222 ALG HME 06:30 08:10 12345" (days 1=Mon .. 7=Sun, optional) */
export function parseAH(text, S) {
  const P = parseProgramme(text, S, { date: '2000-01-03' });
  const days = {}; (text || '').split(/\r?\n/).forEach(l => { const m = plain(l).toUpperCase().match(reB) || plain(l).toUpperCase().match(reA), d = l.trim().match(/(?:^|\s)([1-7]{1,7})\s*$/); if (m && d) days[m[2]] = d[1]; });
  return { unread: P.unread, list: P.legs.map(l => ({ flt: 'AH ' + l.flt.replace(/^\D+/, ''), dep: l.dep, arr: l.arr, std: Math.round((l.std - day0(isoOf(l.std))) / MIN), sta: Math.round((l.sta - day0(isoOf(l.sta))) / MIN), date: P.dated ? l.date : null, days: days[l.flt.replace(/^\D+/, '')] || null })) };
}
