'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULTS } from '@/lib/config.js';
import { derive, emptyDb, zt } from '@/lib/engine.js';
import { isoOf } from '@/lib/docs.js';
import { idbGet, idbSet } from '@/lib/idb.js';
import { loadProg, loadChecked, onChange } from '@/lib/prog.js';
import { startOffline } from '@/lib/offline.js';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

export function AppProvider({ children }) {
  const [raw, setDb] = useState(null);
  const [prog, setProg] = useState(null);          // the programmes, owned by each sector
  const db = useMemo(() => raw && prog ? { ...raw, ...prog } : null, [raw, prog]);
  const [now, setNow] = useState(() => Date.now());
  const [ref, setRef] = useState(null);            // a moment chosen on the timeline; null = live
  const [picked, setPicked] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [online, setOnline] = useState(true);
  const dbRef = useRef(null), undo = useRef([]);

  const toast = useCallback((msg, action) => { const id = Math.random(); setToasts(t => [...t.filter(x => !action || !x.action).slice(-2), { id, msg, action }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), action ? 7000 : 3200); }, []);
  const ask = useCallback((msg, ok = 'Confirm') => new Promise(res => setDialog({ msg, ok, res })), []);
  const store = useCallback(async n => { dbRef.current = n; setDb(n); const ok = await idbSet('db', n); if (ok === null) toast('This browser refused to save. Export a backup in Settings.'); }, [toast]);
  const back = useCallback(() => { const p = undo.current.pop(); if (p) store(p); }, [store]);
  /* every change goes through here: a copy is changed, saved on the device, and can be undone */
  const update = useCallback((fn, msg) => { const n = structuredClone(dbRef.current); const r = fn(n); undo.current = [...undo.current.slice(-14), dbRef.current]; store(n); if (msg) toast(msg, { label: 'Undo', run: back }); return r; }, [store, toast, back]);

  useEffect(() => {
    idbGet('db').then(d => { const n = d ? { ...emptyDb(), ...d } : emptyDb(); dbRef.current = n; setDb(n); });
    const t = setInterval(() => setNow(Date.now()), 20000), on = () => setOnline(navigator.onLine);
    on(); addEventListener('online', on); addEventListener('offline', on);
    const esc = e => { if (e.key === 'Escape') setDrawer(null); }; addEventListener('keydown', esc);
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {}
    startOffline(toast); const read = () => Promise.all([loadProg(), loadChecked()]).then(([prog, checked]) => setProg({ prog, checked })); read(); const off = onChange(read);
    return () => { off(); clearInterval(t); removeEventListener('online', on); removeEventListener('offline', on); removeEventListener('keydown', esc); };
  }, [toast]);

  const S = useMemo(() => { const s = (db && db.settings) || {}; return { ...DEFAULTS, ...s, fleet: { ...DEFAULTS.fleet, ...(s.fleet || {}) }, cabinMin: { ...DEFAULTS.cabinMin, ...(s.cabinMin || {}) } }; }, [db]);
  const D = useMemo(() => db ? derive(db, S) : null, [db, S]);
  const today = isoOf(now);
  const date = useMemo(() => { if (!D) return today; if (picked && D.dates.includes(picked)) return picked; if (D.dates.includes(today)) return today; const past = D.sheetDates.filter(d => d <= today); if (!past.length) { const p = D.dates.filter(d => d >= today)[0]; if (p) return p; } return past[past.length - 1] || D.dates[0] || today; }, [D, picked, today]);
  const setDate = useCallback(d => { setPicked(d); setRef(null); }, []);
  const lt = S.clock === 'LT';
  const F = useMemo(() => ({ t: ms => ms == null ? '--:--' : zt(ms + (lt ? S.tzOffsetH * 36e5 : 0)), unit: lt ? 'LT' : 'Z',
    day: iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' }),
    long: iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }) }), [lt, S.tzOffsetH]);
  const value = { db, S, D, F, date, setDate, today, now, clock: ref ?? now, ref, setRef, toast, ask, update, store, drawer, setDrawer, online };

  return (<Ctx.Provider value={value}>
    {children}
    <div className={`shade ${drawer ? 'on' : ''}`} onClick={() => setDrawer(null)} />
    <aside className={`drawer ${drawer ? 'open' : ''}`} aria-hidden={!drawer} inert={drawer ? undefined : ''}>{drawer && <div key={drawer.key} className="dr-in">{drawer.body}</div>}</aside>
    <div className="toasts" role="status">{toasts.map(t => <div key={t.id} className="toast">{t.msg}{t.action && <button onClick={() => { t.action.run(); setToasts(x => x.filter(y => y.id !== t.id)); }}>{t.action.label}</button>}</div>)}</div>
    {dialog && <div className="modal" onClick={e => { if (e.target === e.currentTarget) { dialog.res(false); setDialog(null); } }}><div className="box" role="dialog"><p>{dialog.msg}</p><div className="row end"><button className="btn" onClick={() => { dialog.res(false); setDialog(null); }}>Cancel</button><button className="btn pri" autoFocus onClick={() => { dialog.res(true); setDialog(null); }}>{dialog.ok}</button></div></div></div>}
  </Ctx.Provider>);
}
