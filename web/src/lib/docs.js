/* Readers for the daily documents. Pure functions: text in, data out.
   - AIMS "Duty Sheet" (feuille de mouvement PN), from the PDF or from copied text
   - TQA J-1 PNT / PNC (traitement quotidien des absences), from the Word table or from copied text
   All times in the duty sheet are UTC and are kept as UTC milliseconds. */
import { sectorOfType } from './config.js';

const MIN = 6e4, DAY = 864e5;
const HM = '\\d{1,2}:\\d{2}';
const POS = 'CP|FO|PU|SA|CA|CC|STG';
const CODES = ['RLH', 'ROFF', 'EOS', 'SBY', 'ASBY', 'AVLB', 'OWN', 'TEMP', 'DA', 'SIM', 'SIMI', 'QTB', 'VMC', 'VM', 'BUR', 'CM', 'CA', 'CONG', 'INPV', 'CRM', 'DGR', 'TRG', 'OFF', 'ABS', 'LPC', 'OPC', 'GND', 'CRS', '/'];
const MONTHS = { JANVIER: 1, FEVRIER: 2, MARS: 3, AVRIL: 4, MAI: 5, JUIN: 6, JUILLET: 7, AOUT: 8, SEPTEMBRE: 9, OCTOBRE: 10, NOVEMBRE: 11, DECEMBRE: 12, JANUARY: 1, FEBRUARY: 2, MARCH: 3, APRIL: 4, MAY: 5, JUNE: 6, JULY: 7, AUGUST: 8, SEPTEMBER: 9, OCTOBER: 10, NOVEMBER: 11, DECEMBER: 12,
  JAN: 1, FEB: 2, FEV: 2, MAR: 3, APR: 4, AVR: 4, JUN: 6, JUL: 7, AUG: 8, AOU: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
export const MONTH_WORDS = MONTHS;
export const WDAYS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];
const two = n => String(n).padStart(2, '0');
export const plain = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const mins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const day0 = iso => Date.parse(iso + 'T00:00:00Z');
export const isoOf = ms => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso, n) => isoOf(day0(iso) + n * DAY);

/* PDF text items -> lines, top to bottom; a wide gap becomes three spaces so columns stay apart */
export function linesOf(page) {
  const words = [];
  for (const it of page.items) {
    if (!it.str || !it.str.trim()) continue;
    const cw = it.w / it.str.length, re = /\S+/g; let m;
    while ((m = re.exec(it.str))) words.push({ t: m[0], x0: it.x + m.index * cw, x1: it.x + (m.index + m[0].length) * cw, y: page.height - it.y });
  }
  words.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const rows = [];
  for (const w of words) { const r = rows[rows.length - 1]; if (r && Math.abs(r.y - w.y) < 3) r.w.push(w); else rows.push({ y: w.y, w: [w] }); }
  return rows.map(r => { r.w.sort((a, b) => a.x0 - b.x0); let s = '', px = null; for (const w of r.w) { s += (px == null ? '' : w.x0 - px > 9 ? '   ' : ' ') + w.t; px = w.x1; } return s; });
}

/* "0661 00 00 01 0770000002" -> ["0661000001", "0770000002"] */
export function phones(s) {
  const out = []; let d = (s || '').replace(/\D/g, '');
  while (d) { const m = d.match(/^(0[5-7]\d{8}|0[1-4]\d{7})/); if (!m) break; out.push(m[1]); d = d.slice(m[1].length); }
  return out;
}

export function kindOf(text) {
  const u = plain(text).toUpperCase();
  if (/DUTY\s+SHEET/.test(u) || (/\bREPT\b/.test(u) && /\bCKOUT\b/.test(u))) return 'sheet';
  if (/TRAITEMENT\s+QUOTIDIEN|PN\s+PREVU|PN\s+REMPLACEMENT/.test(u)) return 'tqa';
  if (/CREW\s+SCHEDULE/.test(u) && /FROM\s*:?\s*\d{2}\/\d{2}\/\d{4}/.test(u)) return 'month';
  if (text.split('\n').filter(l => /^\s*[A-Z]{3,4}\s+(?:[A-Za-z]{1,4}\s+)?(?:CP|FO|PU|SA|CA|STG)\s+\d{3,6}\s+.*\d\d:\d\d\s+\d\d:\d\d/.test(l) || /\d{3,4}\s+[A-Z]{3,4}\*?\s+[A-Z]{3,4}\s+\d\d:\d\d\s+\d\d:\d\d.*\b(CP|FO|CA|PU)\s+\d{4,5}\b/.test(l)).length) return 'sheet';
  if (text.split('\n').some(l => l.split(/\t|\s{2,}|\|/).length >= 6 && /^\s*(B?73\w|Q?[24]00|ATR|AT7|DH8|PNC|PNT)/i.test(l))) return 'tqa';
  return null;
}

/* ------------------------------------------------------------------ duty sheet */
const RE_LEG = new RegExp(`^\\s*(?:([A-Z]{2,3})\\s*)?(\\d{3,4}[A-Z]?)\\s+([A-Z]{3,4})\\s?(\\*?)\\s+([A-Z]{3,4})\\s?(\\*?)\\s+(${HM})\\s+(${HM})(?:\\s+(7T-?[A-Z]{3}))?(?:\\s+(.*))?$`);
const RE_CREW = new RegExp(`^\\s*([A-Z]{3,4})\\s+(?:([A-Za-z]{1,4})\\s+)?(${POS})\\s+(\\d{3,6})\\s+(.+)$`);
const RE_GND = new RegExp(`^\\s*([A-Z]{2,5})\\s+([A-Z]{3,4})\\s+([A-Z]{3,4})(?:\\s+(${HM})\\s+(${HM}))?\\s+(\\S.*)$`);
const RE_NEXT = new RegExp(`(?:^|\\s)(/|[A-Z]{2,5}|(?:[A-Z]{2}\\s+)?\\d{3,4}[A-Z]?)\\s+(${HM})\\s+((?:[A-Z]{3,4}\\s+)*)(${HM})\\s*$`);
const RE_NEXT0 = new RegExp(`(?:^|\\s)((?:[A-Z]{2}\\s+)?\\d{4}[A-Z]?)((?:\\s+[A-Z]{3,4})+)\\s*$`);

function crewRow(line) {
  const m = line.match(RE_CREW); if (!m) return null;
  let [, base, mark, rank, id, rest] = m;
  rest = rest.replace(/(\.\s?){4,}.*$/, '').replace(/-\s?N\s?-/g, '').trimEnd();
  const c = { base, mark: mark || '', rank, id, name: '', repT: null, relT: null, phones: [], next: null };
  let tail;
  const t = rest.match(new RegExp(`^(\\D+?)\\s+(${HM})\\s+(${HM})(?:\\s+(.*))?$`));
  if (t) { c.name = t[1]; c.repT = t[2]; c.relT = t[3]; tail = t[4] || ''; } else tail = null;
  if (tail != null) {
    const n = tail.match(RE_NEXT);
    if (n) { c.next = { code: n[1].replace(/\s+/g, ' '), repT: n[2], route: n[3].trim().split(/\s+/).filter(Boolean), relT: n[4] }; tail = tail.slice(0, n.index); }
    c.phones = phones(tail);
  } else {
    let s = rest;
    const n = s.match(RE_NEXT0);
    if (n) { c.next = { code: n[1].replace(/\s+/g, ' '), route: n[2].trim().split(/\s+/) }; s = s.slice(0, n.index); }
    else { const w = s.trim().split(/\s+/), k = w[w.length - 1]; if (w.length > 2 && CODES.includes(k)) { c.next = { code: k, route: [] }; s = s.replace(/\s*\S+\s*$/, ''); } }
    const p = s.search(/\s\d/); if (p > 0) { c.phones = phones(s.slice(p)); s = s.slice(0, p); }
    c.name = s;
  }
  c.name = c.name.replace(/\s+/g, ' ').replace(/,(\S)/, ', $1').trim();
  return c;
}

export function parseSheet(text) {
  const dm = text.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!dm) throw new Error('No date found (dd/mm/yyyy). Copy the page from its first line, with the date.');
  const date = `${dm[3]}-${dm[2]}-${dm[1]}`, t0 = day0(date);
  const g = text.match(/Generated on\s+(\w{3})\w*\s+(\d{1,2}),?\s+(\d{4})\s+(\d{1,2}:\d{2})/i);
  const issued = g ? `${g[3]}-${two(MONTHS[g[1].toUpperCase()] || 1)}-${two(+g[2])} ${g[4]}` : null;
  // "Aircraft type : B738 DH8B DH8D": the fleets this sheet covers (none printed = all)
  const ty = (text.match(/Aircraft\s+type\s*:\s*([^\n]+)/i) || [])[1], sectors = ty && !/\ball\b/i.test(ty) ? [...new Set(ty.split(/[\s,]+/).map(sectorOfType).filter(Boolean))] : null;
  const blocks = [], unread = [];
  let cur = null;
  const at = (ref, hhmm) => { let t = t0 + mins(hhmm) * MIN; while (t < ref) t += DAY; return t; };
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\u00a0/g, ' ').trimEnd();
    if (!line.trim() || /^(Tassili|Domestic|Detailed|FLT\s+DEP|Date:|Generated|Selected|Base\s*:|Aircraft type|Position\s*:|\s*-\s?N\s?-\s*$|\[page|\d{2}\/\d{2}\/\d{4}\s*$|\s*Duty Sheet|\s*(\. ?){4,}\s*$)/.test(line.trim())) return;
    let m;
    if ((m = line.match(RE_LEG))) {
      const [, al, num, dep, st1, arr, st2, std, sta, reg, rest] = m;
      const crew = rest ? crewRow(rest) : null;
      const L = cur && cur.kind === 'FLT' ? cur.legs[cur.legs.length - 1] : null;
      const follows = L && L.arr === dep && at(L.sta, std) - L.sta < 12 * 60 * MIN && mins(std) !== mins(L.stdT) &&
        (mins(std) >= mins(L.staT) || L.sta >= t0 + DAY * .7) ;
      const sameCrew = !crew || !cur || !cur.crew.length || crew.repT === cur.crew[0].repT;
      if (!L || (reg && !(follows && sameCrew && (!crew || cur.crew.length)))) { cur = { kind: 'FLT', legs: [], crew: [] }; blocks.push(cur); }
      const prev = cur.legs[cur.legs.length - 1];
      const s = at(prev ? prev.sta : t0, std), e = at(s, sta);
      cur.legs.push({ flt: (al && al !== 'SF' ? al + ' ' : '') + num, dep, arr, dh: !!(st1 || st2), std: s, sta: e, stdT: std, staT: sta, reg: reg ? reg.replace(/^7T-?/, '7T-') : prev ? prev.reg : null });
      if (crew) cur.crew.push(crew); else if (rest && !/^\s*(-\s?N\s?-)?\s*(\. ?)*$/.test(rest)) unread.push({ line: i + 1, text: line.trim() });
      return;
    }
    const c = crewRow(line);
    if (c) { if (cur) cur.crew.push(c); else unread.push({ line: i + 1, text: line.trim() }); return; }
    if ((m = line.match(RE_GND)) && crewRow(m[6])) {
      cur = { kind: m[1], at: m[2], sT: m[4] || null, eT: m[5] || null, crew: [crewRow(m[6])] }; blocks.push(cur); return;
    }
    unread.push({ line: i + 1, text: line.trim() });
  });
  // clock times -> UTC instants
  for (const b of blocks) for (const c of b.crew) {
    if (c.repT) {
      const first = b.kind === 'FLT' ? b.legs[0].std : b.sT ? t0 + mins(b.sT) * MIN : t0;
      c.rep = t0 + mins(c.repT) * MIN; if (c.rep > first) c.rep -= DAY;
      const last = b.kind === 'FLT' ? b.legs[b.legs.length - 1].sta : c.rep;
      c.rel = at(last, c.relT);
    }
    if (c.next && c.next.repT && !(c.next.repT === '00:00' && c.next.relT === '00:00')) {
      c.next.rep = t0 + DAY + mins(c.next.repT) * MIN;
      c.next.rel = t0 + DAY + mins(c.next.relT) * MIN; if (c.next.rel <= c.next.rep) c.next.rel += DAY;
    }
  }
  const people = new Set(blocks.flatMap(b => b.crew.map(c => c.id)));
  if (!blocks.length) throw new Error('No flight or crew line could be read in this duty sheet.');
  return { kind: 'sheet', date, issued, sectors: sectors && sectors.length ? sectors : null, blocks, unread, stats: { people: people.size, flights: blocks.filter(b => b.kind === 'FLT').length } };
}

/* ------------------------------------------------------------------ TQA (absences) */
export const clean = s => plain(s).toUpperCase().replace(/[^A-Z]/g, '');
export function parseTQA(rows, title) {
  const T = plain(title).toUpperCase();
  const m = T.match(new RegExp(`(?:(${WDAYS.join('|')})\\s+)?(\\d{1,2})\\s+(${Object.keys(MONTHS).join('|')})\\s+(\\d{4})`));
  const date = m ? `${m[4]}-${two(MONTHS[m[3]])}-${two(+m[2])}` : null;
  const real = date && WDAYS[new Date(day0(date)).getUTCDay()];
  const notes = [];
  if (m && m[1] && m[1] !== real) notes.push(`The title says ${m[1]} but ${two(+m[2])}/${two(MONTHS[m[3]])}/${m[4]} is a ${real}: the date was kept.`);
  const pnt = /[-–]\s*PNT/.test(T), pnc = /[-–]\s*PNC/.test(T);
  const items = [], unread = [];
  for (const r0 of rows) {
    const r = r0.map(c => (c || '').replace(/\s+/g, ' ').trim());
    if (!r.some(Boolean) || /SECTEUR/i.test(r[0]) || r.some(c => /^(NOMS|DEST)$/i.test(c))) continue;
    let x;
    if (r.length >= 10) x = { sec: r[0], name: r[1], rank: r[2], code: r[3], src: r[4], why: r[5], repl: r[6], pos: r[7], flt: r[8], dest: r[9] };
    else {   // copied text that lost its empty cells: work from the flight number outwards
      const c = r.filter(Boolean), v = c.findIndex((k, i) => i > 1 && /^(SF|AH|DTH)?\s?\d{3,4}(\/.*)?$/i.test(k));
      if (v < 0 && c.length < 4) { if (c.length > 1) unread.push(c.join(' ')); continue; }
      const head = c.slice(0, v < 0 ? c.length : Math.max(2, v - 2)), rk = /^(CDB|OPL|CP|FO|CC|PNC|PU|CA|SA)$/i.test(head[2] || '') && head.length > 3 ? 1 : 0;
      x = { sec: head[0], name: head[1], rank: rk ? head[2] : '', code: head[2 + rk] || '', src: head[3 + rk] || '', why: head.slice(4 + rk).join(' ') || '', repl: v < 0 ? '' : c[v - 2] || '', pos: v < 0 ? '' : c[v - 1] || '', flt: v < 0 ? '' : c[v], dest: c.slice(v + 1).join(' ') };
    }
    if (!x.name || !/[A-Z]{3}/i.test(x.name)) continue;
    const days = (x.why.match(/(\d{1,3})\s*JOURS?/i) || [])[1];
    const cabin = pnc || /PNC/i.test(x.sec);
    items.push({ ...x, cabin, sector: cabin ? null : sectorOfType(x.sec.replace(/[\s-]/g, '')), fltNo: x.flt.replace(/^SF\s?/i, '').replace(/^AH\s?/i, 'AH '), rank: cabin ? (/^(PU|CC)$/i.test(x.rank) ? 'PU' : 'CA') : /CDB|CP/i.test(x.rank) ? 'CP' : /OPL|FO/i.test(x.rank) ? 'FO' : '', days: days ? +days : 1 });
  }
  if (!date) throw new Error('No date found in this absence sheet ("JOURNEE DU DIMANCHE 27 DECEMBRE 2026").');
  return { kind: 'tqa', date, group: pnt ? 'PNT' : pnc ? 'PNC' : items.some(i => i.cabin) ? 'PNC' : 'PNT', items, notes, unread };
}
export const rowsOfText = t => t.split(/\r?\n/).filter(l => l.trim()).map(l => l.includes('\t') ? l.split('\t') : l.split(/\s{2,}|\s*\|\s*/));

/* ------------------------------------------------------------------ simple crew list: "40000 NAME, FIRST CP 0661000000" */
export function parseCrewList(text) {
  const out = [], unread = [];
  text.split(/\r?\n/).forEach((l, i) => {
    if (!l.trim()) return;
    const id = (l.match(/\b(\d{4,6})\b(?!\d)/) || [])[1];
    // the position is the last one written in capitals: "CA" or "FO" inside a name does not count
    const all = [...l.matchAll(/(?<![\w/])(CP|CDB|CPT|FO|OPL|F\/O|PU|CC|SA|CA|PNC|STG)(?![\w/])/g)].map(m => m[1]), rk = all[all.length - 1];
    if (!id) { if (!/nom|name|matricule|id/i.test(l)) unread.push({ line: i + 1, text: l.trim() }); return; }
    const after = l.slice(l.indexOf(id) + id.length);
    const ph = phones((after.match(/0[1-7][\d\s.-]{7,}/) || [''])[0]);
    const name = l.replace(id, ' ').replace(/0[1-7][\d\s.-]{7,}/g, ' ').replace(/\b(CP|CDB|CPT|FO|OPL|F\/O|PU|CC|SA|CA|PNC|STG|ALG|B738|DH8\w|Q[24]00|ATR\w*|AT7\w)\b/gi, ' ').replace(/[;|\t]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s.-]+$/g, '');
    const isP = k => /^(CP|CDB|CPT|FO|OPL|F\/O)$/.test(k); if (all.some(isP) && !all.every(isP)) { unread.push({ line: i + 1, text: l.trim(), why: 'pilot and cabin positions on the same line' }); return; }
    if (!/[A-Za-z]{2}/.test(name)) { unread.push({ line: i + 1, text: l.trim() }); return; }
    const R = (rk || '').toUpperCase();
    out.push({ id, name, rank: /CP|CDB|CPT/.test(R) ? 'CP' : /FO|OPL|F\/O/.test(R) ? 'FO' : R === 'PNC' ? 'CA' : R || null, phones: ph });
  });
  return { out, unread };
}
