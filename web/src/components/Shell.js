'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { useApp } from './AppContext';
import { lockNow } from './Lock';
import MustCheck from './MustCheck';
import DutyEditor from './DutyEditor';
import { useOpenLeg } from './ui';
import { alertsOf } from '@/lib/engine.js';
import { isPilot, SECTORS } from '@/lib/config.js';
const P = { wx: 'M7 18h10a4 4 0 000-8 6 6 0 00-11.500 1.500A3.500 3.500 0 007 18z', live: 'M12 21s7-6.500 7-12a7 7 0 10-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z', x: 'M4 12l5 5L20 6', dash: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z', fl: 'M2 16l20-6-3-3-6 2-6-6-2 1 3 6-4 1-2-2-1 1z', pil: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-7 8-7s8 3 8 7z', cab: 'M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM1 20c0-4 3-7 7-7s7 3 7 7zM17 20h6c0-4-3-7-6-7', dh: 'M4 7h12l-3-3M20 17H8l3 3', plan: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h4', tr: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', up: 'M12 3v12M7 10l5 5 5-5M4 21h16', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' };
const NAV = [['/', 'dash', 'Dashboard'], ['/flights/', 'fl', 'Flights'], ['/pilots/', 'pil', 'Pilots'], ['/cabin/', 'cab', 'Cabin crew'], ['/crosscheck/', 'x', 'Cross-check'], ['/weather/', 'wx', 'Weather'], ['/live/', 'live', 'Live map'], ['/positioning/', 'dh', 'Positioning'], ['/planning/', 'plan', 'Planning'], ['/treatment/', 'tr', 'Daily treatment'], ['/update/', 'up', 'Update'], ['/settings/', 'set', 'Settings']];
const ALLS = [...SECTORS.map(s => s.id), 'CABIN'];
const LINE = ['wx', 'live', 'x', 'dh', 'plan', 'tr', 'up', 'set'];
const Icon = ({ n }) => <svg viewBox="0 0 24 24" aria-hidden="true" fill={LINE.includes(n) ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth={LINE.includes(n) ? 2 : 0} strokeLinecap="round" strokeLinejoin="round"><path d={P[n]} /></svg>;

export default function Shell({ children }) {
  const { db, S, D, F, date, setDate, clock, ref, today, online, update, setDrawer } = useApp(), openLeg = useOpenLeg();
  const raw = usePathname() || '/', p = raw.endsWith('/') ? raw : raw + '/';
  const bad = useMemo(() => D ? alertsOf(D, S, db, date).filter(a => a.lvl === 'error').length : 0, [D, S, db, date]);
  if (!D) return <div className="boot"><div className="mark"><span>DAL</span><b>CCO</b></div></div>;
  const un = Object.values(D.people).filter(x => isPilot(x.rank) && !x.sector).length;
  const i = D.dates.indexOf(date), title = p === '/cabin/duties/' ? 'Cabin crew duties' : p === '/cabin/update/' ? 'Cabin crew update' : (NAV.find(n => n[0] === p) || [])[2] || 'DAL CCO';
  return (<div className="app">
    <aside className="side">
      <div className="brand"><div className="mark"><span>DAL</span><b>CCO</b></div><div><b>Crew control</b><small>Domestic Airlines</small></div></div>
      <nav className="nav">{NAV.map(([h, ic, l]) => <Link key={h} href={h} className={p === h || (h === '/cabin/' && p.startsWith('/cabin/')) ? 'on' : ''} aria-current={p === h ? 'page' : undefined}><Icon n={ic} /><span>{l}</span>{h === '/' && bad > 0 && <i className="cnt">{bad}</i>}{h === '/pilots/' && un > 0 && <i className="cnt y">{un}</i>}</Link>)}<p className="navh">Manage a sector</p>{SECTORS.map(s => <Link key={s.id} href={`/s/${s.id.toLowerCase()}/`} className={`ns ${s.id}`}><i className="dot" /><span>{s.name}</span></Link>)}<Link href="/cabin/duties/" className="ns CABIN"><i className="dot" /><span>Cabin crew duties</span></Link></nav>
      <div className="foot"><button className="link" onClick={lockNow}>Lock</button><br />Version {new Date(process.env.NEXT_PUBLIC_BUILD).toLocaleDateString('en-GB')}</div>
    </aside>
    <div className="main">
      <header className="top">
        <h1>{title}</h1>
        {D.dates.length > 0 && <div className="days"><button aria-label="Previous day" disabled={i <= 0} onClick={() => setDate(D.dates[i - 1])}>‹</button>
          <select aria-label="Day" value={date} onChange={e => setDate(e.target.value)}>{D.dates.map(d => <option key={d} value={d}>{F.day(d)}{d === today ? ' (today)' : ''}{D.sheetDates.includes(d) ? '' : D.preview[d] ? ' · partial' : ' · programme'}</option>)}</select>
          <button aria-label="Next day" disabled={i >= D.dates.length - 1} onClick={() => setDate(D.dates[i + 1])}>›</button></div>}
        <span className="sp" />
        <MustCheck D={D} S={S} db={db} sectors={ALLS} viewed={date} from={today} actions={(i, close) => i.s === 'CABIN' ? (i.id ? <button onClick={() => { close(); setDrawer({ key: i.sig, body: <DutyEditor id={i.id} date={i.date} /> }); }}>Update duty</button> : <Link href="/cabin/duties/" onClick={close}>Duties</Link>) : <>{i.leg && <button onClick={() => { close(); openLeg(i.leg, i.id); }}>Open flight</button>}<Link href={`/s/${i.s.toLowerCase()}/import/`} onClick={close}>Update {i.n}</Link></>} />
        {!online && <span className="net">Offline</span>}
        <button className={`clock ${ref ? 'past' : ''}`} title="Switch between UTC and local time" onClick={() => update(d => { d.settings.clock = S.clock === 'LT' ? 'Z' : 'LT'; })}>{F.t(clock)}<small>{S.clock === 'LT' ? 'local' : 'UTC'}</small></button>
        {p !== '/update/' && <Link className="btn pri" href="/update/">Load documents</Link>}
      </header>
      <main className="view" key={p}>{children}</main>
    </div>
  </div>);
}
