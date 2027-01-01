'use client';
/* New flights: paste the programme (or drop its PDF), get a crew from the right sector for each rotation. */
import { useMemo, useState } from 'react';
import NewProgramme from '@/components/NewProgramme';
import { useApp } from '@/components/AppContext';
import { Card, Sec, Tel, last } from '@/components/ui';
import { DhOptions } from '@/components/LegPanel';
import { parseProgramme, chain, rotation } from '@/lib/planning.js';
import { candidates, groupName, dur, zt, MIN, HOUR, deadheads } from '@/lib/engine.js';
import { SECTORS, secName, RANK, RANK_FR } from '@/lib/config.js';
import { readFile } from '@/lib/read.js';
const EX = 'JEUDI 31 DECEMBRE 2026 :\nQ400  SF2340  ALG1550  1700ELU\n      SF2341  ELU1735  1845ALG\nB738  1846  CZL ORN 09:15 10:30\n      1847  ORN CZL 11:25 12:40';
export default function Planning() {
  const { D, S, F, db, date, update, toast } = useApp();
  const [text, setText] = useState(''), [run, setRun] = useState(''), [sec, setSec] = useState(''), [pick, setPick] = useState({}), [fix, setFix] = useState({}), [over, setOver] = useState(false);
  const P = useMemo(() => run.trim() ? parseProgramme(run, S, { sector: sec || null, date }) : null, [run, S, sec, date]);
  const plan = useMemo(() => {
    if (!P) return []; const legs = P.legs.map(l => ({ ...l })), taken = [];
    return chain(legs, S).map(r0 => {
      const r = { ...r0, sector: fix[r0.key] || r0.sector }, ex = new Set(taken.filter(t => t.a < r.rel + 10 * HOUR && t.b > r.rep - 10 * HOUR).map(t => t.id)), seats = [];
      const need = S.cabinMin[r.sector] || 0, want = r.sector ? ['CP', 'FO', ...(need > 1 ? ['PU'] : []), ...Array(Math.max(0, need - (need > 1 ? 1 : 0))).fill('CA')] : [];
      want.forEach((rank, i) => { const C = candidates(D, S, db, r, rank, { exclude: ex }), k = `${r.key}|${i}`, sel = pick[k] === '' ? null : C.list.find(x => x.p.id === pick[k]) || C.list.find(x => x.ok && x.g !== 'LATER') || null; if (sel) { ex.add(sel.p.id); taken.push({ id: sel.p.id, a: r.rep, b: r.rel }); } seats.push({ k, rank, C, sel }); });
      const back = r.to !== S.base ? deadheads(D, S, db, r.to, S.base, { after: r.rel, by: r.rel + 24 * HOUR, soonest: true }) : null;
      return { r, seats, back };
    });
  }, [P, D, S, db, pick, fix]);
  const brief = useMemo(() => plan.length ? ['OBJET : PROPOSITION D\'EQUIPAGES - CCO DOMESTIC AIRLINES', '', ...plan.flatMap(({ r, seats }, i) => [`${i + 1}) ${r.date.split('-').reverse().join('/')} - ${secName(r.sector).toUpperCase()} - ${r.flt} - ${r.route.join('-')}`, ...r.legs.map(l => `   ${l.flt}  ${l.dep} ${zt(l.std)}  ${zt(l.sta)} ${l.arr}`), `   Présentation ${zt(r.rep)} TU, fin de service ${zt(r.rel)} TU, TSV ${dur(r.fdp)} (max ${dur(r.fdpMax)})`,
    ...seats.map(s => `   ${RANK_FR[s.rank]} : ${s.sel ? `${s.sel.p.name} (${s.sel.p.id})${s.sel.g === 'NONE' ? ' - activité du jour à vérifier dans AIMS' : ''}${s.sel.dh ? ` - MEP ${s.sel.dh.from}-${s.sel.dh.to} : ${s.sel.dh.pick ? s.sel.dh.pick.legs.map(l => `${l.flt} ${zt(l.etd)}`).join(' + ') : 'à organiser'}` : ''}` : 'A DESIGNER'}`), ...r.issues.map(x => `   NB : ${fr(x.t)}`), '']), 'Horaires en TU. Merci de confirmer dans AIMS.'].join('\n') : '', [plan]);
  const drop = async f => { if (!f) return; try { const r = await readFile(f); if (r.kind === 'text') { setText(r.text); setRun(r.text); } else toast(r.kind === 'sheet' ? 'This is a duty sheet: load it in Update' : 'This is not a flight programme: load it in Update'); } catch (e) { toast(e.message); } };
  const save = p => update(d => { const id = p.r.key; d.planned[id] = { id, date: p.r.date, sector: p.r.sector, rep: p.r.rep, rel: p.r.rel, legs: p.r.legs, crew: p.seats.filter(s => s.sel).map(s => s.sel.p.id) }; }, `${p.r.flt} added to the programme`);
  return (<>
    <NewProgramme />
    <Card title="New flights to crew">
      <div className={`paste ${over ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); drop(e.dataTransfer.files[0]); }}><textarea className="inp mono" rows={8} value={text} onChange={e => setText(e.target.value)} placeholder={`Paste the programme here, for example:\n\n${EX}`} spellCheck={false} aria-label="Programme text" /></div>
      <div className="row"><button className="btn pri" onClick={() => { setRun(text); setPick({}); setFix({}); if (!text.trim()) toast('Paste a programme first'); }}>Find crews</button><label className="btn">Open a PDF<input type="file" accept=".pdf,.txt,.docx" hidden onChange={e => { drop(e.target.files[0]); e.target.value = ''; }} /></label><label className="inl">If no aircraft is written:<select className="inp" value={sec} onChange={e => setSec(e.target.value)}><option value="">ask me</option>{SECTORS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{text && <button className="btn" onClick={() => { setText(''); setRun(''); }}>Clear</button>}</div>
      <p className="sub">Put the aircraft before its flights (B738, Q400, Q200, ATR). Times are read as UTC, or as local time if the message says HL or heure locale. Without a date, the flights are put on {F.long(date)}.</p>
    </Card>
    {P && <p className="lead">{P.legs.length} flight{P.legs.length === 1 ? '' : 's'} read, {plan.length} rotation{plan.length === 1 ? '' : 's'}{P.local ? ', local times converted to UTC' : ''}.{P.unread.length > 0 && <span className="red"> Not understood: {P.unread.map(u => `line ${u.line} "${u.text}"`).join('; ')}</span>}</p>}
    {plan.map((p, i) => <Card key={p.r.key} title={`${p.r.flt}: ${p.r.route.join(' › ')}`} right={<Sec s={p.r.sector} />}>
      <p className="sub">{F.long(p.r.date)} · report {F.t(p.r.rep)}{F.unit}, release {F.t(p.r.rel)}{F.unit} · flight duty {dur(p.r.fdp)} of {dur(p.r.fdpMax)} · {p.r.legs.map(l => `${l.flt} ${l.dep} ${F.t(l.std)}-${F.t(l.sta)} ${l.arr}`).join(', ')}</p>
      {p.r.issues.map((x, j) => <p key={j} className={`note ${x.lvl}`}>{x.t}</p>)}
      {!p.r.sector && <div className="row"><b>Which aircraft?</b>{SECTORS.map(s => <button key={s.id} className={`sec ${s.id} big`} onClick={() => setFix({ ...fix, [p.r.key]: s.id })}>{s.name}</button>)}</div>}
      <div className="seatgrid">{p.seats.map(s => <div key={s.k} className="seat"><label className="f">{RANK[s.rank]}<select className="inp" value={s.sel ? s.sel.p.id : ''} onChange={e => setPick({ ...pick, [s.k]: e.target.value })}><option value="">Not assigned</option>{s.C.list.map(x => <option key={x.p.id} value={x.p.id}>{x.ok ? '' : '(rules) '}{x.p.name}, {groupName(x.g).toLowerCase()}{x.hours != null ? `, ${dur(x.hours)}` : ''}</option>)}</select></label>
        {s.sel ? <><Tel p={s.sel.p} all /><ul className="why">{s.sel.notes.map((n, j) => <li key={j} className={n.lvl}>{n.t}</li>)}</ul>{s.sel.dh && <details><summary>Deadhead options</summary><DhOptions dh={s.sel.dh} std={p.r.std} /></details>}</> : <p className="note warn">Nobody free fits the rules in the documents loaded.</p>}
        {s.C.confirm.length > 0 && <small className="dim">{s.C.confirm.length} not proposed: sector not confirmed</small>}</div>)}</div>
      {p.back && <details><summary>Return from {p.r.to} to {S.base}</summary><DhOptions dh={p.back} /></details>}
      {p.r.sector && <button className="btn pri" onClick={() => save(p)}>{db.planned[p.r.key] ? 'Update in the programme' : 'Add to the programme'}</button>}
    </Card>)}
    {brief && <Card title="Proposal to send" right={<div className="row"><button className="btn" onClick={async () => (await import('@/lib/pdf.js')).briefPdf(brief, plan[0].r.date)}>Download PDF</button><button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(brief); toast('Copied'); } catch (e) { toast('Copy is blocked here: use the PDF'); } }}>Copy text</button></div>}><pre className="brief">{brief}</pre></Card>}
    {Object.values(db.planned).length > 0 && <Card title="Flights created here">{Object.values(db.planned).sort((a, b) => a.rep - b.rep).map(p => <div key={p.id} className="docrow"><div><b>{[...new Set(p.legs.map(l => l.flt))].join(' / ')}</b> {F.day(p.date)} {p.legs[0].dep} › {p.legs.map(l => l.arr).join(' › ')} <Sec s={p.sector} /><small>{p.crew.map(id => D.people[id] && last(D.people[id].name)).filter(Boolean).join(', ') || 'no crew'}</small></div><button className="btn sm" onClick={() => update(d => { delete d.planned[p.id]; }, 'Flight removed')}>Remove</button></div>)}</Card>}
  </>);
}
const fr = t => t.replace(/^Starts at (\w+), not (\w+): the crew must be positioned$/, "départ de $1 et non de $2 : mise en place de l'équipage à prévoir").replace(/^Ends at (\w+): night stop or return to (\w+)$/, "fin à $1 : découcher ou retour vers $2 à prévoir").replace(/^Flight duty (\S+) is over the maximum (\S+) for (\d+) sectors: split it between two crews$/, 'TSV $1 supérieur au maximum $2 pour $3 étapes : prévoir deux équipages').replace(/^(\w+): only (.+) on the ground between (.+) and (.+)$/, "escale de $1 trop courte ($2) entre $3 et $4").replace(/^(.+): block time (.+) looks wrong$/, '$1 : temps de vol $2 à vérifier');
