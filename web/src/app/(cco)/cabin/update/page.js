'use client';
/* Cabin crew update: the same steps as a sector (choose, preview, compare, load), for cabin crew only. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/components/AppContext';
import { Card, last } from '@/components/ui';
import CabinTabs from '@/components/CabinTabs';
import { readFile } from '@/lib/read.js';
import { saveCabin, dropCabin } from '@/lib/prog.js';
import { parseCrewList } from '@/lib/docs.js';
import { importPeople } from '@/lib/engine.js';
import { reapply, blankMonth } from '@/lib/cabinduty.js';
import { isPilot } from '@/lib/config.js';
import FTL from '@/sector/lib/rules.js';
export default function CabinUpdate() {
  const { db, D, S, F, update, toast, ask } = useApp(), router = useRouter(), [st, setSt] = useState(null), [over, setOver] = useState(false), [txt, setTxt] = useState('');
  const months = (db.prog.CABIN && db.prog.CABIN.months) || {}, M = Object.values(months).sort((a, b) => b.period.from.localeCompare(a.period.from)), cab = Object.values(D.people).filter(p => !isPilot(p.rank));
  const mName = f => new Date(f + 'T12:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const file = async f => { if (!f) return; setSt({ busy: 1 }); try {
    const r = await readFile(f); if (r.kind !== 'month') throw new Error(r.kind === 'sheet' || r.kind === 'tqa' ? 'This is a daily document: load it on the Update page of the overview.' : 'This is not an AIMS monthly crew schedule.');
    const pilots = r.roster.crews.filter(c => isPilot(c.rank)), known = r.roster.crews.filter(c => !isPilot(c.rank) && D.people[c.id] && isPilot(D.people[c.id].rank)), crews = r.roster.crews.filter(c => !isPilot(c.rank));
    if (!crews.length) throw new Error('Refused: this programme holds pilots only. Load it in the update of its sector.');
    const R = { ...r.roster, crews }, old = months[R.period.from.slice(0, 7)], diff = old ? FTL.diff(old, R).filter(x => !(old.manual && x.before === '—')) : [];
    setSt({ R, name: f.name, pilots, known, old, diff, edits: old ? Object.keys(old.edits || {}).length : 0, unread: crews.filter(c => c.codes.every(x => !x)).length });
  } catch (e) { setSt({ err: e.message }); } };
  const load = async keep => { let R = st.R; if (keep) R = reapply({ ...R, edits: {} }, st.old.edits, D.people, S); await saveCabin(R); toast(`Cabin crew programme of ${mName(R.period.from)} loaded`); router.push('/cabin/duties/'); };
  const byHand = async () => { const ym = new Date().toISOString().slice(0, 7); if (!cab.length) { toast('Add the cabin crew list first'); return; } await saveCabin(blankMonth(ym, cab)); router.push('/cabin/duties/'); };
  const list = () => { const { out, unread } = parseCrewList(txt); if (!out.length) { toast('No line read. Write: number, name, position (PU, SA, CA, STG), phone'); return; } const r = update(d => importPeople(d, out, null, true), 'Cabin crew list saved'); setSt({ note: `${r.n} saved.${r.skipped.length ? ` Not used: ${r.skipped.map(x => `${last(x.name)} (${x.why})`).join(', ')}.` : ''}${unread.length ? ` ${unread.length} line(s) not understood.` : ''}` }); setTxt(''); };
  return (<>
    <CabinTabs />
    <Card title="Cabin crew programme">
      <label className={`drop ${over ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); file(e.dataTransfer.files[0]); }}><b>{st && st.busy ? 'Reading…' : 'Choose the cabin crew programme from AIMS'}</b><span>Monthly crew schedule (PDF). Only pursers and PNC are accepted. It replaces the same month, and is read on this device.</span><input type="file" id="cabfile" accept=".pdf" onChange={e => { file(e.target.files[0]); e.target.value = ''; }} /></label>
      {st && st.err && <p className="note no">{st.err}</p>}{st && st.note && <p className="note ok">{st.note}</p>}
      {st && st.R && <div className="result ok"><b>{st.R.crews.length} cabin crew, {F.day(st.R.period.from)} to {F.day(st.R.period.to)}</b><small>{st.name}{st.R.issued ? `, printed ${st.R.issued}` : ''}</small>
        <ul><li>{st.R.crews.filter(c => c.rank === 'PU').length} pursers, {st.R.crews.filter(c => c.rank === 'STG').length} trainees, {st.R.crews.reduce((n, c) => n + c.acts.filter(a => a.kind === 'FLT').length, 0)} flight duties</li>
          {st.pilots.length > 0 && <li>{st.pilots.length} pilots left out: they belong to their sector</li>}{st.known.length > 0 && <li className="red">Known as pilots, check their role: {st.known.map(c => last(c.name)).join(', ')}</li>}{st.unread > 0 && <li className="red">{st.unread} crew with no duty read: check the PDF</li>}
          {st.old && <li>{st.diff.length ? `${st.diff.length} changes compared with the programme on this device` : 'Same as the programme on this device'}</li>}</ul>
        {st.diff.length > 0 && <details><summary>See the changes</summary><div className="scroll" style={{ maxHeight: 320 }}><table className="t"><thead><tr><th>Crew</th><th>Day</th><th>Before</th><th>Now</th></tr></thead><tbody>{st.diff.slice(0, 200).map((x, i) => <tr key={i}><td>{x.name}</td><td>{x.day == null ? '' : x.day + 1}</td><td>{x.before}</td><td>{x.after}</td></tr>)}</tbody></table></div></details>}
        <div className="row" style={{ marginTop: 12 }}><button className="btn pri" id="cabload" onClick={() => load(false)}>Load this programme</button>{st.edits > 0 && <button className="btn" onClick={() => load(true)}>Load and keep my {st.edits} change{st.edits > 1 ? 's' : ''}</button>}<button className="btn" onClick={() => setSt(null)}>Cancel</button></div></div>}
      {M.map(m => <div key={m.period.from} className="docrow"><div><b>{mName(m.period.from)}</b> {m.manual ? 'typed by hand' : m.source}<small>{m.crews.length} cabin crew{Object.keys(m.edits || {}).length ? `, ${Object.keys(m.edits).length} duties changed by hand` : ''}</small></div></div>)}
      {!M.length ? <p className="sub">No cabin crew programme yet. No PDF? <button className="link" onClick={byHand}>Start this month by hand</button> with the {cab.length} cabin crew known.</p> : <button className="btn sm" onClick={async () => { if (await ask('Remove all cabin crew programmes from this device? The feuilles and the names stay.', 'Remove')) dropCabin(); }}>Remove the programmes</button>}
    </Card>
    <Card title="Cabin crew list"><p className="sub">Names, positions and phones, one person per line. A known pilot can never be added here.</p><textarea className="inp mono" rows={4} value={txt} onChange={e => setTxt(e.target.value)} placeholder="41000 NAME FIRST NAME CA 0661000000" /><button className="btn" disabled={!txt.trim()} onClick={list}>Save list</button></Card>
  </>);
}
