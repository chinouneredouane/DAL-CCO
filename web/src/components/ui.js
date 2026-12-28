'use client';
import Link from 'next/link';
import { useApp } from './AppContext';
import { SECTORS, secName, isPilot } from '@/lib/config.js';
import { stateOf, dur, MIN } from '@/lib/engine.js';
import LegPanel from './LegPanel';
export const Sec = ({ s }) => <span className={`sec ${s || 'none'}`}>{secName(s)}</span>;
export const STATE = { cnl: 'Cancelled', blk: 'Blocked', done: 'Completed', lnd: 'Landed', air: 'In flight', rep: 'Crew reporting', sch: 'Scheduled' };
export const last = n => (n || '').split(',')[0].trim();
export function Card({ title, right, children, id, className = '' }) { return <section className={`card ${className}`} id={id}>{(title || right) && <header><h2>{title}</h2>{right}</header>}{children}</section>; }
export function Tabs({ value, set, items }) { return <div className="tabs" role="tablist">{items.map(([k, l, n]) => <button key={String(k)} role="tab" aria-selected={value === k} className={`${value === k ? 'on' : ''} ${k || ''}`} onClick={() => set(k)}>{l}{n != null && <i>{n}</i>}</button>)}</div>; }
export const sectorTabs = (count, extra = []) => [['all', 'All sectors', count('all')], ...SECTORS.map(s => [s.id, s.name, count(s.id)]), ...extra];
export const Tel = ({ p, all }) => p && p.phones && p.phones.length ? <span className="tel">{(all ? p.phones : p.phones.slice(0, 1)).map(t => <a key={t} href={`tel:${t}`} onClick={e => e.stopPropagation()}>{t.replace(/(\d{4})(\d\d)(\d\d)(\d\d)$/, '$1 $2 $3 $4')}</a>)}</span> : null;
export function useOpenLeg() { const { setDrawer } = useApp(); return (key, who) => setDrawer({ key: key + (who || ''), body: <LegPanel legKey={key} who={who} /> }); }
export function Empty() { return <div className="empty"><h2>Load the duty sheet to start</h2><p>Drop the AIMS duty sheet (feuille de mouvement PN) and the two absence sheets (TQA PNT and PNC). The app reads them on this device and builds the dashboard for every sector.</p><Link className="btn pri" href="/update/">Load documents</Link></div>; }
export function when(l, now, S) {
  const st = stateOf(l, now, S);
  if (st === 'air') return `lands in ${dur((l.eta - now) / MIN)}`; if (st === 'rep') return `departs in ${dur((l.etd - now) / MIN)}`;
  if (st === 'sch') { const m = (l.etd - now) / MIN; return m < 24 * 60 ? `departs in ${dur(m)}` : 'scheduled'; }
  return STATE[st].toLowerCase();
}
export function CrewLine({ l }) {
  const { D } = useApp(); const c = l.crew.filter(x => !x.dh), g = r => c.filter(x => r.includes(x.rank));
  const cab = g(['PU', 'SA', 'CA', 'CC']), dh = l.crew.filter(x => x.dh);
  const N = ({ x }) => <span className={x.duty.src === 'change' ? 'new' : ''}>{last(D.people[x.id].name)}{x.mark && <sup title="Instruction or check flight mark">{x.mark}</sup>}</span>;
  return <div className="crewline"><span><small>CPT</small>{g(['CP']).length ? g(['CP']).map(x => <N key={x.id} x={x} />) : <em className={l.prelim ? 'unk' : 'miss'}>{l.prelim ? 'not known' : 'missing'}</em>}</span>
    <span><small>F/O</small>{g(['FO']).length ? g(['FO']).map(x => <N key={x.id} x={x} />) : g(['CP']).length > 1 ? 'second Captain' : <em className={l.prelim ? 'unk' : 'miss'}>{l.prelim ? 'not known' : 'missing'}</em>}</span>
    <span className="cab"><small>Cabin {cab.length}</small>{cab.map(x => <N key={x.id} x={x} />)}</span>
    {dh.length > 0 && <span className="cab"><small>Positioning</small>{dh.map(x => <N key={x.id} x={x} />)}</span>}</div>;
}
export function download(name, data, type = 'text/plain') { const u = URL.createObjectURL(new Blob([data], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
/* one line per crew member for a day */
export function dayRow(D, S, p, date) {
  const mine = (D.byId[p.id] || []).filter(d => d.date === date && !d.removed), nd = (D.byId[p.id] || []).filter(d => d.date > date && !d.removed)[0];
  const f = mine.filter(d => d.kind === 'FLT'), o = mine.filter(d => d.kind !== 'FLT');
  const route = d => { const L = d.legs.map(l => D.legs.get(l.key)); return L.length ? L.reduce((r, l) => [...r, ...l.route.slice(r.length ? 1 : 0)], []).join('-') : `${d.from}-${d.to}`; };
  const flts = d => [...new Set(d.legs.map(l => D.legs.get(l.key).flt + (l.dh ? '*' : '')))].join(' ') || d.code || '';
  const act = f.length ? f.map(d => `${flts(d)} ${route(d)}`).join(' + ') : o.length ? o.map(d => d.kind + (d.used ? ' (called)' : '')).join(', ') : '';
  const r = [...f, ...o].filter(d => d.rep != null), k = f.length ? 'FLT' : o.length ? o[0].kind : '';
  return { p, k, act: act || 'not in the documents', rep: r.length ? Math.min(...r.map(d => d.rep)) : null, rel: r.length ? Math.max(...r.map(d => d.rel)) : null, at: f.length ? f[f.length - 1].to : k ? S.base : '', next: nd && nd.date <= new Date(Date.parse(date + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10) ? (nd.kind === 'FLT' ? `${flts(nd)} ${route(nd)}` : nd.kind) : '', legs: f.flatMap(d => d.legs.map(l => l.key)) };
}
