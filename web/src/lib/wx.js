/* METAR and TAF: reading, and what to expect at a given time. Pure functions.
   The colours only draw attention. They are not operating minima. */
import { day0, isoOf } from './docs.js';
export const ICAO = { ALG: 'DAAG', ORN: 'DAOO', CZL: 'DABC', AAE: 'DABB', HME: 'DAUH', HRM: 'DAFH', ELU: 'DAUO', AZR: 'DAUA', QSF: 'DAAS', BJA: 'DAAE', TGR: 'DAUK', IAM: 'DAUZ', ELG: 'DAUE', GHA: 'DAUG', LOO: 'DAUL', CBH: 'DAOR', TIN: 'DAOF', TMR: 'DAAT', TMX: 'DAUT', BMW: 'DATM', MZW: 'DAAY', DJG: 'DAAJ', INZ: 'DAUI', TLM: 'DAON', OGX: 'DAUU', VVZ: 'DAAP', BLJ: 'DABT', GJL: 'DAAV', EBH: 'DAOY', TEE: 'DABS', TID: 'DAOB', BSK: 'DAUB', MUW: 'DAOV', CFK: 'DAOI', MPL: 'LFMT', TLS: 'LFBO', MRS: 'LFML', LYS: 'LFLL', ORY: 'LFPO', CDG: 'LFPG', ALC: 'LEAL', MAD: 'LEMD', TUN: 'DTTA' };
export const icao = s => ICAO[s] || (/^[A-Z]{4}$/.test(s || '') ? s : null);
const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const PH = { DZ: 'drizzle', RA: 'rain', SN: 'snow', SG: 'snow grains', PL: 'ice pellets', GR: 'hail', GS: 'small hail', BR: 'mist', FG: 'fog', FU: 'smoke', VA: 'volcanic ash', DU: 'dust', SA: 'sand', HZ: 'haze', PO: 'dust whirls', SQ: 'squalls', FC: 'funnel cloud', SS: 'sandstorm', DS: 'dust storm' };
const DE = { MI: 'shallow', BC: 'patches of', PR: 'partial', DR: 'drifting', BL: 'blowing', SH: 'showers of', TS: 'thunderstorm', FZ: 'freezing' };
const RE_WX = new RegExp(`^([+-]|VC)?(?:(${Object.keys(DE).join('|')}))?((?:${Object.keys(PH).join('|')})*)$`);
export function wxWord(c) { const m = c.match(RE_WX); if (!m || (!m[2] && !m[3])) return null; const p = (m[3].match(/../g) || []).map(x => PH[x]).join(' and '); const t = m[2] === 'TS' ? `thunderstorm${p ? ` with ${p}` : ''}` : [DE[m[2]], p].filter(Boolean).join(' ').replace(/showers of$/, 'showers'); return `${m[1] === '-' ? 'light ' : m[1] === '+' ? 'heavy ' : ''}${t}${m[1] === 'VC' ? ' nearby' : ''}`; }

/* weather elements of a group of tokens */
export function elements(tokens) {
  const e = { vis: null, wind: null, clouds: null, wx: null };
  for (const raw of tokens) {
    const t = raw.replace(/=$/, ''); let m;
    if (t === 'CAVOK') { e.vis = 9999; e.clouds = []; e.wx = []; e.cavok = true; }
    else if ((m = t.match(/^(\d{3}|VRB)P?(\d{2,3})(?:GP?(\d{2,3}))?(KT|MPS)$/))) { const k = m[4] === 'MPS' ? 1.944 : 1; e.wind = { dir: m[1], spd: Math.round(m[2] * k), gst: m[3] ? Math.round(m[3] * k) : null }; }
    else if (/^\d{4}(NDV)?$/.test(t)) { if (e.vis == null) e.vis = +t.slice(0, 4); }
    else if ((m = t.match(/^M?P?(\d+)SM$/))) e.vis = Math.min(9999, m[1] * 1609);
    else if ((m = t.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3}|\/\/\/)(CB|TCU)?/))) (e.clouds = e.clouds || []).push({ a: m[1], h: m[2] === '///' ? null : m[2] * 100, cb: m[3] || null });
    else if (/^(NSC|SKC|CLR|NCD)$/.test(t)) e.clouds = e.clouds || [];
    else if (t === 'NSW') e.wx = [];
    else if (wxWord(t)) (e.wx = e.wx || []).push(t);
  }
  return e;
}
const over = (a, b) => ({ vis: b.vis ?? a.vis, wind: b.wind || a.wind, clouds: b.clouds || a.clouds, wx: b.wx || (b.vis >= 9999 ? [] : a.wx), cavok: b.cavok || (a.cavok && b.vis == null && !b.clouds && !b.wx) });
export const ceiling = e => { const c = (e.clouds || []).filter(x => ['BKN', 'OVC', 'VV'].includes(x.a) && x.h != null).map(x => x.h); return c.length ? Math.min(...c) : null; };
/* 0 nothing special, 1 to watch, 2 to look at now */
export function level(e) {
  if (!e) return 0; const c = ceiling(e), w = e.wx || [], v = e.vis ?? 9999, k = e.wind ? Math.max(e.wind.spd, e.wind.gst || 0) : 0;
  if (v < 1500 || (c != null && c < 500) || k >= 35 || w.some(x => /TS|FZ|SN|DS|SS|SQ|GR|FC/.test(x) && !/^VC/.test(x))) return 2;
  if (v < 5000 || (c != null && c < 1000) || k >= 25 || w.some(x => /TS|FG|DU|SA|\+/.test(x)) || (e.clouds || []).some(x => x.cb === 'CB')) return 1;
  return 0;
}
export function words(e, short) {
  if (!e) return ''; const out = [];
  if (e.wx && e.wx.length) out.push(e.wx.map(wxWord).join(', '));
  if (e.vis != null && e.vis < 9999) out.push(`${e.vis >= 5000 ? `${+(e.vis / 1000).toFixed(1)} km` : `${e.vis} m`}`);
  const c = ceiling(e); if (c != null && c < 5000) out.push(`ceiling ${c} ft`); if ((e.clouds || []).some(x => x.cb === 'CB')) out.push('CB');
  if (e.wind && (!short || Math.max(e.wind.spd, e.wind.gst || 0) >= 20)) out.push(`wind ${e.wind.spd ? `${e.wind.dir === 'VRB' ? 'variable' : e.wind.dir + '°'} ${e.wind.spd}${e.wind.gst ? ` gusting ${e.wind.gst}` : ''} kt` : 'calm'}`);
  if (e.cavok && !out.some(x => !/^wind/.test(x))) out.unshift('CAVOK'); return out.join(', ');
}
/* "292100" -> the closest moment to now */
const stamp = (dd, hh, mm, ref) => { let best = null; for (const k of [-1, 0, 1]) { const b = new Date(ref); const t = Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + k, +dd, +hh, +mm); if (new Date(t).getUTCDate() !== +dd && +hh < 24) continue; if (best == null || Math.abs(t - ref) < Math.abs(best - ref)) best = t; } return best; };

export function readMetar(raw, now) {
  if (!raw) return null; const T = raw.replace(/=/g, ' ').trim().split(/\s+/), i = T.findIndex(t => /^\d{6}Z$/.test(t)); if (i < 0) return null;
  const end = T.findIndex((t, k) => k > i && /^(TEMPO|BECMG|NOSIG|RMK)$/.test(t)), B = T.slice(i + 1, end < 0 ? undefined : end);
  const tp = B.map(t => t.match(/^(M?\d\d)\/(M?\d\d)?$/)).find(Boolean), q = B.map(t => t.match(/^Q(\d{4})$/)).find(Boolean), n = s => s == null ? null : +s.replace('M', '-');
  return { raw, t: stamp(T[i].slice(0, 2), T[i].slice(2, 4), T[i].slice(4, 6), now), ...elements(B), temp: tp ? n(tp[1]) : null, dew: tp ? n(tp[2]) : null, qnh: q ? +q[1] : null };
}
export function readTaf(raw, now) {
  if (!raw) return null; const T = raw.replace(/=/g, ' ').trim().split(/\s+/).filter(t => !/^(TAF|AMD|COR)$/.test(t)), i = T.findIndex(t => /^\d{4}\/\d{4}$/.test(t)); if (i < 0) return null;
  const per = (s, ref) => { const [a, b] = s.split('/'), f = stamp(a.slice(0, 2), a.slice(2), 0, ref); return [f, stamp(b.slice(0, 2), b.slice(2), 0, f + 12 * HOUR)]; };
  const iss = T.slice(0, i).find(t => /^\d{6}Z$/.test(t)), [from, to] = per(T[i], now), G = [{ type: 'BASE', from, to, tk: [] }];
  for (let k = i + 1; k < T.length; k++) { const t = T[k]; let m;
    if (t === 'BECMG' || t === 'TEMPO' || /^PROB\d\d$/.test(t)) { let type = t; if (/^PROB/.test(t) && T[k + 1] === 'TEMPO') { type += ' TEMPO'; k++; } const p = /^\d{4}\/\d{4}$/.test(T[k + 1] || '') ? per(T[++k], from + 6 * HOUR) : [from, to]; G.push({ type, from: p[0], to: p[1], tk: [], txt: 0 }); }
    else if ((m = t.match(/^FM(\d\d)(\d\d)(\d\d)$/))) G.push({ type: 'FM', from: stamp(m[1], m[2], m[3], from + 6 * HOUR), to, tk: [] });
    else if (t === 'RMK') break; else G[G.length - 1].tk.push(t); }
  return { raw, issued: iss ? stamp(iss.slice(0, 2), iss.slice(2, 4), iss.slice(4, 6), now) : null, from, to, groups: G.map(g => ({ ...g, ...elements(g.tk) })) };
}
/* forecast at one moment: the prevailing weather, and what may happen for a time */
export function at(taf, t) {
  if (!taf || t < taf.from - 30 * MIN || t > taf.to) return null; let base = null; const maybe = [];
  for (const g of taf.groups) {
    if (g.type === 'BASE') base = over({}, g);
    else if (g.type === 'FM') { if (t >= g.from) { base = over({}, g); maybe.length = 0; } }
    else if (g.type === 'BECMG') { if (t >= g.to) base = over(base, g); else if (t >= g.from) maybe.push({ type: 'BECMG', e: over(base, g) }); }
    else if (t >= g.from && t < g.to) maybe.push({ type: g.type, e: over(base, g) });
  }
  const L = Math.max(level(base), ...maybe.map(m => level(m.e)));
  return { base, maybe, level: L, bad: level(base) === L ? { type: 'BASE', e: base } : maybe.find(m => level(m.e) === L) };
}
const HOW = { BASE: '', FM: '', BECMG: 'becoming ', TEMPO: 'at times ', PROB30: '30% chance of ', PROB40: '40% chance of ', 'PROB30 TEMPO': '30% chance, at times ', 'PROB40 TEMPO': '40% chance, at times ' };
export const how = t => HOW[t] ?? '';
export const say = x => x ? `${how(x.type)}${words(x.e, true) || words(x.e) || 'nothing special'}` : '';
/* what is coming in the next hours that deserves attention */
export function ahead(taf, now, hours = 14) {
  if (!taf) return []; const out = []; let base = {};
  for (const g of taf.groups) { const e = over(base, g); if (['BASE', 'FM', 'BECMG'].includes(g.type)) base = e; const lv = level(e); if (lv && g.to > now && g.from < now + hours * HOUR) out.push({ from: Math.max(g.from, g.type === 'BASE' ? taf.from : 0), to: g.to, type: g.type, e, level: lv }); }
  return out;
}

/* one line per destination of the day. legs: flights of the day; wx: { m, t } raw reports by ICAO */
export function destinations(legs, wx, now) {
  const S = new Map();
  for (const l of legs) { if (l.cancelled) continue; l.route.slice(1).forEach((a, i, r) => { if (!S.has(a)) S.set(a, { a, arr: [] }); S.get(a).arr.push({ l, eta: i === r.length - 1 ? l.eta : null }); }); }
  return [...S.values()].map(d => station(d.a, wx, now, d.arr)).sort((x, y) => y.level - x.level || (x.next ? x.next.eta : 9e15) - (y.next ? y.next.eta : 9e15) || x.a.localeCompare(y.a));
}
export function station(a, wx, now, arr = []) {
  const k = icao(a), M = readMetar(wx.m[k], now), T = readTaf(wx.t[k], now), next = arr.filter(x => x.eta && x.eta > now).sort((x, y) => x.eta - y.eta)[0] || null, f = next && at(T, next.eta), old = M && now - M.t > 2.5 * HOUR;
  return { a, k, M, T, next, f, old, n: arr.length, now: M && !old ? level(M) : 0, level: Math.max(M && !old ? level(M) : 0, f ? f.level : 0), ahead: ahead(T, now) };
}
/* bad weather expected at landing time: one alert per airport and forecast, with the flights concerned */
export function wxAlerts(legs, wx, now) {
  const G = new Map();
  for (const l of [...legs].sort((a, b) => a.eta - b.eta)) {
    if (l.cancelled || l.eta <= now || l.eta > now + 24 * HOUR) continue; const f = at(readTaf(wx.t[icao(l.arr)], now), l.eta); if (!f || f.level !== 2) continue;
    const t = `${l.arr}: ${say(f.bad)}`; if (!G.has(t)) G.set(t, []); G.get(t).push(l);
  }
  return [...G].map(([t, L]) => ({ lvl: 'warn', t, d: `Forecast at the landing of ${L.map(l => `${l.flt} (${new Date(l.eta).toISOString().slice(11, 16)}Z)`).join(', ')}`, leg: L[0].key }));
}
