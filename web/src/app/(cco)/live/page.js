'use client';
/* Live map. The aircraft positions come from open ADS-B networks, shown in their own map. */
import { useMemo, useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card, Sec, STATE, useOpenLeg } from '@/components/ui';
import useWx from '@/components/useWx';
import { stateOf } from '@/lib/engine.js';
import { icao } from '@/lib/wx.js';
import { CITY } from '@/lib/config.js';
const MAPS = { lol: ['adsb.lol', 'https://adsb.lol/'], fi: ['adsb.fi', 'https://globe.adsb.fi/'] };
const fr24 = reg => `https://www.flightradar24.com/data/aircraft/${reg.toLowerCase()}`;
export default function Page() {
  const { D, S, F, date, today, now, online } = useApp(), wx = useWx(), open = useOpenLeg(), [map, setMap] = useState('lol'), [c, setC] = useState({ lat: 30.5, lon: 3, z: 6 });
  const L = useMemo(() => D.all.filter(l => l.date === date && !l.cancelled), [D, date]), air = L.filter(l => stateOf(l, now, S) === 'air'), soon = L.filter(l => ['rep', 'sch'].includes(stateOf(l, now, S))).slice(0, 8), pos = a => wx.p[icao(a)];
  // the feuille gives times, not positions: go to where the flight should be on a straight line
  const go = l => { const a = pos(l.route[0]), b = pos(l.arr); if (!a && !b) return; const k = a && b ? Math.max(0, Math.min(1, (now - l.etd) / (l.eta - l.etd))) : a ? 0 : 1, A = a || b, B = b || a; setC({ lat: +(A[0] + (B[0] - A[0]) * k).toFixed(3), lon: +(A[1] + (B[1] - A[1]) * k).toFixed(3), z: 8 }); };
  const st = [...new Set(L.flatMap(l => l.route))].filter(pos).sort(), url = `${MAPS[map][1]}?lat=${c.lat}&lon=${c.lon}&zoom=${c.z}&hideSidebar`;
  const Row = ({ l }) => <div className="docrow air"><div><b>{l.flt}</b> {l.route.join(' › ')} <Sec s={l.sector} /><small>{l.reg || 'aircraft not known'}, {STATE[stateOf(l, now, S)].toLowerCase()}, {F.t(l.etd)} to {F.t(l.eta)}{F.unit}</small></div><div className="row"><button className="btn sm" onClick={() => go(l)}>Go there</button>{l.reg && <a className="btn sm" href={fr24(l.reg)} target="_blank" rel="noreferrer">Flightradar24</a>}<button className="btn sm" onClick={() => open(l.key)}>Crew</button></div></div>;
  return (<div className="livegrid">
    <Card title="Live map" right={<div className="row"><select className="inp" aria-label="Go to airport" value="" onChange={e => { const p = pos(e.target.value); if (p) setC({ lat: p[0], lon: p[1], z: 9 }); }}><option value="">Go to airport</option>{(st.length ? st : ['ALG', 'ORN', 'CZL', 'HME'].filter(pos)).map(a => <option key={a} value={a}>{a} {CITY[a] || ''}</option>)}</select><button className="btn sm" onClick={() => setC({ lat: 30.5, lon: 3, z: 6 })}>All Algeria</button><button className="btn sm" onClick={() => setMap(map === 'lol' ? 'fi' : 'lol')}>Use {MAPS[map === 'lol' ? 'fi' : 'lol'][0]}</button></div>}>
      {online ? <iframe key={url} className="livemap" src={url} title="Live aircraft map" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups" loading="lazy" /> : <p className="quiet">The live map needs a connection.</p>}
      <p className="sub">Positions: <a className="link" href={MAPS[map][1]} target="_blank" rel="noreferrer">{MAPS[map][0]}</a>, an open network of volunteer receivers. Few receivers cover the south, so an aircraft can be missing here and still be flying.</p>
    </Card>
    <Card title={date === today ? `In flight now: ${air.length}` : `Flights of ${F.long(date)}`}>{air.map(l => <Row key={l.key} l={l} />)}{!air.length && <p className="quiet">No flight should be in the air now, from the times in the documents.</p>}{soon.length > 0 && <><h3 className="lh3">Next</h3>{soon.map(l => <Row key={l.key} l={l} />)}</>}</Card>
  </div>);
}
