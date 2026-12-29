/* Local persistence, one roster per calendar month.
   Replace with an API client for multi-user use. */
import FTL from './rules.js';
import { onlySector } from './source.js';
import { monthKey, prevKey } from './months.js';
import { idbSet, idbGet, idbDel } from '@/lib/idb.js';

import { SEC } from '@/sector/current.js';
/* One separate store per sector (IndexedDB key "s:<sector>:<name>"), read once when the sector is opened. */
const K = { audits: 'audits', months: 'months', active: 'active', settings: 'settings', history: 'history', swaps: 'swaps' };
let mem = {}, at = null;
const ch = () => { try { const c = new BroadcastChannel('dalcco'); c.postMessage('sector'); c.close(); } catch (e) {} };
const get = (k, d) => (k in mem ? structuredClone(mem[k]) : d);
const set = (k, v) => { mem[k] = structuredClone(v); idbSet(`s:${at}:${k}`, mem[k]).then(r => { if (r === null) { saveFailed = true; Store.onFail && Store.onFail(); return; } if (k === K.months || k === K.settings) ch(); }); return true; };
const del = k => { delete mem[k]; idbDel(`s:${at}:${k}`).then(ch); };
export let saveFailed = false;
export const uid = () => Math.random().toString(36).slice(2, 9);

const months = () => get(K.months, {});

export const Store = {
  async open(sector) {
    const m = {}; for (const k of Object.values(K)) { const v = await idbGet(`s:${sector}:${k}`); if (v != null) m[k] = v; }
    at = sector; mem = m;
    // show the month we are in, when it is loaded
    const now = monthKey(new Date().toISOString()); if (m[K.months] && m[K.months][now]) mem[K.active] = now;
  },
  months,
  monthKeys: () => Object.keys(months()).sort(),
  active: () => get(K.active, null),
  setActive: key => set(K.active, key),
  /* roster of the active month (or the sample when nothing is stored) */
  roster(fallback) {
    const m = months(), keys = Object.keys(m).sort();
    if (!keys.length) return fallback || null;
    const a = get(K.active, null);
    return m[a] || m[keys[keys.length - 1]];
  },
  previous(r) { if (!r) return null; return months()[prevKey(monthKey(r.period.from))] || null; },
  next(r) { if (!r) return null; const d = new Date(r.period.from + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1, 1); return months()[monthKey(d.toISOString())] || null; },
  saveRoster(r) { const m = months(); m[monthKey(r.period.from)] = r; set(K.months, m); },
  saveMonths(m) { set(K.months, m); },
  settings() {
    const saved = get(K.settings, {}), s = Object.assign({}, FTL.DEFAULTS, saved);
    if ((saved.settingsV || 1) < 2) {   // v2: TEMP is a day off
      s.offCodes = [...new Set([...(s.offCodes || []), 'TEMP'])];
      s.neutralCodes = (s.neutralCodes || []).filter(c => c !== 'TEMP');
    }
    if ((saved.settingsV || 1) < 3) {   // v3: codes of the daily-update PDFs (leave, sick leave, unavailable, new training codes)
      s.offCodes = [...new Set([...(s.offCodes || []), 'CA', 'CM', 'INPV'])];
      s.trainingCodes = [...new Set([...(s.trainingCodes || []), 'QTB', 'UPST', 'HAMP', 'QMS', 'CNLF', 'DIAI', 'IMEL'])];
    }
    if ((saved.settingsV || 1) < 4) s.noCallCodes = [...new Set([...(s.noCallCodes || []), 'ROFF'])];   // v4: ROFF pilots are never called
    return s;
  },
  saveSettings: s => set(K.settings, Object.assign({}, s, { settingsV: 4 })),
  history: () => get(K.history, []),
  saveHistory: h => set(K.history, h),
  addHistory(entry) {
    const h = Store.history();
    h.unshift(Object.assign({ id: uid(), at: new Date().toISOString() }, entry));
    h.forEach((x, i) => { if (i >= 6) delete x.snapshot; });   // keep undo data for the last 6 updates
    set(K.history, h.slice(0, 120));
  },
  acknowledge(id) { const h = Store.history(); const e = h.find(x => x.id === id); if (e) { e.ack = new Date().toISOString(); set(K.history, h); } },
  swaps: () => get(K.swaps, []),
  saveSwaps: s => set(K.swaps, s),
  /* A new programme replaces the same month. The two months before it are kept: the daily cross-check and the
     rest before the 1st of the month need them. Swap requests and the memo reference restart. */
  replaceAll(r, entry) {
    const key = monthKey(r.period.from), m = months(); m[key] = r;
    Object.keys(m).sort().slice(0, -3).forEach(k => delete m[k]); m[key] = r;
    set(K.months, m); set(K.active, key); set(K.swaps, []);
    const h = Store.history().map(x => { const { snapshot, ...y } = x; return y; });
    set(K.history, [Object.assign({ id: uid(), at: new Date().toISOString(), type: 'import', ack: new Date().toISOString() }, entry), ...h].slice(0, 40));
    const st = get(K.settings, {});
    if (st.memo) { delete st.memo.ref; st.memo.remarks = ''; set(K.settings, st); }
    return true;
  },
  /* Archive of generated audits. The list is small (localStorage); the PDFs go to IndexedDB. */
  audits: () => get(K.audits, []),
  async addAudit(a) {
    const { pdf, ...meta } = a;
    const id = uid();
    if (pdf) await idbSet('audit:' + id, pdf);
    const list = [Object.assign({ id, at: new Date().toISOString(), hasPdf: !!pdf }, meta), ...Store.audits()];
    for (const x of list.slice(20)) await idbDel('audit:' + x.id);
    set(K.audits, list.slice(0, 20));
  },
  auditPdf: id => idbGet('audit:' + id),
  async deleteAudit(id) { await idbDel('audit:' + id); set(K.audits, Store.audits().filter(x => x.id !== id)); },
  deleteMonth(key) { const m = months(); delete m[key]; set(K.months, m); if (get(K.active, null) === key) set(K.active, Object.keys(m).sort().pop() || null); },
  exportAll: () => ({ sector: SEC, months: months(), active: get(K.active, null), settings: get(K.settings, {}), history: Store.history(), swaps: Store.swaps(), exported: new Date().toISOString() }),
  importAll(o, cabin) {
    if (o.sector && o.sector !== SEC) throw new Error('backup of another sector');
    const M = o.months || (o.roster ? { [monthKey(o.roster.period.from)]: o.roster } : null);
    if (M) set(K.months, Object.fromEntries(Object.entries(M).map(([k, r]) => [k, onlySector(r, SEC, cabin)])));   // same door as an update
    if (o.active) set(K.active, o.active);
    if (o.settings) set(K.settings, o.settings); if (o.history) set(K.history, o.history); if (o.swaps) set(K.swaps, o.swaps);
  },
  reset() { Store.audits().forEach(x => idbDel('audit:' + x.id)); Object.values(K).forEach(del); }
};
export default Store;
