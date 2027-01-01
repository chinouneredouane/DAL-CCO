'use client';
/* New programme, sector by sector: what is unbalanced now, a proposal from the chosen day, and its PDF. Nothing is written in the programmes loaded. */
import { useMemo, useState } from 'react';
import { useApp } from './AppContext';
import { Card, Sec, Tabs } from './ui';
import { optimize, reach } from '@/lib/optimize.js';
import { SECTORS } from '@/lib/config.js';
const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), h = m => `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}`;
const ROWS = [['h', 'Block hours', h], ['dd', 'Duty days'], ['n', 'Nights away'], ['we', 'Fridays and Saturdays worked'], ['es', 'Starts before 06:00 local'], ['sb', 'Standby days']];
const wait = () => new Promise(r => setTimeout(r, 30));
export default function NewProgramme() {
  const { db, F, today, toast } = useApp(), [keep, setKeep] = useState(10), [from, setFrom] = useState(''), [stick, setStick] = useState('.12'), [out, setOut] = useState(null), [busy, setBusy] = useState(''), [tab, setTab] = useState(''), [all, setAll] = useState(false);
  const R = useMemo(() => Object.fromEntries(SECTORS.map(s => [s.id, reach((db.prog[s.id] || {}).months)])), [db.prog]), have = SECTORS.filter(s => R[s.id]);
  const start = from || add(today, Math.max(0, +keep || 0)), last = have.map(s => R[s.id].to).sort().pop(), covered = have.filter(s => R[s.id].to >= start && R[s.id].from <= start);
  const clear = f => v => { f(v); setOut(null); };
  const run = async () => { const o = {}; for (const s of SECTORS) { if (!R[s.id]) continue; setBusy(s.name); await wait(); try { o[s.id] = optimize(db.prog[s.id].months, db.prog[s.id].settings, start, { stick: +stick }); } catch (e) { o[s.id] = { ok: false, why: 'error', msg: e.message }; } } setBusy(''); setOut(o); const f = SECTORS.find(s => o[s.id] && o[s.id].ok); setTab(t => o[t] && o[t].ok ? t : f ? f.id : ''); return o; };
  const pdf = async only => { const o = out || await run(), use = only ? { [only]: o[only] } : o; if (!Object.values(use).some(x => x && x.ok)) { toast('No programme covers this period yet'); return; } setBusy('PDF'); try { await (await import('@/lib/pdf.js')).programmePdf(use); } catch (e) { toast(`The PDF failed: ${e.message}`); } setBusy(''); };
  const lastStart = last && add(last.slice(0, 8) + '01', 10), r = out && out[tab];
  return (<Card title="New programme" id="new" right={<button className="btn pri" id="newpdf" disabled={!covered.length || !!busy} onClick={() => pdf()}>{busy === 'PDF' ? 'Writing the PDF' : 'New programme PDF, all pilots'}</button>}>
    <p className="sub">Each sector is analysed alone and its duties are shared again between its own pilots. All flights keep their date, times and rank. Training, medical, leave, ROFF and instruction flights do not move.</p>
    {!have.length ? <p className="note warn">No sector programme is loaded. Load each AIMS programme in its sector first: {SECTORS.map((s, i) => <span key={s.id}>{i ? ', ' : ''}<a className="link" href={`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/s/${s.id.toLowerCase()}/import/`}>{s.name}</a></span>)}.</p> : <>
      <div className="row"><label className="f">Days kept as published<input className="inp" type="number" min="0" max="60" value={keep} disabled={!!from} onChange={e => clear(setKeep)(e.target.value)} /></label><label className="f">New programme starts on<input className="inp" type="date" value={start} onChange={e => clear(setFrom)(e.target.value)} /></label>
        <label className="f">Changes<select className="inp" value={stick} onChange={e => clear(setStick)(e.target.value)}><option value=".12">Best balance</option><option value="1">Fewer changes</option></select></label><button className="btn" id="analyse" disabled={!covered.length || !!busy} onClick={run}>{busy && busy !== 'PDF' ? `Analysing ${busy}` : 'Analyse all sectors'}</button>{from && <button className="btn" onClick={() => clear(setFrom)('')}>Back to {keep} days from today</button>}</div>
      {!covered.length ? <p className="note warn">The programmes loaded stop on {F.long(last)}, before {F.long(start)}. Load the next month in each sector.{' '}{lastStart && lastStart <= last && <button className="link" onClick={() => clear(setFrom)(lastStart)}>Work on the last month loaded, from {F.long(lastStart)}</button>}</p>
        : SECTORS.filter(s => !covered.includes(s)).length > 0 && <p className="note warn">Not included: {SECTORS.filter(s => !covered.includes(s)).map(s => `${s.name} (${R[s.id] ? `programme until ${F.day(R[s.id].to)}` : 'no programme loaded'})`).join(', ')}.</p>}</>}
    {out && <>
      <Tabs value={tab} set={k => { setTab(k); setAll(false); }} items={SECTORS.filter(s => out[s.id] && out[s.id].ok).map(s => [s.id, s.name, out[s.id].changed])} />
      {Object.entries(out).filter(([, x]) => x.why === 'error').map(([k, x]) => <p key={k} className="note no">{k}: {x.msg}</p>)}
      {r && r.ok && <Result r={r} s={tab} F={F} all={all} setAll={setAll} pdf={() => pdf(tab)} busy={busy} />}</>}
  </Card>);
}
function Result({ r, s, F, all, setAll, pdf, busy }) {
  const act = r.crews.filter(c => !c.why), top = rank => { const L = act.filter(c => c.rank === rank).sort((a, b) => b.before.h / b.avail - a.before.h / a.avail); return L.length > 1 ? [L[0], L[L.length - 1]] : null; };
  const left = r.crews.filter(c => c.after.viol.length), out = r.crews.filter(c => c.why), A = { CP: 'Captains', FO: 'First Officers' }, lst = r.crews.filter(c => c.diff.length);
  return (<div className="np">
    <p className="lead"><Sec s={s} /> {F.long(r.start)} to {F.long(r.to)}: {r.changed ? `${r.changed} days change for ${r.people} of ${r.crews.length} pilots.` : 'no useful change found. The duties are already shared as well as these rules allow.'} Broken rules: {r.viol[0]} before, {r.viol[1]} after.</p>
    <div className="npx"><table className="t"><thead><tr><th>Lowest to highest per pilot, from {F.day(r.month)}</th>{['CP', 'FO'].map(k => <th key={k} colSpan={2}>{A[k]}</th>)}</tr><tr><th />{['CP', 'FO'].flatMap(k => [<th key={k + 1}>Now</th>, <th key={k + 2}>New</th>])}</tr></thead>
      <tbody>{ROWS.map(([k, l, f = x => x]) => <tr key={k}><td>{l}</td>{['CP', 'FO'].flatMap(q => ['before', 'after'].map(w => { const x = r.spread(w, q, k); return <td key={q + w} className={w === 'after' ? 'np-n' : ''}>{x ? `${f(x.min)} to ${f(x.max)}` : 'none'}</td>; }))}</tr>)}</tbody></table></div>
    <h3>What the present programme shows</h3>
    <ul className="why">
      {['CP', 'FO'].map(k => { const t = top(k); return t && <li key={k} className={t[0].before.h - t[1].before.h > 900 ? 'warn' : 'ok'}>{A[k]}: {t[0].name} has the most flying for his available days ({h(t[0].before.h)}), {t[1].name} the least ({h(t[1].before.h)}).</li>; })}
      <li className="ok">{r.facts.duties} pilot flight duties, {h(r.facts.perDuty)} of block on average. {r.facts.nights} nights away since {F.day(r.month)}, {r.facts.dh} positioning flights, {r.facts.sby} standby days.</li>
      {r.facts.noFo.length > 0 && <li className="warn">{r.facts.noFo.length} duties with no First Officer seen: {r.facts.noFo.slice(0, 5).map(x => `${x.flt} on ${F.day(x.date)}`).join(', ')}{r.facts.noFo.length > 5 ? '…' : ''}</li>}
      {r.facts.noCp.length > 0 && <li className="warn">{r.facts.noCp.length} duties with no Captain seen: {r.facts.noCp.slice(0, 5).map(x => `${x.flt} on ${F.day(x.date)}`).join(', ')}{r.facts.noCp.length > 5 ? '…' : ''}</li>}
      {out.length > 0 && <li className="warn">Left as they are: {out.map(c => `${c.name} (${c.why})`).join(', ')}</li>}
      {left.map(c => <li key={c.id} className="no">{c.name}, still to solve by hand: {c.after.viol.map(v => `${v.rule}, ${v.msg}`).join('; ')}</li>)}
    </ul>
    {lst.length > 0 && <><div className="row"><h3>New programme, pilot by pilot</h3><button className="btn sm" disabled={!!busy} onClick={pdf}>PDF of this sector</button></div>
      {(all ? lst : lst.slice(0, 6)).map(c => <details key={c.id}><summary><b>{c.name}</b> {c.rank}, {h(c.before.h)} to {h(c.after.h)}, {c.diff.length} day{c.diff.length > 1 ? 's' : ''}</summary><div className="npx"><table className="t"><thead><tr><th>Day</th><th>Now</th><th>New</th></tr></thead><tbody>{c.diff.map(x => <tr key={x.d}><td>{F.day(x.date)}</td><td>{x.from || 'empty'}</td><td className="np-n">{x.to || 'empty'}</td></tr>)}</tbody></table></div></details>)}
      {!all && lst.length > 6 && <button className="btn" onClick={() => setAll(true)}>Show all {lst.length} pilots</button>}</>}
    <p className="sub">This is a proposal. The app does not know airport qualifications, licence or recency limits, or requests made outside AIMS: check them, then enter the changes in AIMS and load the new programme here.</p>
  </div>);
}
