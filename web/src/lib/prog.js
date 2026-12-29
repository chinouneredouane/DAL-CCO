/* The programmes of the sectors, as each sector stored them. The overview only reads them. */
import { SECTORS } from './config.js';
import { idbGet, idbSet } from './idb.js';
export async function loadProg() {
  const out = {};
  for (const id of [...SECTORS.map(s => s.id), 'CABIN']) { const months = await idbGet(`s:${id}:months`), settings = await idbGet(`s:${id}:settings`); if (months && Object.keys(months).length) out[id] = { months, settings: settings || {} }; else if (settings) out[id] = { months: {}, settings }; }
  return out;
}
export async function saveCabin(r) { const m = (await idbGet('s:CABIN:months')) || {}; m[r.period.from.slice(0, 7)] = r; Object.keys(m).sort().slice(0, -3).forEach(k => delete m[k]); await idbSet('s:CABIN:months', m); ping(); }
export const dropCabin = async () => { await idbSet('s:CABIN:months', {}); ping(); };
/* mismatches the CCO has looked at: signature -> time. A new difference has a new signature, so it comes back. */
export const loadChecked = async () => (await idbGet('checked')) || {};
export async function setChecked(sigs, on = true) { const c = await loadChecked(), old = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10); for (const k of sigs) if (on) c[k] = new Date().toISOString(); else delete c[k]; for (const k in c) if (k.slice(0, 10) < old) delete c[k]; await idbSet('checked', c); ping(); }
export const ping = () => { try { const c = new BroadcastChannel('dalcco'); c.postMessage('x'); c.close(); } catch (e) {} };
export const onChange = fn => { try { const c = new BroadcastChannel('dalcco'); c.onmessage = fn; return () => c.close(); } catch (e) { return () => {}; } };
export async function restoreProg(prog, checked) { for (const id of [...SECTORS.map(s => s.id), 'CABIN']) { const p = (prog || {})[id]; await idbSet(`s:${id}:months`, p ? p.months : {}); await idbSet(`s:${id}:settings`, p ? p.settings : {}); } await idbSet('checked', checked || {}); ping(); }
