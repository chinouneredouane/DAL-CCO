'use client';
import { useMemo, useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card } from '@/components/ui';
import useWx, { refreshWx } from '@/components/useWx';
import { Reports, Dot } from '@/components/Weather';
import { ICAO, destinations, station, words, say } from '@/lib/wx.js';
import { CITY } from '@/lib/config.js';
export default function Page() {
  const { D, F, date, now } = useApp(), wx = useWx(), [q, setQ] = useState(''), [all, setAll] = useState(false);
  const day = useMemo(() => D.all.filter(l => l.date === date), [D, date]), dest = destinations(day, wx, now), has = new Set(dest.map(d => d.a)), u = q.trim().toUpperCase();
  const rest = Object.keys(ICAO).filter(a => !has.has(a)).map(a => station(a, wx, now)).sort((a, b) => b.level - a.level || a.a.localeCompare(b.a)), hit = d => !u || `${d.a} ${d.k} ${CITY[d.a] || ''}`.toUpperCase().includes(u);
  const Grid = ({ L }) => <div className="wxgrid">{L.map(d => <section key={d.a} className={`wxcard ${d.M || d.T ? 'l' + d.level : ''}`}><header><Dot l={d.level} none={!d.M} /><b>{d.a}</b><span>{CITY[d.a] || ''} {d.k}</span></header><p>{d.M ? words(d.M) : 'No METAR'}{d.M && d.M.temp != null ? `, ${d.M.temp}°C` : ''}{d.M && d.M.qnh ? `, QNH ${d.M.qnh}` : ''}</p>{d.next && <p className={`wxn ${d.f ? 'l' + d.f.level : ''}`}>{d.next.l.flt} lands {F.t(d.next.eta)}{F.unit}{d.f ? `: ${say(d.f.bad)}` : ''}</p>}<Reports d={d} now={now} F={F} /></section>)}</div>;
  return (<>
    <div className="bar1"><input className="inp" type="search" placeholder="Airport: ALG, DAAG or Alger" value={q} onChange={e => setQ(e.target.value)} /><button className="btn" onClick={() => refreshWx()}>Refresh</button></div>
    <Card title={`Destinations of ${F.long(date)}`}><p className="sub">Red: visibility under 1500 m, ceiling under 500 ft, wind or gusts 35 kt or more, thunderstorm, freezing, snow, sandstorm. Yellow: under 5000 m, under 1000 ft, 25 kt or more, dust, sand, fog nearby, CB. These colours draw attention: they are not your operating minima.</p>{dest.filter(hit).length ? <Grid L={dest.filter(hit)} /> : <p className="quiet">No destination {u ? 'matches' : 'on this day'}.</p>}</Card>
    <Card title="Other airports">{all || u ? <Grid L={rest.filter(hit)} /> : <button className="btn" onClick={() => setAll(true)}>Show {rest.length} other airports</button>}</Card>
    <p className="sub">METAR and TAF: NOAA Aviation Weather Center, copied about every 20 minutes{wx.tafAt ? ` (last copy ${F.t(Date.parse(wx.tafAt))}${F.unit})` : ''}; newer METAR from the VATSIM relay. For information: use the official briefing for the flight.</p>
  </>);
}
