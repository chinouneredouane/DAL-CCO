/* Cabin crew duties: change a day by hand, or from pasted lines. Pure functions on the monthly programme. */
import { day0, addDays, isoOf, plain } from './docs.js';
import { isPilot } from './config.js';
import { MIN, DAY, zt } from './engine.js';
const two = n => String(n).padStart(2, '0');
export const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
export const blankMonth = (ym, people) => { const n = lastDay(ym); return { source: 'typed by hand', manual: true, importedAt: new Date().toISOString(), period: { from: `${ym}-01`, to: `${ym}-${two(n)}`, days: n }, timesUTC: true, crews: people.map(p => ({ id: p.id, name: p.name, rank: p.rank, type: '', codes: Array(n).fill(''), acts: [] })) }; };
const iso = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';

/* duty: { code, start?, end? } or { flt, route, std, sta, dh?, block? } with times in UTC milliseconds; null empties the day */
export function setDuty(R, person, date, duty, S) {
  const i = Math.round((day0(date) - day0(R.period.from)) / DAY); if (i < 0 || i >= R.period.days) throw new Error(`${date} is outside this programme`);
  if (isPilot(person.rank)) throw new Error(`${person.name} is a pilot: pilots are updated in their sector`);
  const N = { ...R, crews: R.crews.map(c => c.id === person.id ? { ...c, codes: [...c.codes], acts: c.acts.filter(a => a.day !== i) } : c), edits: { ...(R.edits || {}) } };
  let c = N.crews.find(x => x.id === person.id); if (!c) { c = { id: person.id, name: person.name, rank: person.rank, type: '', codes: Array(R.period.days).fill(''), acts: [] }; N.crews.push(c); }
  if (c.codes[i + 1] === '>') c.codes[i + 1] = '';
  c.codes[i] = '';
  if (duty && duty.flt) {
    const pad = R.timesAreDuty ? 1 : 0, multi = duty.route.length - 1;
    c.codes[i] = duty.flt;
    c.acts.push({ kind: 'FLT', flt: duty.flt, day: i, start: iso(duty.std - pad * S.reportMin * MIN), end: iso(duty.sta + pad * S.postMin * MIN), route: duty.route, dh: !!duty.dh, mark: '', own: false, edited: true, spanDays: [i],
      block: duty.dh ? 0 : duty.block ?? Math.max(0, Math.round((duty.sta - duty.std) / MIN) - 40 * (multi - 1)) });   // several legs without their times: 40 min on the ground at each stop
    if (isoOf(duty.sta) > date && i + 1 < R.period.days && !c.codes[i + 1]) c.codes[i + 1] = '>';
  } else if (duty) { c.codes[i] = duty.code; if (duty.start != null) c.acts.push({ kind: duty.code, day: i, start: iso(duty.start), end: iso(duty.end), route: [], dh: false, block: 0, mark: '', own: false, edited: true, spanDays: [i] }); }
  c.acts.sort((a, b) => a.start.localeCompare(b.start));
  N.edits[`${person.id}|${date}`] = duty; return N;
}
/* put the hand-made changes back on a newer programme of the same month */
export const reapply = (R, edits, people, S) => Object.entries(edits || {}).reduce((N, [k, duty]) => { const [id, date] = k.split('|'), p = people[id]; try { return p ? setDuty(N, p, date, duty, S) : N; } catch (e) { return N; } }, R);

/* flights of a day a cabin crew can be put on: the duties the pilots have that day, from the feuille or their programme */
export function flightsOn(D, date) {
  const m = new Map();
  for (const d of D.duties) { if (d.date !== date || d.kind !== 'FLT' || d.removed || !isPilot(d.rank)) continue; const L = d.legs.filter(l => !l.dh).map(l => D.legs.get(l.key)).filter(l => !l.cancelled).sort((a, b) => a.std - b.std); if (!L.length) continue;
    const k = L.map(l => l.key).join(), route = L.reduce((r, l) => [...r, ...l.route.slice(r.length ? 1 : 0)], []);
    if (!m.has(k)) m.set(k, { k, flt: L[0].flt, flts: [...new Set(L.map(l => l.flt))], route, std: L[0].std, sta: L[L.length - 1].sta, sector: L[0].sector, block: L.some(l => l.prelim) ? undefined : Math.round(L.reduce((n, l) => n + (l.sta - l.std) / MIN, 0)) }); }
  return [...m.values()].sort((a, b) => a.std - b.std);
}
/* what the feuille says for one person, as a duty that can be copied */
export function dutyFromSheet(D, id, date) {
  const M = (D.byId[id] || []).filter(d => d.date === date && ['sheet', 'next'].includes(d.src)), f = M.find(d => d.kind === 'FLT') || M[0]; if (!f) return null;
  if (f.kind !== 'FLT') return { code: f.kind, ...(f.rep != null ? { start: f.rep, end: f.rel } : {}) };
  const L = f.legs.map(l => D.legs.get(l.key)); if (!L.length) return null;
  return { flt: L[0].flt, route: L.reduce((r, l) => [...r, ...l.route.slice(r.length ? 1 : 0)], []), std: L[0].std, sta: L[L.length - 1].sta, dh: f.legs.every(l => l.dh), block: f.legs.some(l => D.legs.get(l.key).prelim) ? undefined : Math.round(f.legs.reduce((n, l) => n + (l.dh ? 0 : (D.legs.get(l.key).sta - D.legs.get(l.key).std) / MIN), 0)) };
}
export const dutyText = d => !d ? 'empty' : d.flt ? `${d.flt}${d.dh ? ' (positioning)' : ''} ${d.route.join('-')} ${zt(d.std)}-${zt(d.sta)}Z` : `${d.code}${d.start != null ? ` ${zt(d.start)}-${zt(d.end)}Z` : ''}`;

/* "42898 28/12 2374"  "42898 29/12-31/12 RLH"  "42898 30/12 SBY 05:00 15:00"  "42898 30/12 2374 ALG ELU ALG 06:20 09:20" */
export function parseDuties(text, { D, find, year }) {
  const out = [], bad = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return; const say = why => bad.push({ line: i + 1, text: raw.trim(), why });
    const u = plain(raw).toUpperCase(), m = u.match(/(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?(?:\s*(?:-|AU|TO)\s*(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?)?/); if (!m) return say('no date (28/12)');
    const mk = (d, mo, y) => `${y ? (y.length < 4 ? 20 + y : y) : year}-${two(+mo)}-${two(+d)}`, from = mk(m[1], m[2], m[3]), to = m[4] ? mk(m[4], m[5], m[6] || m[3]) : from;
    if (isNaN(day0(from)) || isNaN(day0(to)) || to < from || day0(to) - day0(from) > 40 * DAY) return say('date not valid');
    const head = u.slice(0, m.index).replace(/[;|\t,]/g, ' ').trim(), id = (head.match(/\b\d{4,6}\b/) || [])[0], p = id ? D.people[id] : find(head);
    if (!p) return say(`${id || head || 'person'} is not known`); if (isPilot(p.rank)) return say(`${p.name} is a pilot: update the sector`);
    const rest = u.slice(m.index + m[0].length).replace(/[;|\t,]/g, ' ').trim(), T = [...rest.matchAll(/\b(\d{1,2})[:H](\d{2})\b/g)].map(x => +x[1] * 60 + +x[2]), noT = rest.replace(/\b\d{1,2}[:H]\d{2}\b/g, ' ');
    const f = noT.match(/(?:^|\s)(?:(AH|SF)\s?)?(\d{3,4}[A-Z]?)\b/), dates = []; for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
    if (f) {
      const flt = (f[1] === 'AH' ? 'AH ' : '') + f[2], dh = /\*|\b(DH|MEP)\b/.test(noT), ports = noT.slice(f.index + f[0].length).split(/[^A-Z]+/).filter(x => /^[A-Z]{3,4}$/.test(x) && x !== 'MEP');
      for (const d of dates) {
        const k = flightsOn(D, d).find(x => x.flts.some(y => y.replace(/^\D+/, '') === flt.replace(/^\D+/, '')));
        if (T.length >= 2 && ports.length >= 2) { const s = day0(d) + T[0] * MIN; let e = day0(d) + T[1] * MIN; if (e <= s) e += DAY; out.push({ p, date: d, duty: { flt, route: ports, std: s, sta: e, dh } }); }
        else if (k) out.push({ p, date: d, duty: { flt: k.flt, route: k.route, std: k.std, sta: k.sta, block: k.block, dh } });
        else say(`flight ${flt} is not known on ${d.slice(8)}/${d.slice(5, 7)}: write its route and times`);
      }
    } else {
      const code = (noT.match(/\b[A-Z][A-Z0-9]{1,4}\b/) || [])[0]; if (!code) return say('no duty code or flight');
      for (const d of dates) { const s = day0(d) + (T[0] || 0) * MIN; let e = day0(d) + (T[1] || 0) * MIN; if (e <= s) e += DAY; out.push({ p, date: d, duty: { code, ...(T.length >= 2 ? { start: s, end: e } : {}) } }); }
    }
  });
  return { out, bad };
}
