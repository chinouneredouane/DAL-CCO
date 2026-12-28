'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/AppContext';
import { Card, useOpenLeg, Sec, last } from '@/components/ui';
import { absences, tqaStatus, zt } from '@/lib/engine.js';
import { RANK, isPilot, secName } from '@/lib/config.js';
export default function Treatment() {
  const { D, S, F, db, date, update, toast } = useApp(), open = useOpenLeg();
  const [n, setN] = useState({ who: '', code: 'CM', days: 1 });
  const A = useMemo(() => absences(db, D, date), [db, D, date]), C = db.changes.filter(c => c.date === date);
  const notes = Object.values(db.tqa).filter(t => t.date === date).flatMap(t => t.notes.map(x => `${t.group}: ${x}`));
  const legOf = p => { const d = p && (D.byId[p.id] || []).find(x => x.date === date && !x.removed && x.legs.some(l => !l.dh)); return d && d.legs.find(l => !l.dh).key; };
  const add = () => { const id = (n.who.match(/\((\d+)\)\s*$/) || [])[1], p = D.people[id]; if (!p) { toast('Choose a name in the list'); return; } const k = legOf(p), l = k && D.legs.get(k);
    update(d => { const key = `${date}|CCO`; const t = d.tqa[key] = d.tqa[key] || { kind: 'tqa', date, group: 'CCO', items: [], notes: [], unread: [] }; t.items.push({ sec: isPilot(p.rank) ? p.sector || '' : 'PNC', cabin: !isPilot(p.rank), sector: isPilot(p.rank) ? p.sector : null, name: p.name, rank: p.rank, code: n.code, src: 'CCO', why: `${n.code} ${n.days} JOUR${n.days > 1 ? 'S' : ''}`, repl: '', pos: '', flt: l ? l.flt : '', fltNo: l ? l.flt : '', dest: l ? l.route.join('-') : '', days: +n.days || 1 }); }, `${last(p.name)} marked absent`);
    setN({ ...n, who: '' }); if (k) open(k, p.id); };
  return (<>
    <Card title={`Absences on ${F.long(date)}`} right={<button className="btn" onClick={async () => (await import('@/lib/pdf.js')).treatmentPdf(D, S, db, date)}>Download PDF</button>}>
      {notes.map((x, i) => <p key={i} className="note warn">{x}</p>)}
      {A.length ? <ul className="cands">{A.map((a, i) => { const first = a.date === date, s = first ? tqaStatus(a, D) : null, k = legOf(a.person), cov = a.person && C.find(c => c.outId === a.person.id); return <li key={i}><div className="c-top"><div><b>{a.person ? a.person.name : a.name}</b><small>{a.sector ? secName(a.sector) + ' · ' : ''}{RANK[a.rank] || a.sec} · {a.code}{a.why && a.why !== a.code ? `, ${a.why.toLowerCase()}` : ''}{a.person ? '' : ' · not in the crew known to the app'}</small></div>{k && <button className="btn sm pri" onClick={() => open(k, a.person.id)}>Find a replacement</button>}{a.group === 'CCO' && first && <button className="btn sm" onClick={() => update(d => { d.tqa[`${date}|CCO`].items.splice(a.idx, 1); }, 'Absence removed')}>Remove</button>}</div>
        <ul className="why">{!first ? <li className="warn">absent since {F.day(a.date)}, for {a.days} days</li> : cov ? <li className={cov.inId ? 'ok' : 'warn'}>{cov.inId ? `replaced here by ${D.people[cov.inId].name} on ${cov.flt}` : `removed from ${cov.flt}, no replacement yet`}</li> : a.flt ? <li className={s.lvl === 'error' ? 'no' : s.lvl}>{a.repl ? `${a.flt} ${a.dest}: ${s.t}` : s.t}</li> : <li className="ok">no flight that day</li>}{a.days > 1 && first && <li className="info">not proposed for {a.days} days</li>}</ul></li>; })}</ul>
        : <p className="quiet">No absence recorded. <Link href="/update/">Load the TQA sheets</Link> or add one below.</p>}
    </Card>
    <Card title="Add an absence"><div className="row"><label className="f grow">Crew member<input className="inp" list="crewnames" value={n.who} onChange={e => setN({ ...n, who: e.target.value })} placeholder="Name" /></label><datalist id="crewnames">{Object.values(D.people).sort((a, b) => a.name.localeCompare(b.name)).map(p => <option key={p.id} value={`${p.name} (${p.id})`} />)}</datalist><label className="f">Code<select className="inp" value={n.code} onChange={e => setN({ ...n, code: e.target.value })}>{['CM', 'ABS', 'CONG', 'INPV'].map(c => <option key={c}>{c}</option>)}</select></label><label className="f">Days<input className="inp" type="number" min="1" max="90" value={n.days} onChange={e => setN({ ...n, days: e.target.value })} style={{ width: 80 }} /></label><button className="btn pri" onClick={add}>Add and find a replacement</button></div></Card>
    <Card title={`Changes made here: ${C.length}`}>{C.length ? C.map(c => <div key={c.id} className="docrow"><div><b>{c.flt}</b> {c.route} <small>{c.outId ? `${D.people[c.outId].name} out (${c.reason.toLowerCase()}), ` : ''}{c.inId ? `${D.people[c.inId].name} in as ${RANK[c.rank]}` : 'no replacement yet'}{c.dh ? `. Positioning: ${c.dh.text}` : ''}</small></div><button className="btn sm" onClick={() => update(d => { d.changes = d.changes.filter(x => x.id !== c.id); }, 'Change removed')}>Remove</button></div>) : <p className="quiet">Open a flight and choose Replace: the change is written here and in the PDF.</p>}</Card>
  </>);
}
