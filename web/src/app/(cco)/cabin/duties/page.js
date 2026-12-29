'use client';
/* The month of the cabin crew, day by day. Click a day to change the duty. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/AppContext';
import { Card } from '@/components/ui';
import CabinTabs from '@/components/CabinTabs';
import DutyEditor, { cabinMonth } from '@/components/DutyEditor';
import { crossCheck, cabinVsPilots } from '@/lib/xcheck.js';
import { parseDuties, setDuty } from '@/lib/cabinduty.js';
import { saveCabin, setChecked } from '@/lib/prog.js';
import { findPerson } from '@/lib/engine.js';
import { addDays } from '@/lib/docs.js';
import { RANK } from '@/lib/config.js';
export default function Duties() {
  const { db, D, S, F, today, date, toast, setDrawer } = useApp(), months = (db.prog.CABIN && db.prog.CABIN.months) || {}, keys = Object.keys(months).sort();
  const [pick, setPick] = useState(null), [q, setQ] = useState(''), [txt, setTxt] = useState(''), [bad, setBad] = useState([]);
  const key = pick && months[pick] ? pick : months[date.slice(0, 7)] ? date.slice(0, 7) : keys[keys.length - 1], R = key && months[key];
  const days = useMemo(() => R ? Array.from({ length: R.period.days }, (_, i) => addDays(R.period.from, i)) : [], [R]);
  const mis = useMemo(() => { const m = new Map(); for (const d of days) { const X = crossCheck(D, S, db, d, 'CABIN'); if (X.ready) for (const r of X.rows) if (!r.why) m.set(r.id + '|' + d, r); } return m; }, [D, S, db, days]);
  const vs = useMemo(() => days.filter(d => d >= today).map(d => [d, cabinVsPilots(D, S, db, d).filter(x => !x.checked)]).filter(x => x[1].length), [D, S, db, days, today]);
  const wrap = useRef(null);
  useEffect(() => { const w = wrap.current, t = w && w.querySelector(`[data-d="${days.includes(date) ? date : today}"]`); if (t) w.scrollLeft = t.offsetLeft - w.querySelector('th').offsetWidth - 60; }, [key, date, today, days]);
  const edit = (id, d) => setDrawer({ key: id + d, body: <DutyEditor id={id} date={d} /> });
  const paste = async () => {
    const year = +(R ? R.period.from : today).slice(0, 4), P = parseDuties(txt, { D, year, find: n => { const f = findPerson(Object.values(D.people), n, {}); return f && f.exact ? f.person : null; } });
    const by = {}, undo = structuredClone(months), err = [...P.bad]; let n = 0;
    for (const x of P.out) { const ym = x.date.slice(0, 7); try { by[ym] = setDuty(by[ym] || cabinMonth(db, D, x.date), x.p, x.date, x.duty, S); n++; } catch (e) { err.push({ text: `${x.p.name} ${x.date}`, why: e.message }); } }
    for (const ym in by) await saveCabin(by[ym]);
    setBad(err); if (n) { toast(`${n} dut${n > 1 ? 'ies' : 'y'} updated`, { label: 'Undo', run: async () => { for (const ym in by) if (undo[ym]) await saveCabin(undo[ym]); } }); setTxt(err.filter(e => e.line).map(e => e.text).join('\n')); } else toast('No duty could be read');
  };
  const u = q.trim().toUpperCase(), L = R ? R.crews.map(c => ({ c, p: D.people[c.id] || c })).filter(x => !u || `${x.p.name} ${x.c.id}`.toUpperCase().includes(u)).sort((a, b) => a.p.name.localeCompare(b.p.name)) : [];
  const cls = k => !k ? '' : /^\d|^AH/.test(k) ? 'f' : /SBY/.test(k) ? 's' : S.offCodes.includes(k) || S.leaveCodes.includes(k) ? 'o' : k === '>' ? 'c' : 'g';
  return (<>
    <CabinTabs />
    <Card title={R ? `Duties of ${new Date(R.period.from + 'T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}` : 'Duties of the month'} right={R && <div className="row">{keys.length > 1 && <select className="inp" aria-label="Month" value={key} onChange={e => setPick(e.target.value)}>{keys.map(k => <option key={k}>{k}</option>)}</select>}<input className="inp" type="search" placeholder="Name or number" value={q} onChange={e => setQ(e.target.value)} /></div>}>
      {!R ? <p className="quiet">No cabin crew programme yet. <Link href="/cabin/update/">Load it, or start by hand</Link>.</p> : <>
        <p className="sub">Click a day to change the duty. Red days do not match the feuille{mis.size ? `: ${mis.size} to check` : ': none'}. A dot marks a duty changed by hand.</p>
        <div className="dgwrap" ref={wrap}><table className="dg"><thead><tr><th>Cabin crew</th>{days.map(d => <th key={d} data-d={d} className={d === today ? 'td' : ''}>{+d.slice(8)}<small>{F.day(d).slice(0, 2)}</small></th>)}</tr></thead><tbody>{L.map(({ c, p }) => <tr key={c.id}><th><b>{p.name}</b><small>{RANK[p.rank] || p.rank} · {c.id}</small></th>{days.map((d, i) => { const k = (c.codes[i] || '').split(' ')[0] === 'AH' ? c.codes[i].replace(' ', '') : (c.codes[i] || '').split(' ')[0], x = mis.get(c.id + '|' + d); return <td key={d}><button className={`${cls(k)} ${x ? 'x' : ''}`} title={x ? `Programme: ${x.prog ? x.prog.text : 'not listed'}. Feuille: ${x.now.text}` : `${p.name}, ${F.day(d)}`} onClick={() => edit(c.id, d)}>{k || '·'}{R.edits && `${c.id}|${d}` in R.edits && <i />}</button></td>; })}</tr>)}</tbody></table></div></>}
    </Card>
    {vs.length > 0 && <Card title="Cabin crew against the pilot programmes"><p className="sub">Coming days without a feuille.</p>{vs.map(([d, X]) => <div key={d}><div className="row" style={{ justifyContent: 'space-between', margin: '6px 0' }}><b>{F.long(d)}</b><button className="link" onClick={() => setChecked(X.map(x => x.sig))}>Mark all as checked</button></div>{X.map(x => <p key={x.sig} className="note warn" style={{ marginBottom: 6 }}>{x.t}{x.d ? ` · ${x.d}` : ''}</p>)}</div>)}</Card>}
    <Card title="Paste duties"><p className="sub">One duty per line: number or name, date, then a code or a flight. If the flight is already known that day, its number is enough.</p>
      <textarea className="inp mono" rows={5} value={txt} onChange={e => setTxt(e.target.value)} placeholder={'41000 30/12 2374\n41000 31/12 SBY 05:00 15:00\n41000 01/01-02/01 RLH\n41000 03/01 1122 ALG HME ALG 07:45 11:15'} aria-label="Duties to update" />
      {bad.map((b, i) => <p key={i} className="note no" style={{ marginBottom: 6 }}>{b.text}: {b.why}</p>)}<button className="btn pri" disabled={!txt.trim()} onClick={paste}>Update duties</button></Card>
  </>);
}
