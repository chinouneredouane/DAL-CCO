'use client';
import { useMemo, useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card, Empty, Sec, Tel } from '@/components/ui';
import { DhOptions } from '@/components/LegPanel';
import { awayList, deadheads, HOUR } from '@/lib/engine.js';
import { parseAH } from '@/lib/planning.js';
import { RANK, isPilot, CITY } from '@/lib/config.js';
import { day0 } from '@/lib/docs.js';
export default function Positioning() {
  const { D, S, F, db, date, update, toast } = useApp();
  const [f, setF] = useState({ from: 'ALG', to: '', by: '12:00' }), [ah, setAh] = useState('');
  const away = useMemo(() => awayList(D, S, db, date), [D, S, db, date]);
  const st = useMemo(() => [...new Set([...Object.keys(CITY), ...D.all.flatMap(l => l.route)])].sort(), [D]);
  const res = useMemo(() => { if (!f.to || f.to === f.from) return null; const [h, m] = f.by.split(':').map(Number), by = day0(date) + (h * 60 + m) * 6e4 - (S.clock === 'LT' ? S.tzOffsetH * HOUR : 0); return { by, dh: deadheads(D, S, db, f.from, f.to, { after: by - 24 * HOUR, by }) }; }, [f, D, S, db, date]);
  if (!D.all.length) return <Empty />;
  const home = away.filter(a => !a.cont), stay = away.filter(a => a.cont);
  const known = D.dates.includes(new Date(day0(date) + 864e5).toISOString().slice(0, 10));
  return (<>
    <Card title="Carry a crew member to a station">
      <div className="row"><label className="f">From<select className="inp" value={f.from} onChange={e => setF({ ...f, from: e.target.value })}>{st.map(s => <option key={s}>{s}</option>)}</select></label><label className="f">To<select className="inp" value={f.to} onChange={e => setF({ ...f, to: e.target.value })}><option value="">Choose</option>{st.map(s => <option key={s} value={s}>{s}{CITY[s] ? ` ${CITY[s]}` : ''}</option>)}</select></label><label className="f">Must land before ({F.unit === 'Z' ? 'UTC' : 'local'})<input className="inp" type="time" value={f.by} onChange={e => setF({ ...f, by: e.target.value || '12:00' })} /></label></div>
      {res ? <DhOptions dh={res.dh} /> : <p className="sub">Choose a destination: the app looks at the flights of every sector first, direct or with one connection, then at Air Algérie.</p>}
    </Card>
    <Card title={`To bring home: ${home.length}`}>
      {!known && home.length > 0 && <p className="sub">The next day is not loaded, so some of them may simply continue with a flight.</p>}
      {home.length ? <ul className="cands">{home.map(a => <li key={a.id}><div className="c-top"><div><b>{a.p.name}</b><small>{RANK[a.p.rank]} · at {a.at} since {F.t(a.since)}{F.unit}{a.next ? ` · next day ${a.next.kind === 'FLT' ? a.next.code + ' from ' + a.next.from : a.next.kind}` : ''}</small></div>{isPilot(a.p.rank) && <Sec s={a.p.sector} />}<Tel p={a.p} all /></div><DhOptions dh={a.dh} /></li>)}</ul> : <p className="quiet">Nobody has to be brought back to Algiers.</p>}
    </Card>
    <Card title={`Night stop, then continue from there: ${stay.length}`}>
      <ul className="stations">{Object.entries(stay.reduce((o, a) => { const k = `${a.at}|${a.next.code || ''}`; (o[k] = o[k] || []).push(a); return o; }, {})).map(([k, A]) => <li key={k}><b>{k.split('|')[0]}</b><span>{A.map(a => a.p.name.split(',')[0]).join(', ')}</span><small>continue with {k.split('|')[1]}{A[0].next.rep ? `, report ${F.t(A[0].next.rep)}${F.unit}` : ''}</small></li>)}</ul>
    </Card>
    <Card title="Air Algérie timetable"><p className="sub">Without a timetable the app gives AH routes and flight numbers to ask for, but no time. Paste the AH flights you receive to get real connections: <span className="mono">AH 6222 ALG HME 06:30 08:10 135</span> (UTC; the last number is the days, 1 = Monday, and can be left out).{db.ah.length > 0 && ` ${db.ah.length} flights saved.`}</p>
      <textarea className="inp mono" rows={5} value={ah} onChange={e => setAh(e.target.value)} placeholder="AH 6222 ALG HME 06:30 08:10 135" />
      <div className="row"><button className="btn pri" disabled={!ah.trim()} onClick={() => { const r = parseAH(ah, S); if (!r.list.length) { toast('No AH flight read'); return; } update(d => { const k = x => `${x.flt}${x.dep}${x.arr}${x.date || ''}${x.days || ''}`, n = new Set(r.list.map(k)); d.ah = [...d.ah.filter(x => !n.has(k(x))), ...r.list]; }, `${r.list.length} AH flights saved`); setAh(''); }}>Save timetable</button>{db.ah.length > 0 && <button className="btn" onClick={() => update(d => { d.ah = []; }, 'AH timetable removed')}>Remove saved timetable</button>}</div></Card>
  </>);
}
