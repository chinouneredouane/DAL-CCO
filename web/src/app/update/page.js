'use client';
import { useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card, Sec, last } from '@/components/ui';
import { SECTORS, sectorOfType, isPilot, secName } from '@/lib/config.js';
import { importSheet, importTqa, importPeople, tqaStatus, absences } from '@/lib/engine.js';
import { parseCrewList } from '@/lib/docs.js';
import { readFile, readText } from '@/lib/read.js';
import Link from 'next/link';

export default function Update() {
  const { db, D, S, F, update, setDate, toast, ask } = useApp();
  const [text, setText] = useState(''), [res, setRes] = useState([]), [busy, setBusy] = useState(false), [over, setOver] = useState(false);
  const takeDaily = (r, name) => {
    if (r.kind === 'sheet') { const x = update(d => importSheet(d, S, r)); setDate(r.date); const un = r.unread.length; return { ok: !un, name, t: `Duty sheet of ${F.long(r.date)}: ${r.stats.people} crew, ${new Set(r.blocks.flatMap(b => b.kind === 'FLT' ? b.legs.map(l => l.flt + l.dep + l.stdT) : [])).size} flights${x.replaced ? ', the earlier version was replaced' : ''}`, d: [x.sect ? `${x.sect} pilots placed in their sector from the aircraft they fly` : '', un ? `${un} line(s) not understood: ${r.unread.slice(0, 3).map(u => u.text).join(' / ')}` : 'Every line was read', r.issued ? `printed ${r.issued}` : ''].filter(Boolean) }; }
    if (r.kind === 'tqa') { update(d => importTqa(d, r)); return { ok: !r.unread.length && r.items.length > 0, name, t: `Absences ${r.group} of ${F.long(r.date)}: ${r.items.length} line${r.items.length === 1 ? '' : 's'}`, d: [...r.items.map(i => `${i.name} (${i.code})${i.repl ? ` replaced by ${i.repl} on ${i.flt}` : ''}`), ...r.notes, ...r.unread.map(u => `not understood: ${u}`)] }; }
    if (r.kind === 'month') return { ok: false, name, t: 'This is a monthly schedule', d: ['Load it in its sector below, so pilots are never mixed'] };
    return { ok: false, name, t: 'Document not recognised', d: ['Expected: AIMS duty sheet, TQA PNT or TQA PNC. For new flights, use Planning.'] };
  };
  const files = async list => { setBusy(true); const out = []; const R = []; for (const f of list) { try { R.push([await readFile(f), f.name]); } catch (e) { out.push({ ok: false, name: f.name, t: 'Not read', d: [e.message] }); } } for (const [r, n] of R.sort((a, b) => (a[0].kind === 'sheet' ? 0 : 1) - (b[0].kind === 'sheet' ? 0 : 1))) out.push(takeDaily(r, n)); setRes(out); setBusy(false); };
  const paste = () => { try { setRes([takeDaily(readText(text), 'Pasted text')]); setText(''); } catch (e) { setRes([{ ok: false, name: 'Pasted text', t: 'Not read', d: [e.message] }]); } };
  return (<>
    <Card title="Daily documents">
      <label className={`drop ${over ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); files([...e.dataTransfer.files]); }}>
        <b>{busy ? 'Reading…' : 'Drop the documents of the day'}</b><span>Duty sheet (PDF), TQA PNT and TQA PNC (Word), all together. They are read on this device and sent nowhere.</span><input type="file" multiple accept=".pdf,.docx,.txt" onChange={e => { files([...e.target.files]); e.target.value = ''; }} /></label>
      <details className="or"><summary>Or paste the text</summary><textarea className="inp mono" rows={7} value={text} onChange={e => setText(e.target.value)} placeholder="Copy the whole duty sheet, or the absence table with its title, and paste it here" /><button className="btn pri" disabled={!text.trim()} onClick={paste}>Read this text</button></details>
      {res.map((r, i) => <div key={i} className={`result ${r.ok ? 'ok' : 'warn'}`}><b>{r.t}</b><small>{r.name}</small><ul>{r.d.map((x, j) => <li key={j}>{x}</li>)}</ul></div>)}
      {res.some(r => r.ok) && <Link className="btn pri" href="/">Open the dashboard</Link>}
    </Card>
    <h2 className="sect">Pilots, one sector at a time</h2>
    <div className="secgrid">{SECTORS.map(s => <SectorCard key={s.id} s={s} />)}<SectorCard s={{ id: 'CABIN', name: 'Cabin crew', long: 'All cabin crew' }} cabin /></div>
    <Card title="Documents on this device">
      {[...Object.values(db.sheets).map(x => ({ k: x.date, d: x.date, t: 'Duty sheet', s: `${x.stats.people} crew`, del: d => delete d.sheets[x.date] })), ...Object.entries(db.tqa).filter(([, x]) => x.group !== 'CCO').map(([k, x]) => ({ k, d: x.date, t: `Absences ${x.group}`, s: `${x.items.length} line(s)`, del: d => delete d.tqa[k] }))].sort((a, b) => b.d.localeCompare(a.d) || a.t.localeCompare(b.t)).map(x => <div key={x.k + x.t} className="docrow"><div><b>{x.t}</b> {F.long(x.d)}<small>{x.s}</small></div><button className="btn sm" onClick={async () => { if (await ask(`Remove "${x.t}" of ${F.long(x.d)} from this device?`, 'Remove')) update(x.del, 'Document removed'); }}>Remove</button></div>)}
      {!Object.keys(db.sheets).length && !Object.keys(db.tqa).length && <p className="quiet">Nothing loaded yet.</p>}
    </Card>
  </>);
}

function SectorCard({ s, cabin }) {
  const { db, D, update, toast } = useApp(), [msg, setMsg] = useState(null), [txt, setTxt] = useState('');
  const P = Object.values(D.people).filter(p => cabin ? !isPilot(p.rank) : isPilot(p.rank) && p.sector === s.id), M = db.months[s.id];
  const bring = roster => {
    const ok = roster.crews.filter(c => cabin ? !isPilot(c.rank) : isPilot(c.rank)), wrong = cabin ? [] : ok.filter(c => sectorOfType(c.type) && sectorOfType(c.type) !== s.id);
    if (!ok.length) { setMsg({ e: 1, t: `No ${cabin ? 'cabin crew' : 'pilot'} could be read in this PDF.` }); return; }
    if (wrong.length) { setMsg({ e: 1, t: `Refused: ${wrong.length} pilots in this PDF are ${secName(sectorOfType(wrong[0].type))}, not ${s.name} (${wrong.slice(0, 3).map(c => last(c.name)).join(', ')}). Load it in the right sector.` }); return; }
    const r = update(d => { const x = importPeople(d, ok.map(c => ({ id: c.id, name: c.name, rank: ['CC', 'ST', 'SP'].includes(c.rank) ? 'CA' : c.rank })), cabin ? null : s.id, cabin); const skip = new Set(x.skipped.map(y => y.id)); d.months[s.id] = { ...roster, crews: ok.filter(c => !skip.has(c.id)) }; return x; }, `${s.name} schedule loaded`);
    setMsg({ t: `${r.n} ${cabin ? 'cabin crew' : 'pilots'}, ${roster.period.from} to ${roster.period.to}.${r.skipped.length ? ` ${r.skipped.length} left out: ${r.skipped.map(x => `${last(x.name)}${x.why ? ` (${x.why})` : ''}`).join(', ')}.` : ''}` });
  };
  const file = async f => { if (!f) return; setMsg({ t: 'Reading…' }); try { const r = await readFile(f);
    if (r.kind === 'month') bring(r.roster);
    else if (r.kind === 'json' && r.data && r.data.months) { const k = r.data.active && r.data.months[r.data.active] ? r.data.active : Object.keys(r.data.months).sort().pop(); bring(r.data.months[k]); }
    else setMsg({ e: 1, t: r.kind === 'sheet' || r.kind === 'tqa' ? 'This is a daily document: drop it at the top of the page.' : 'Not a monthly AIMS crew schedule.' }); } catch (e) { setMsg({ e: 1, t: e.message }); } };
  const list = () => { const { out, unread } = parseCrewList(txt); if (!out.length) { setMsg({ e: 1, t: 'No line read. Write: number, name, CP or FO, phone.' }); return; } const r = update(d => importPeople(d, out, cabin ? null : s.id, cabin), `${s.name} list saved`); setMsg({ e: r.skipped.length + unread.length ? 1 : 0, t: `${r.n} saved.${r.skipped.length ? ` Not used: ${r.skipped.map(x => `${last(x.name)}${x.why ? ` (${x.why})` : ' (position missing or wrong)'}`).join(', ')}.` : ''}${unread.length ? ` ${unread.length} line(s) not understood.` : ''}` }); setTxt(''); };
  return (<section className={`card seccard ${s.id}`}><header><h2>{s.name}</h2><b>{P.length}</b></header><p className="sub">{cabin ? `${P.filter(p => p.rank === 'PU').length} pursers, ${P.filter(p => p.rank === 'STG').length} trainees` : `${P.filter(p => p.rank === 'CP').length} Captains, ${P.filter(p => p.rank === 'FO').length} First Officers`}{M ? `. Schedule ${M.period.from} to ${M.period.to}` : '. No monthly schedule loaded'}</p>
    <label className="btn">Load monthly PDF<input type="file" hidden accept=".pdf,.json" onChange={e => { file(e.target.files[0]); e.target.value = ''; }} /></label>
    <details className="or"><summary>Paste a list</summary><textarea className="inp mono" rows={4} value={txt} onChange={e => setTxt(e.target.value)} placeholder={cabin ? '41000 NAME FIRST NAME CA 0661000000' : '40000 NAME, FIRST NAME CP 0661000000'} /><button className="btn sm pri" disabled={!txt.trim()} onClick={list}>Save list</button></details>
    {msg && <p className={`note ${msg.e ? 'warn' : 'ok'}`}>{msg.t}</p>}</section>);
}
