'use client';
import { useState } from 'react';
import { Link, OutLink, usePathname, useRouter } from '@/sector/nav.js';
import { useApp } from './AppContext.js';
import { RANK } from '@/sector/lib/fmt.js';
import { monthLabel } from '@/sector/lib/months.js';
import Store from '@/sector/lib/store.js';
import { SECTORS } from '@/lib/config.js';
import MustCheck from '@/components/MustCheck';
import useCco from '@/components/useCco';
import { SECN } from '@/sector/current.js';
const NAV = [['/', '◧', 'Dashboard'], ['/crosscheck/', '✓', 'Cross-check'], ['/roster/', '▦', 'Roster'], ['/rosters/', '☰', 'Pilot rosters'], ['/hours/', '◷', 'Block hours'], ['/rotations/', '⇢', 'Rotations'], ['/alerts/', '!', 'Alerts'], ['/training/', '✦', 'Training'], ['/audit/', '▤', 'Audit'], ['/swaps/', '⇄', 'Swaps'], ['/planning/', '✎', 'Planning'], ['/import/', '⤓', 'Update'], ['/settings/', '⚙', 'Settings']];
const TITLE = { '/': 'Dashboard', '/crosscheck/': 'Programme, feuille and TQA', '/roster/': 'Roster', '/rosters/': 'Individual pilot rosters', '/hours/': 'Block hours', '/rotations/': 'Rotations and crew pairing', '/alerts/': 'Alerts', '/training/': 'Training', '/audit/': 'Audit du secteur', '/swaps/': 'Crew swaps (permutations)', '/planning/': 'Planning messages and Change Brief', '/import/': 'Programme update', '/settings/': 'Settings and rules', '/crew/': 'Pilot' };

function Search() {
  const { R, isInstr, S, toast } = useApp(), router = useRouter(), [q, setQ] = useState('');
  const find = v => { v = (v || '').trim().toLowerCase(); if (!v) return null; const m = v.match(/\((\d{4,6})\)/); if (m) v = m[1]; return R.crews.find(c => c.id === v) || R.crews.find(c => (c.name + ' ' + c.id).toLowerCase().includes(v)); };
  const go = v => { const c = find(v); if (c) { setQ(''); router.push(`/crew/?id=${c.id}`); } else if (v.trim()) toast(`No ${SECN()} pilot matches "${v.trim()}"`); };
  return (<><input className="inp" id="gsearch" list="gpilots" placeholder="Search pilot by name or ID" autoComplete="off" style={{ width: 240 }} value={q} onChange={e => { setQ(e.target.value); if (/\(\d+\)$/.test(e.target.value)) go(e.target.value); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go(q); } }} />
    <datalist id="gpilots">{R.crews.map(c => <option key={c.id} value={`${c.name} (${c.id})`}>{RANK[c.rank]}{isInstr(c.id) ? ' · ' + S.instructorRole : ''}</option>)}</datalist></>);
}
/* mismatches of this sector only */
function Must({ sector }) {
  const { D, S, db } = useCco(), [one] = useState([sector]); if (!D) return null;
  const today = new Date().toISOString().slice(0, 10), past = D.sheetDates.filter(d => d <= today);
  return <MustCheck D={D} S={S} db={db} sectors={one} viewed={D.dates.includes(today) && D.sheetDates.includes(today) ? today : past[past.length - 1]} from={today} actions={(i, close) => <>{i.id && <Link href={`/crew/?id=${i.id}`} onClick={close}>Open pilot</Link>}<Link href="/import/" onClick={close}>Update</Link></>} />;
}
export default function Shell({ children }) {
  const app = useApp(), path = usePathname(), p = path.endsWith('/') ? path : path + '/';
  if (!app.ready) return <div className="lock" />;
  const { R, EV, swaps, online, monthKeys, refresh, sector } = app;
  const viol = EV ? EV.alerts.filter(a => a.sev === 'VIOLATION').length : 0, pend = swaps.filter(s => s.status === 'pending').length;
  const free = ['/import/', '/settings/', '/crosscheck/'].includes(p);
  return (<div className={`app sx-${sector}`}>
    <aside className="side">
      <div className="brand"><div className="mark"><span>{SECN()}</span><span>CS</span></div><div><b>{SECN()}</b><small>Chef Secteur · ALG</small></div></div>
      <nav className="nav"><OutLink href="/" className="up"><span className="ic">‹</span>All sectors</OutLink>{NAV.map(([h, ic, l]) => <Link key={h} href={h} className={p === h ? 'on' : ''}><span className="ic">{ic}</span>{l}{l === 'Alerts' && viol > 0 && <span className="cnt">{viol}</span>}{l === 'Swaps' && pend > 0 && <span className="cnt" style={{ background: 'var(--yel-d)', color: 'var(--yel)' }}>{pend}</span>}</Link>)}</nav>
      <div className="foot">Times in UTC (Z) · LT = UTC+1</div>
    </aside>
    <div className="main">
      <div className="secbar"><OutLink href="/">All sectors</OutLink>{SECTORS.map(s => <OutLink key={s.id} href={`/s/${s.id.toLowerCase()}/`} className={`sb-${s.id} ${s.id === sector ? 'on' : ''}`} aria-current={s.id === sector ? 'page' : undefined}>{s.name}</OutLink>)}</div>
      <header className="top">
        <div><h1>{TITLE[p] || SECN()}</h1><div className="meta">{R ? `${monthLabel(R.period.from.slice(0, 7))} · ${R.crews.length} pilots · ${R.source}${EV && EV.history ? ` · checked with ${monthLabel(EV.history)}` : ''}` : `${SECN()}: no programme loaded`}</div></div>
        <span className="sp" /><Must sector={sector} />{!online && <span className="net">Offline</span>}
        {monthKeys.length > 1 && R && <select className="inp" id="month" value={R.period.from.slice(0, 7)} onChange={e => { Store.setActive(e.target.value); refresh(); }} title="Roster month">{monthKeys.map(k => <option key={k} value={k}>{monthLabel(k)}</option>)}</select>}
        {R && <Search />}{p !== '/import/' && <Link className="btn pri top-import" href="/import/">Update {SECN()}</Link>}
      </header>
      <main className="view" key={p}>{R || free ? children : <div className="empty"><h2 style={{ color: 'var(--text)' }}>No {SECN()} programme yet</h2><p>Load the {SECN()} programme from AIMS. Its pilots, roster, alerts, hours and audit are then built for this sector only.</p><Link className="btn pri" href="/import/">Update {SECN()}</Link></div>}</main>
    </div>
  </div>);
}
