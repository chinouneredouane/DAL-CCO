'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card, Tabs, sectorTabs, Empty, CrewLine, Sec, STATE, useOpenLeg, when, dayRow } from '@/components/ui';
import Timeline from '@/components/Timeline';
import WeatherBar from '@/components/Weather';
import useWx from '@/components/useWx';
import { wxAlerts } from '@/lib/wx.js';
import { stateOf, alertsOf, awayList } from '@/lib/engine.js';
import { SECTORS, isPilot, secName } from '@/lib/config.js';
import { crossCheck, programmeOf, xAlerts } from '@/lib/xcheck.js';

export default function Dashboard() {
  const { db, D, S, F, date, clock, ref, today, now, toast } = useApp(), wx = useWx(), open = useOpenLeg();
  const [sec, setSec] = useState('all'), [more, setMore] = useState(false), [allAl, setAllAl] = useState(false);
  const day = useMemo(() => D.all.filter(l => l.date === date), [D, date]);
  const legs = useMemo(() => sec === 'all' ? day : day.filter(l => l.sector === sec), [day, sec]);
  const al = useMemo(() => alertsOf(D, S, db, date, [...wxAlerts(day, wx, now), ...xAlerts(D, S, db, date)]), [D, S, db, date, day, wx, Math.floor(now / 3e5)]);
  const away = useMemo(() => awayList(D, S, db, date), [D, S, db, date]);
  const rows = useMemo(() => Object.values(D.people).map(p => dayRow(D, S, p, date)), [D, S, date]);
  if (!D.all.length) return <div className="withwx"><div><Empty /></div><WeatherBar legs={[]} /></div>;
  const by = k => legs.filter(l => k.includes(stateOf(l, clock, S)));
  const cur = by(['air', 'rep', 'lnd', 'blk']).sort((a, b) => ['blk', 'air', 'rep', 'lnd'].indexOf(stateOf(a, clock, S)) - ['blk', 'air', 'rep', 'lnd'].indexOf(stateOf(b, clock, S)) || a.eta - b.eta), next = by(['sch']), done = by(['done', 'cnl']);
  const cnt = f => rows.filter(f).length, part = !D.sheetDates.includes(date), prev = D.preview[date], fromProg = day.some(l => l.prog);
  const pdf = async () => { try { (await import('@/lib/pdf.js')).dayPdf(D, S, db, date, clock, sec === 'all' ? null : sec); } catch (e) { toast('The PDF could not be made: ' + e.message); } };
  return (<div className="withwx"><div className="wxmain">
    <div className="tiles">{SECTORS.map(s => { const L = day.filter(l => l.sector === s.id && !l.cancelled), R = programmeOf(db.prog, s.id, date), any = db.prog[s.id] && Object.keys(db.prog[s.id].months).length, X = crossCheck(D, S, db, date, s.id); return (
      <Link key={s.id} href={`/s/${s.id.toLowerCase()}/`} className={`tile ${s.id}`}><div><b>{s.name}</b><span>Manage ›</span></div><p><strong>{L.length}</strong> flight{L.length === 1 ? '' : 's'} <strong>{L.filter(l => stateOf(l, clock, S) === 'air').length}</strong> in the air</p><small className={R ? '' : 'w'}>{R ? `Programme ${R.period.from.slice(8)}/${R.period.from.slice(5, 7)} to ${R.period.to.slice(8)}/${R.period.to.slice(5, 7)}, ${R.crews.length} pilots` : any ? 'Its programme does not cover this day' : 'Programme not loaded'}</small>{X.notCovered && <small className="w">Not in the feuille of this day</small>}{X.ready && <small className={X.open ? 'w' : 'g'}>{X.open ? `${X.open} difference${X.open > 1 ? 's' : ''} with the feuille to check` : 'Feuille follows the programme'}</small>}</Link>); })}{(() => { const X = crossCheck(D, S, db, date, 'CABIN'), R = programmeOf(db.prog, 'CABIN', date), C = rows.filter(r => !isPilot(r.p.rank)); return <Link href="/cabin/" className="tile CABIN"><div><b>Cabin crew</b><span>Manage ›</span></div><p><strong>{C.filter(r => r.k === 'FLT').length}</strong> flying <strong>{C.filter(r => /SBY/.test(r.k)).length}</strong> standby</p><small className={R ? '' : 'w'}>{R ? `Programme ${R.period.from.slice(8)}/${R.period.from.slice(5, 7)} to ${R.period.to.slice(8)}/${R.period.to.slice(5, 7)}, ${R.crews.length} crew` : 'Programme not loaded'}</small>{X.ready && <small className={X.open ? 'w' : 'g'}>{X.open ? `${X.open} difference${X.open > 1 ? 's' : ''} with the feuille to check` : 'Feuille follows the programme'}</small>}</Link>; })()}</div>
    <div className="bar1"><Tabs value={sec} set={setSec} items={sectorTabs(k => k === 'all' ? day.length : day.filter(l => l.sector === k).length)} /><button className="btn" onClick={pdf}>Download PDF</button></div>
    {part && <div className="banner">{fromProg ? `${F.long(date)} comes from the sector programmes${prev ? ' and the next-day column of the day before' : ''}.` : `This is a partial view of ${F.long(date)}, built from the next-day column of the day before.`} Flights are shown as whole rotations. <Link href="/update/">Load its duty sheet</Link></div>}
    {!D.dates.includes(today) && !ref && <div className="banner">No document for today. You are looking at {F.long(date)}. <Link href="/update/">Load today&apos;s duty sheet</Link></div>}

    <div className="dash">
      <div className="col">
        <Card title={ref ? `At ${F.t(ref)}${F.unit}` : 'Now'} right={<span className="tally"><b>{by(['air']).length}</b> in flight <b>{by(['rep']).length}</b> reporting <b>{by(['blk']).length}</b> blocked</span>}>
          {cur.length ? <div className="now">{cur.map(l => { const st = stateOf(l, clock, S), pc = Math.max(0, Math.min(1, (clock - l.etd) / (l.eta - l.etd))); return (
            <button key={l.key} className={`fl ${st} ${l.sector || 'none'}`} onClick={() => open(l.key)}>
              <div className="fl-a"><b>{l.flt}</b><Sec s={l.sector} /><span className={`st ${st}`}>{STATE[st]}</span><small>{l.reg}</small></div>
              <div className="fl-r"><span><b>{l.route[0]}</b>{F.t(l.etd)}</span><div className="trk"><i style={{ width: `${pc * 100}%` }} />{st === 'air' && <svg viewBox="0 0 24 24" style={{ left: `${pc * 100}%` }}><path d="M21 12c0-1-1-1.500-2-1.500h-5L9 3H7l2.500 7.500H5L3 8H1.500l1 4-1 4H3l2-2.500h4.500L7 21h2l5-7.500h5c1 0 2-.5 2-1.500z" /></svg>}<em>{st === 'blk' ? (l.op.note || 'needs a decision') : when(l, clock, S)}{l.delay ? `, ${l.delay} min late` : ''}</em></div><span><b>{l.arr}</b>{F.t(l.eta)}</span></div>
              <CrewLine l={l} />
            </button>); })}</div> : <p className="quiet">{next.length ? `No flight in progress. The next one is ${next[0].flt} at ${F.t(next[0].etd)}${F.unit}.` : 'No flight in progress.'}</p>}
        </Card>
        <Card title="Coming flights" right={<span className="tally"><b>{next.length}</b></span>}>
          {next.length ? <div className="list">{(more ? next : next.slice(0, 12)).map(l => <button key={l.key} className="li" onClick={() => open(l.key)}><time>{F.t(l.etd)}{l.delay > 0 && <small>+{l.delay}</small>}</time><div><div className="li-t"><b>{l.flt}</b><span>{l.route.join(' › ')}</span><Sec s={l.sector} /><small>{l.reg}</small></div><CrewLine l={l} /></div></button>)}</div> : <p className="quiet">Nothing more on this day.</p>}
          {next.length > 12 && <button className="btn sm" onClick={() => setMore(!more)}>{more ? 'Show less' : `Show all ${next.length}`}</button>}
          {done.length > 0 && <p className="quiet"><Link href="/flights/">{done.length} flight{done.length > 1 ? 's' : ''} completed or cancelled</Link></p>}
        </Card>
      </div>
      <div className="col">
        <Card title="Needs attention" right={<span className="tally"><b>{al.length}</b></span>}>
          {al.length ? <ul className="al">{(allAl ? al : al.slice(0, 7)).map((a, i) => <li key={i} className={a.lvl}>{a.leg ? <button onClick={() => open(a.leg)}><b>{a.t}</b><small>{a.d}</small></button> : <Link href={a.href || '/'}><b>{a.t}</b><small>{a.d}</small></Link>}</li>)}</ul> : <p className="quiet">Every flight has its crew and every absence is covered.</p>}
          {al.length > 7 && <button className="btn sm" onClick={() => setAllAl(!allAl)}>{allAl ? 'Show less' : `Show all ${al.length}`}</button>}
        </Card>
        <Card title="Crew of the day" right={<Link className="link" href="/pilots/">Open</Link>}>
          <table className="t mini"><thead><tr><th></th><th>Flying</th><th>Standby</th><th>EOS / free</th><th>Away</th></tr></thead><tbody>
            {[...SECTORS.map(s => [s.name, r => isPilot(r.p.rank) && r.p.sector === s.id, s.id]), ['To confirm', r => isPilot(r.p.rank) && !r.p.sector, 'none'], ['Cabin crew', r => !isPilot(r.p.rank), 'cabin']].map(([n, f, k]) => <tr key={n}><td><i className={`dot ${k}`} />{n}</td><td>{cnt(r => f(r) && r.k === 'FLT')}</td><td>{cnt(r => f(r) && /SBY/.test(r.k))}</td><td>{cnt(r => f(r) && ['EOS', 'AVLB'].includes(r.k))}</td><td>{away.filter(a => f({ p: a.p })).length}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Away from Algiers at the end of the day" right={<Link className="link" href="/positioning/">Open</Link>}>
          {away.length ? <ul className="stations">{Object.entries(away.reduce((o, a) => { (o[a.at] = o[a.at] || []).push(a); return o; }, {})).map(([k, A]) => <li key={k}><b>{k}</b><span>{A.length} crew</span>{A.some(a => !a.cont) ? <em>{A.filter(a => !a.cont).length} to bring home</em> : <small>continue {[...new Set(A.map(a => a.next && (a.next.code || '')))].filter(Boolean).join(', ')}</small>}</li>)}</ul> : <p className="quiet">Everybody ends at base.</p>}
        </Card>
      </div>
    </div>
    {legs.length > 0 && <Card title={part ? 'The day by flight' : 'The day by aircraft'}><Timeline legs={legs} /></Card>}
  </div><WeatherBar legs={day} /></div>);
}
