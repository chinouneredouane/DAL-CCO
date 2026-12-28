'use client';
import { useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card, Tabs, sectorTabs, Empty, Sec, STATE, CrewLine, useOpenLeg } from '@/components/ui';
import { stateOf } from '@/lib/engine.js';
export default function Flights() {
  const { D, S, F, db, date, clock } = useApp(), open = useOpenLeg(), [sec, setSec] = useState('all'), [q, setQ] = useState('');
  if (!D.all.length) return <Empty />;
  const day = D.all.filter(l => l.date === date), u = q.trim().toUpperCase();
  const L = day.filter(l => (sec === 'all' || l.sector === sec) && (!u || `${l.flt} ${l.route.join(' ')} ${l.reg} ${l.crew.map(c => D.people[c.id].name).join(' ')}`.toUpperCase().includes(u)));
  return (<>
    <div className="bar1"><Tabs value={sec} set={setSec} items={sectorTabs(k => k === 'all' ? day.length : day.filter(l => l.sector === k).length)} /><input className="inp" type="search" placeholder="Flight, station, aircraft or name" value={q} onChange={e => setQ(e.target.value)} /><button className="btn" onClick={async () => (await import('@/lib/pdf.js')).dayPdf(D, S, db, date, clock, sec === 'all' ? null : sec)}>Download PDF</button></div>
    <Card title={`${F.long(date)}: ${L.length} ${D.preview[date] ? 'rotations' : 'flights'}`}>
      <div className="scroll"><table className="t"><thead><tr><th>Flight</th><th>Route</th><th>Departs</th><th>Lands</th><th>Aircraft</th><th>State</th><th>Crew</th></tr></thead><tbody>{L.map(l => { const st = stateOf(l, clock, S); return <tr key={l.key} className="click" tabIndex={0} onClick={() => open(l.key)} onKeyDown={e => e.key === 'Enter' && open(l.key)}><td className="num"><b>{l.flt}</b></td><td>{l.route.join(' › ')}</td><td className="num">{F.t(l.etd)}{l.delay > 0 && <em className="late">+{l.delay}</em>}</td><td className="num">{F.t(l.eta)}</td><td>{l.reg || ''} <Sec s={l.sector} /></td><td><span className={`st ${st}`}>{STATE[st]}</span></td><td><CrewLine l={l} /></td></tr>; })}</tbody></table></div>
      {!L.length && <p className="quiet">No flight matches.</p>}
    </Card>
  </>);
}
