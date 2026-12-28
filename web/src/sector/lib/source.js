/* Where a sector programme comes from: the AIMS PDF, a backup of the Q400 app, or the Q400 app on this device. */
import AIMSParser from './parser.js';
import { SECTORS, sectorOfType, secName } from '../../lib/config.js';
import { idbGet } from '../../lib/idb.js';
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

/* RULE 1 at the door: a programme that holds pilots of another aircraft is refused, whole. */
export function onlySector(r, sector, cabin = new Set()) {
  // RULE 0: only Captains and First Officers; a person known as cabin crew is left out even if the PDF says pilot
  const pilots = r.crews.filter(c => ['CP', 'FO'].includes(c.rank) && !cabin.has(c.id)), out = r.crews.filter(c => !pilots.includes(c));
  if (!pilots.length) throw new Error(r.crews.length ? 'This programme holds cabin crew only. Load it on the Cabin crew page.' : 'No crew rows found. Is this the AIMS "Crew Schedule, Flight Details, Narrow Format" export?');
  const wrong = pilots.filter(c => { const s = sectorOfType(c.type); return s && s !== sector; });
  if (wrong.length) throw new Error(`Refused: ${wrong.length === pilots.length ? 'these are' : `${wrong.length} of the ${pilots.length} pilots are`} ${secName(sectorOfType(wrong[0].type))} pilots (${wrong.slice(0, 3).map(c => c.name.split(',')[0]).join(', ')}${wrong.length > 3 ? '…' : ''}), not ${secName(sector)}. Sectors are never mixed: open the ${secName(sectorOfType(wrong[0].type))} sector to load it.`);
  return { ...r, crews: pilots, sector, leftOut: out.map(c => c.name) };
}
const pickMonth = o => { const m = o.months || {}, k = Object.keys(m).sort(); return m[o.active] || m[k[k.length - 1]] || o.roster || null; };

/* everybody known as cabin crew: feuilles, lists and the cabin crew programme */
export async function cabinIds() {
  const s = new Set(), db = await idbGet('db'), m = await idbGet('s:CABIN:months'), P = ['CP', 'FO'];
  for (const p of Object.values((db && db.people) || {})) if (!P.includes(p.rank)) s.add(p.id);
  for (const R of Object.values(m || {})) for (const c of R.crews) { const p = db && db.people && db.people[c.id]; if (!P.includes(c.rank) && !(p && p.roleOk && P.includes(p.rank))) s.add(c.id); }
  return s;
}
export async function readProgramme(file, sector) {
  const cab = await cabinIds();
  if (/\.json$/i.test(file.name)) {
    const o = JSON.parse(await file.text()), r = pickMonth(o);
    if (!r) throw new Error('This file is not a sector backup.');
    return { nr: onlySector(r, sector, cab), settings: clean(o.settings) };
  }
  const nr = await AIMSParser.parseFile(file, `${location.origin}${BASE}/pdf.worker.min.js`);
  return { nr: onlySector(nr, sector, cab) };
}
const clean = s => { if (!s) return undefined; const { memo, ...x } = s; return x; };

/* The Q400 app is served from the same address, so its programme can be read on the same device. Read only. */
export async function fromQ400App() {
  try {
    const J = k => { const v = localStorage.getItem('q400.' + k); return v ? JSON.parse(v) : null; };
    let r = pickMonth({ months: J('months'), active: J('active'), roster: J('roster') });
    if (!r && indexedDB.databases && (await indexedDB.databases()).some(d => d.name === 'q400cs')) {
      r = await new Promise(res => { const q = indexedDB.open('q400cs'); q.onerror = () => res(null); q.onupgradeneeded = () => q.transaction.abort(); q.onsuccess = () => { const d = q.result; if (!d.objectStoreNames.contains('files')) { d.close(); res(null); return; } const g = d.transaction('files').objectStore('files').get('sample'); g.onsuccess = () => { d.close(); res(g.result || null); }; g.onerror = () => { d.close(); res(null); }; }; });
    }
    if (!r || !r.crews || !r.crews.length) return null;
    return { roster: onlySector(r, 'Q400', await cabinIds()), settings: clean(J('settings')) };
  } catch (e) { return null; }
}
