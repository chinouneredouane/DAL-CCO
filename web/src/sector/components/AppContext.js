'use client';
/* State of ONE sector. Same idea as the Q400 app: its roster, rules, alerts, swaps and audits, and nothing from the others. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import FTL from '@/sector/lib/rules.js';
import Store from '@/sector/lib/store.js';
import { makeFmt } from '@/sector/lib/fmt.js';
import { toFlightTimes } from '@/sector/lib/parser.js';
import { setSector } from '@/sector/current.js';
import { idbGet } from '@/lib/idb.js';
import { startOffline } from '@/lib/offline.js';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ sector, children }) {
  setSector(sector);
  const [ready, setReady] = useState(false), [rev, setRev] = useState(0), [toasts, setToasts] = useState([]), [dialog, setDialog] = useState(null), [drawer, setDrawer] = useState(null), [online, setOnline] = useState(true), [phones, setPhones] = useState({});
  const refresh = useCallback(() => setRev(r => r + 1), []);
  const toast = useCallback(msg => { const id = Math.random(); setToasts(t => [...t.slice(-2), { id, msg }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 2800); }, []);
  const ask = useCallback((msg, ok = 'Confirm') => new Promise(res => setDialog({ msg, ok, res })), []);
  useEffect(() => {
    let on = true;
    Store.onFail = () => toast('This browser refused to save. Free some space or leave private browsing.');
    Store.open(sector).then(() => on && setReady(true));
    idbGet('db').then(d => on && d && setPhones(Object.fromEntries(Object.values(d.people || {}).map(p => [p.id, p.phones || []]))));
    const net = () => setOnline(navigator.onLine); net(); addEventListener('online', net); addEventListener('offline', net);
    const esc = e => { if (e.key === 'Escape') setDrawer(null); }; addEventListener('keydown', esc);
    startOffline(toast);
    return () => { on = false; removeEventListener('online', net); removeEventListener('offline', net); removeEventListener('keydown', esc); };
  }, [sector, toast]);

  const value = useMemo(() => {
    if (!ready) return { ready };
    const S = Store.settings(), R = toFlightTimes(Store.roster(null), S);
    const base = { ready, sector, online, toast, ask, refresh, setDrawer, R, S, Store, sample: null, phones, history: Store.history(), swaps: Store.swaps(), monthKeys: Store.monthKeys() };
    if (!R) return base;
    const PREV = toFlightTimes(Store.previous(R), S), EV = FTL.evaluateWithHistory(R, PREV, S, Store.next(R)), PAIRS = FTL.pairings(R), PAIRIDX = new Map(PAIRS.map(p => [p.key, p])), ALIDX = {};
    for (const a of EV.alerts) { (ALIDX[a.crewId] = ALIDX[a.crewId] || {}); (ALIDX[a.crewId][a.day] = ALIDX[a.crewId][a.day] || []).push(a); }
    const crewMap = new Map(R.crews.map(c => [c.id, c])), isInstr = id => (S.instructorIds || []).includes(id);
    return { ...base, EV, PREV, PAIRS, PAIRIDX, ALIDX, TRN: FTL.training(R, S), SIMS: FTL.simSessions(R, S), F: makeFmt(R, S), crew: id => crewMap.get(id), isInstr };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, rev, online, phones, toast, ask, refresh, sector]);

  return (<Ctx.Provider value={value}>
    {children}
    <div className="toasts">{toasts.map(t => <div key={t.id} className="toast">{t.msg}</div>)}</div>
    {dialog && <div className="modal" onClick={e => { if (e.target === e.currentTarget) { dialog.res(false); setDialog(null); } }}><div className="box"><p style={{ whiteSpace: 'pre-line', margin: '0 0 16px' }}>{dialog.msg}</p><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => { dialog.res(false); setDialog(null); }}>Cancel</button><button className="btn pri" autoFocus onClick={() => { dialog.res(true); setDialog(null); }}>{dialog.ok}</button></div></div></div>}
    <div className={`drawer ${drawer ? 'open' : ''}`} aria-hidden={!drawer}>{drawer && (<><div className="hd"><div><h2>{drawer.title}</h2><div className="muted mono" style={{ fontSize: 12 }}>{drawer.sub}</div></div><button className="x" aria-label="Close" onClick={() => setDrawer(null)}>×</button></div><div className="bd">{drawer.body}</div></>)}</div>
  </Ctx.Provider>);
}
