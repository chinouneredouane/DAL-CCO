'use client';
/* Result of the cross-check for one sector. Used in the overview and inside each sector. */
import { crossCheck, XT } from '@/lib/xcheck.js';
import { secName, RANK } from '@/lib/config.js';
import { setChecked } from '@/lib/prog.js';
import c from './xcheck.module.css';
export default function XCheck({ D, S, db, date, sector, dayText, onLeg }) {
  const X = crossCheck(D, S, db, date, sector), n = sector === 'CABIN' ? 'Cabin crew' : secName(sector);
  if (!X.ready) return <p className={c.quiet}>{X.notCovered ? `The feuille of ${dayText} was printed for ${X.notCovered.map(secName).join(', ')} only. Print it with ${n} too, or load a second one: the app joins them. Until then, the day comes from the ${n} programme.` : X.needProg ? `No ${n} programme covers ${dayText}. Load it in the ${n} update.` : `The feuille de mouvement of ${dayText} is not loaded. Load it in the overview, under Update.`}</p>;
  return (<div className={c.wrap}>
    <div className={c.sum}><span><b>{X.ok}</b> as programmed</span><span className={X.open ? c.bad : c.good}><b>{X.open}</b> to explain</span><span><b>{X.rows.length - X.open}</b> explained or checked</span></div>
    {X.partial && <p className={c.warn}>The feuille of this day is not loaded: only the next-day column of the day before could be compared.</p>}
    {X.flights.map((f, i) => <p key={i} className={c.warn}>{f.t}. <button className={c.lk} onClick={() => setChecked([f.sig], !f.checked)}>{f.checked ? 'Checked, undo' : 'Mark as checked'}</button></p>)}
    {X.rows.length > 0 && <div className={c.scroll}><table className={c.t}><thead><tr><th>Crew</th><th>Difference</th><th>{n} programme</th><th>Feuille de mouvement</th><th>Reason</th></tr></thead><tbody>{X.rows.map(r => <tr key={r.id} className={r.why ? c.done : ''}><td><b>{r.p.name}</b><small>{RANK[r.p.rank]} · {r.id}</small></td><td><span className={`${c.tag} ${r.why ? c.tok : r.st === 'time' || r.st === 'code' ? c.tw : c.tb}`}>{XT[r.st]}</span></td><td data-l="Programme">{r.prog ? r.prog.text : 'not listed'}</td><td data-l="Feuille">{r.leg && onLeg ? <button onClick={() => onLeg(r.leg, r.id)}>{r.now.text}</button> : r.now.text}{r.d && <small>{r.d}</small>}</td><td data-l="Reason">{r.why || <em>must be checked</em>}{(!r.why || r.checked) && <button className={c.lk} onClick={() => setChecked([r.sig], !r.checked)}>{r.checked ? 'Undo' : 'Mark as checked'}</button>}</td></tr>)}</tbody></table></div>}
    {X.tqa.length > 0 && <div className={c.scroll}><table className={c.t}><thead><tr><th>TQA absence</th><th>Flight</th><th>In the programme</th><th>In the feuille</th></tr></thead><tbody>{X.tqa.map((x, i) => <tr key={i}><td><b>{x.a.person ? x.a.person.name : x.a.name}</b><small>{x.a.code}{x.a.why ? `, ${x.a.why.toLowerCase()}` : ''}</small></td><td data-l="Flight">{x.a.flt}</td><td data-l="Programme">{x.prog}</td><td data-l="Feuille">{x.s.lvl === 'ok' ? 'Replaced: ' : ''}{x.s.t}</td></tr>)}</tbody></table></div>}
    {!X.rows.length && !X.flights.length && <p className={c.quiet}>The feuille follows the {n} programme exactly.</p>}
  </div>);
}
