'use client';
/* The overview data, read only, for the pages of a sector. Follows every change made in another page or window. */
import { useEffect, useMemo, useState } from 'react';
import { DEFAULTS } from '@/lib/config.js';
import { derive, emptyDb } from '@/lib/engine.js';
import { loadProg, loadChecked, onChange } from '@/lib/prog.js';
import { idbGet } from '@/lib/idb.js';
export default function useCco() {
  const [db, setDb] = useState(null);
  useEffect(() => { let on = true; const read = () => Promise.all([idbGet('db'), loadProg(), loadChecked()]).then(([d, prog, checked]) => on && setDb({ ...emptyDb(), ...(d || {}), prog, checked })); read(); const off = onChange(read); return () => { on = false; off(); }; }, []);
  const S = useMemo(() => { const s = (db && db.settings) || {}; return { ...DEFAULTS, ...s, fleet: { ...DEFAULTS.fleet, ...(s.fleet || {}) }, cabinMin: { ...DEFAULTS.cabinMin, ...(s.cabinMin || {}) } }; }, [db]);
  const D = useMemo(() => db && derive(db, S), [db, S]);
  return { db, S, D };
}
