'use client';
import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/sector/components/ui.js';
import { OutLink } from '@/sector/nav.js';
import { SEC, SECN } from '@/sector/current.js';
import { DEFAULTS } from '@/lib/config.js';
import { derive, emptyDb } from '@/lib/engine.js';
import { loadProg } from '@/lib/prog.js';
import { idbGet } from '@/lib/idb.js';
import XCheck from '@/components/XCheck';
export default function Page() {
  const [db, setDb] = useState(null), [date, setDate] = useState(null);
  useEffect(() => { Promise.all([idbGet('db'), loadProg()]).then(([d, prog]) => { const x = { ...emptyDb(), ...(d || {}), prog }; setDb(x); const k = Object.keys(x.sheets).sort(); setDate(k[k.length - 1] || null); }); }, []);
  const S = useMemo(() => { const s = (db && db.settings) || {}; return { ...DEFAULTS, ...s, fleet: { ...DEFAULTS.fleet, ...(s.fleet || {}) }, cabinMin: { ...DEFAULTS.cabinMin, ...(s.cabinMin || {}) } }; }, [db]);
  const D = useMemo(() => db && derive(db, S), [db, S]);
  if (!D) return null;
  const long = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const days = [...new Set([...D.sheetDates, ...Object.keys(D.preview)])].sort();
  if (!date) return <Card title={`${SECN()} programme against the daily documents`}><p className="help">Load the feuille de mouvement and the TQA once, in the overview: they cover all sectors.</p><OutLink className="btn pri" href="/update/">Load the daily documents</OutLink></Card>;
  return <Card title={`${SECN()} · ${long(date)}`} right={<select className="inp" value={date} onChange={e => setDate(e.target.value)} aria-label="Day">{days.map(d => <option key={d} value={d}>{long(d)}{D.preview[d] ? ' (partial)' : ''}</option>)}</select>}><XCheck D={D} S={S} db={db} date={date} sector={SEC} dayText={long(date)} /></Card>;
}
