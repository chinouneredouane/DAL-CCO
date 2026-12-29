'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApp } from './AppContext';
import { destinations, station, words, say, how, level, at, icao, readTaf, readMetar } from '@/lib/wx.js';
import useWx, { refreshWx } from './useWx';
import { CITY } from '@/lib/config.js';
import { dur, MIN } from '@/lib/engine.js';
export const Dot = ({ l, none }) => <i className={`wxd ${none ? 'n' : 'l' + l}`} title={none ? 'No report' : ['Nothing special', 'To watch', 'Look at it'][l]} />;
const age = (t, now) => dur((now - t) / MIN);
/* raw TAF, one group per line, the group active at the next landing marked */
export function Taf({ T, t }) {
  const P = T.raw.replace(/\s(?=(BECMG|TEMPO|PROB\d\d|FM\d{6})\b)/g, '\n').replace(/(PROB\d\d)\nTEMPO/g, '$1 TEMPO').split('\n');
  return <pre className="wxraw">{P.map((x, i) => { const g = T.groups[i]; return <span key={i} className={`${g && t && t >= g.from && t < g.to && i ? 'act' : ''} ${g && level(g) ? 'l' + level(g) : ''}`}>{x}{'\n'}</span>; })}</pre>;
}
export function Reports({ d, now, F }) {
  return (<div className="wxrep">
    {d.M ? <><small>METAR, {age(d.M.t, now)} ago{d.old ? ': old report' : ''}</small><pre className="wxraw">{d.M.raw}</pre></> : <p className="sub">No METAR is published for {d.k || d.a}.</p>}
    {d.T ? <><small>TAF until {F.t(d.T.to)}{F.unit} on {new Date(d.T.to).getUTCDate()}</small><Taf T={d.T} t={d.next && d.next.eta} /></> : <p className="sub">No TAF {d.M ? 'is published or loaded' : ''} for this airport.</p>}
    {d.ahead.length > 0 && <ul className="why">{d.ahead.map((x, i) => <li key={i} className={x.level === 2 ? 'no' : 'warn'}>{F.t(Math.max(x.from, now - now % 36e5))} to {F.t(x.to)}{F.unit}: {say(x)}</li>)}</ul>}
  </div>);
}
const usedNow = ref => ref ?? Date.now();
/* the bar on the right of the dashboard */
export default function WeatherBar({ legs }) {
  const { F, now } = useApp(), wx = useWx(), [open, setOpen] = useState(null), [hide, setHide] = useState(() => { try { return (localStorage.getItem('dal.wxbar') ?? (innerWidth < 1100 ? '0' : '1')) === '0'; } catch (e) { return false; } });
  const L = legs.length ? destinations(legs, wx, now) : ['ALG', 'ORN', 'CZL', 'AAE', 'HME', 'GHA', 'AZR', 'TMR', 'TIN', 'IAM'].map(a => station(a, wx, now));
  const flip = () => { setHide(!hide); try { localStorage.setItem('dal.wxbar', hide ? '1' : '0'); } catch (e) {} };
  const bad = L.filter(d => d.level).length;
  return (<aside className={`wxbar ${hide ? 'mini' : ''}`} aria-label="Weather at destinations">
    <header><button className="wxt" onClick={flip} aria-expanded={!hide} title={hide ? 'Show the weather' : 'Hide the weather'}><h2>Weather</h2>{bad > 0 && <b>{bad}</b>}<span>{hide ? '‹' : '›'}</span></button></header>
    {hide ? <div className="wxm">{L.map(d => <button key={d.a} onClick={flip} title={`${d.a}: ${d.M ? words(d.M) : 'no report'}`}>{d.a}<Dot l={d.level} none={!d.M} /></button>)}</div> : <>
      <div className="wxl">{L.map(d => <div key={d.a} className={`wxi l${d.level} ${open === d.a ? 'o' : ''}`}><button aria-expanded={open === d.a} onClick={() => setOpen(open === d.a ? null : d.a)}>
        <span className="wxa"><Dot l={d.level} none={!d.M} /><b>{d.a}</b><small>{CITY[d.a] || ''}</small>{d.M && d.M.temp != null && <em>{d.M.temp}°</em>}</span>
        <span className="wxw">{d.M ? words(d.M) : 'no METAR for this airport'}{d.old ? ' (old report)' : ''}</span>
        {d.next && <span className={`wxn ${d.f ? 'l' + d.f.level : ''}`}>{d.next.l.flt} lands {F.t(d.next.eta)}{d.f ? `: ${say(d.f.bad)}` : d.T ? ': after the TAF period' : ': no TAF'}</span>}</button>
        {open === d.a && <Reports d={d} now={now} F={F} />}</div>)}</div>
      <footer><small>{wx.at ? `Read ${age(Date.parse(wx.at), now)} ago` : 'Loading the reports'}</small><button className="link" onClick={() => refreshWx()}>Refresh</button><Link className="link" href="/weather/">All airports</Link></footer></>}
  </aside>);
}
/* departure and destination weather of one flight */
export function LegWx({ l }) {
  const { F, now } = useApp(), wx = useWx(), T = readTaf(wx.t[icao(l.arr)], now), f = l.eta > now ? at(T, l.eta) : null;
  const R = [[l.route[0], station(l.route[0], wx, now)], [l.arr, station(l.arr, wx, now)]];
  return (<><h3>Weather</h3><div className="twocol">{R.map(([a, d], i) => <div key={i}><small>{a} now</small><b><Dot l={d.now} none={!d.M} /> {d.M ? words(d.M) : 'no METAR'}</b></div>)}</div>
    {f && <p className={`note ${f.level === 2 ? 'no' : f.level ? 'warn' : 'ok'}`}>{l.arr} at landing, {F.t(l.eta)}{F.unit}: {say(f.bad)}</p>}
    <details><summary>METAR and TAF</summary>{R.map(([a, d], i) => <Reports key={i} d={{ ...d, next: i ? { eta: l.eta } : null }} now={now} F={F} />)}</details></>);
}
