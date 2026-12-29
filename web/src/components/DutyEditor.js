'use client';
import { useMemo, useState } from 'react';
import { useApp } from './AppContext';
import { saveCabin } from '@/lib/prog.js';
import { setDuty, flightsOn, dutyFromSheet, dutyText, blankMonth } from '@/lib/cabinduty.js';
import { programmeOf, programmed } from '@/lib/xcheck.js';
import { RANK, secName, isPilot } from '@/lib/config.js';
import { day0, addDays } from '@/lib/docs.js';
import { zt } from '@/lib/engine.js';
/* the programme month of a date; started by hand when there is none */
export const cabinMonth = (db, D, date) => programmeOf(db.prog, 'CABIN', date) || blankMonth(date.slice(0, 7), Object.values(D.people).filter(p => !isPilot(p.rank)));
const CODES = ['RLH', 'EOS', 'AVLB', 'SBY', 'ASBY', 'CM', 'CONG', 'INPV', 'ABS', 'VMC', 'BUR', 'TRG'];
export default function DutyEditor({ id, date }) {
  const { db, D, S, F, toast, setDrawer } = useApp(), p = D.people[id], R = cabinMonth(db, D, date);
  const cur = programmed(db.prog.CABIN ? { CABIN: db.prog.CABIN } : {}, id, date), sheet = useMemo(() => dutyFromSheet(D, id, date), [D, id, date]), fl = useMemo(() => flightsOn(D, date), [D, date]);
  const [code, setCode] = useState('SBY'), [a, setA] = useState('05:00'), [b, setB] = useState('15:00'), [to, setTo] = useState(date), [k, setK] = useState(''), [dh, setDh] = useState(false), [m, setM] = useState({ flt: '', route: '', std: '', sta: '' });
  const ms = (d, hhmm) => { const [h, x] = hhmm.split(':').map(Number); return day0(d) + (h * 60 + x) * 6e4 - (S.clock === 'LT' ? S.tzOffsetH * 36e5 : 0); };
  const save = async list => { const before = R; try { let N = R; for (const [d, duty] of list) N = setDuty(N, p, d, duty, S); await saveCabin(N); toast(`${p.name.split(',')[0]}: ${dutyText(list[0][1])}${list.length > 1 ? `, ${list.length} days` : ''}`, { label: 'Undo', run: () => saveCabin(before) }); setDrawer(null); } catch (e) { toast(e.message); } };
  const timed = /SBY|BUR|TRG|VMC/.test(code);
  const saveCode = () => { const L = []; for (let d = date; d <= (to < date ? date : to) && d <= R.period.to; d = addDays(d, 1)) { const s = ms(d, a); let e = ms(d, b); if (e <= s) e += 864e5; L.push([d, timed ? { code, start: s, end: e } : { code }]); } save(L); };
  const saveOwn = () => { const route = m.route.toUpperCase().split(/[^A-Z]+/).filter(Boolean); if (!/\d{3,4}/.test(m.flt) || route.length < 2 || !m.std || !m.sta) { toast('Write the flight, the route and both times'); return; } const s = ms(date, m.std); let e = ms(date, m.sta); if (e <= s) e += 864e5; save([[date, { flt: m.flt.toUpperCase().replace(/^SF\s?/, ''), route, std: s, sta: e, dh }]]); };
  if (!p) return null;
  return (<><header className="dr-hd"><div><h2>{p.name}</h2><p>{RANK[p.rank]} · {id} · {F.long(date)}</p></div><button className="x" aria-label="Close" onClick={() => setDrawer(null)}>×</button></header><div className="dr-bd">
    <div className="twocol"><div><small>Cabin crew programme</small><b>{cur && cur.kind ? cur.text + (cur.std && cur.kind === 'FLT' ? ` ${F.t(cur.std)}${F.unit}` : '') : 'empty'}</b></div><div><small>Feuille de mouvement</small><b>{sheet ? dutyText(sheet) : D.listed[date] ? 'not listed' : 'not loaded'}</b></div></div>
    {sheet && <button className="btn pri" id="usesheet" onClick={() => save([[date, sheet]])}>Use the feuille</button>}
    <h3>Duty or rest</h3><div className="chips">{CODES.map(c => <button key={c} className={code === c ? 'on' : ''} onClick={() => setCode(c)}>{c}</button>)}</div>
    <div className="row">{timed && <><label className="f">From ({F.unit === 'Z' ? 'UTC' : 'local'})<input className="inp" type="time" value={a} onChange={e => setA(e.target.value)} /></label><label className="f">To<input className="inp" type="time" value={b} onChange={e => setB(e.target.value)} /></label></>}<label className="f">Until<input className="inp" type="date" min={date} max={R.period.to} value={to} onChange={e => setTo(e.target.value)} /></label><button className="btn" id="savecode" onClick={saveCode}>Save {code}</button></div>
    <h3>Flight</h3>{fl.length > 0 ? <div className="row"><label className="f grow">Flights of that day<select className="inp" value={k} onChange={e => setK(e.target.value)}><option value="">Choose</option>{fl.map(x => <option key={x.k} value={x.k}>{F.t(x.std)} {x.flts.join('/')} {x.route.join('-')} {x.sector ? secName(x.sector) : ''}</option>)}</select></label><button className="btn" disabled={!k} onClick={() => { const x = fl.find(y => y.k === k); save([[date, { flt: x.flt, route: x.route, std: x.std, sta: x.sta, block: x.block, dh }]]); }}>Save flight</button></div> : <p className="sub">No pilot flight is known that day.</p>}
    <label className="inl"><input type="checkbox" checked={dh} onChange={e => setDh(e.target.checked)} /> Travels as passenger (positioning)</label>
    <details><summary>Another flight</summary><div className="row" style={{ marginTop: 10 }}><label className="f">Flight<input className="inp" style={{ width: 90 }} value={m.flt} onChange={e => setM({ ...m, flt: e.target.value })} placeholder="2374" /></label><label className="f grow">Route<input className="inp" value={m.route} onChange={e => setM({ ...m, route: e.target.value })} placeholder="ALG ELU ALG" /></label><label className="f">STD<input className="inp" type="time" value={m.std} onChange={e => setM({ ...m, std: e.target.value })} /></label><label className="f">STA<input className="inp" type="time" value={m.sta} onChange={e => setM({ ...m, sta: e.target.value })} /></label><button className="btn" onClick={saveOwn}>Save</button></div></details>
    {cur && cur.kind && <button className="link red" onClick={() => save([[date, null]])}>Empty this day</button>}
  </div></>);
}
