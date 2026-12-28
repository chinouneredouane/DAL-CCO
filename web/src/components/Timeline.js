'use client';
import { useMemo, useRef } from 'react';
import { useApp } from './AppContext';
import { stateOf, HOUR, MIN } from '@/lib/engine.js';
import { SECTORS } from '@/lib/config.js';
import { useOpenLeg } from './ui';
/* The day by aircraft. Click an empty place to see the dashboard at that hour. */
export default function Timeline({ legs }) {
  const { S, F, clock, ref, setRef, now } = useApp(), open = useOpenLeg(), box = useRef(null);
  const { rows, a, b, hours } = useMemo(() => {
    const m = new Map(); for (const l of legs) { const k = l.reg || l.flt; if (!m.has(k)) m.set(k, { k, sector: l.sector, reg: !!l.reg, L: [] }); m.get(k).L.push(l); }
    const o = s => { const i = SECTORS.findIndex(x => x.id === s); return i < 0 ? 9 : i; };
    const rows = [...m.values()].sort((x, y) => o(x.sector) - o(y.sector) || (x.reg ? x.k.localeCompare(y.k) : x.L[0].std - y.L[0].std));
    const a = Math.floor((Math.min(...legs.map(l => l.etd)) - 30 * MIN) / HOUR) * HOUR, b = Math.ceil((Math.max(...legs.map(l => l.eta)) + 20 * MIN) / HOUR) * HOUR, hours = [];
    for (let t = a; t < b; t += 2 * HOUR) hours.push(t); return { rows, a, b, hours };
  }, [legs]);
  const x = t => `${((t - a) / (b - a)) * 100}%`, inside = clock > a && clock < b;
  const pick = e => { const r = e.currentTarget.getBoundingClientRect(); setRef(Math.round((a + (e.clientX - r.left) / r.width * (b - a)) / (5 * MIN)) * 5 * MIN); };
  return (<div className="tlwrap" ref={box}><div className="tl">
    <div className="tl-row hd"><span /><div className="lane">{hours.map(t => <i key={t} style={{ left: x(t) }}>{F.t(t)}</i>)}</div></div>
    {rows.map(r => <div className="tl-row" key={r.k}><span className={`tl-n ${r.sector || 'none'}`}>{r.reg ? r.k.replace('7T-', '') : r.k}</span>
      <div className="lane" onClick={pick}>{hours.map(t => <u key={t} style={{ left: x(t) }} />)}{inside && <s style={{ left: x(clock) }} />}
        {r.L.map(l => { const st = stateOf(l, clock, S); return <button key={l.key} className={`bar ${l.sector || 'none'} ${st}`} style={{ left: x(l.etd), width: `calc(${((l.eta - l.etd) / (b - a)) * 100}% - 2px)` }} title={`${l.flt} ${l.route.join('-')} ${F.t(l.etd)}-${F.t(l.eta)}`} onClick={e => { e.stopPropagation(); open(l.key); }}><b>{r.reg ? l.flt.replace('AH ', 'AH') : l.route.join(' ')}</b><small>{r.reg ? `${l.dep} ${l.arr}` : ''}</small></button>; })}</div></div>)}
  </div>
  <p className="tl-foot">{ref ? <>Showing the day at {F.t(ref)}{F.unit}. <button className="link" onClick={() => setRef(null)}>Back to live</button></> : inside ? 'The line is the time now. Click an empty place to see another hour.' : now >= b ? 'This day is over. Click an empty place to see any hour of it.' : 'This day has not started. Click an empty place to see any hour of it.'}</p></div>);
}
