'use client';
import { useMemo, useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card, Tabs, Sec, dayRow, useOpenLeg, last } from '@/components/ui';
import CabinTabs from '@/components/CabinTabs';
import CrewTable, { KINDS, inKind } from '@/components/CrewTable';
import { isPilot, RANK } from '@/lib/config.js';
import { parseCrewList } from '@/lib/docs.js';
import { importPeople } from '@/lib/engine.js';
export default function Cabin() {
  const { D, S, F, date, update, toast } = useApp(), open = useOpenLeg(), [k, setK] = useState('all'), [q, setQ] = useState(''), [txt, setTxt] = useState('');
  const rows = useMemo(() => Object.values(D.people).filter(p => !isPilot(p.rank)).map(p => dayRow(D, S, p, date)).sort((a, b) => a.p.name.localeCompare(b.p.name)), [D, S, date]);
  const u = q.trim().toUpperCase(), L = rows.filter(r => inKind(r, k, S) && (!u || `${r.p.name} ${r.p.id} ${r.act}`.toUpperCase().includes(u)));
  // one line per aircraft crew: the same cabin crew often flies several legs
  const seats = useMemo(() => { const m = new Map(); for (const l of D.all.filter(x => x.date === date && !x.cancelled)) { const c = l.crew.filter(x => !x.dh && ['PU', 'SA', 'CA', 'CC'].includes(x.rank)), key = (l.reg || l.flt) + c.map(x => x.id).sort().join(); if (!m.has(key)) m.set(key, { l, c, flts: [], need: S.cabinMin[l.sector], stg: l.crew.filter(x => x.rank === 'STG').length }); const o = m.get(key); if (!o.flts.includes(l.flt)) o.flts.push(l.flt); } return [...m.values()]; }, [D, S, date]);
  const add = () => { const { out, unread } = parseCrewList(txt); if (!out.length) { toast('No line read. Write: number, name, position, phone'); return; } const r = update(d => importPeople(d, out, null, true), `${out.length} cabin crew read`); if (r.skipped.length || unread.length) toast(`${r.skipped.length + unread.length} line(s) not used`); setTxt(''); };
  return (<>
    <CabinTabs />
    <Card title="Cabin crew on each flight" right={<button className="btn" onClick={async () => (await import('@/lib/pdf.js')).crewPdf(D, L, 'Personnel navigant commercial', date)}>Download PDF</button>}>
      {seats.length ? <div className="seats">{seats.map(({ l, c, flts, need, stg }) => { const ok = !need || c.length >= need; return <button key={l.key} className={ok ? '' : D.preview[date] ? 'part' : 'short'} onClick={() => open(l.key)}><div><b>{flts.join(' / ')}</b><Sec s={l.sector} /><span>{c.length}{need ? ` of ${need}` : ''}{stg ? ` + ${stg} trainee${stg > 1 ? 's' : ''}` : ''}</span></div><small>{c.map(x => last(D.people[x.id].name)).join(', ') || 'nobody known yet'}</small></button>; })}</div> : <p className="quiet">No flight loaded for this day.</p>}
    </Card>
    <Card title={`${F.long(date)}: ${L.length} cabin crew`} right={<Tabs value={k} set={setK} items={KINDS.map(([x, l]) => [x, l, rows.filter(r => inKind(r, x, S)).length]).filter(x => x[2] || x[0] === 'all')} />}>
      <input className="inp" type="search" placeholder="Name, number or flight" value={q} onChange={e => setQ(e.target.value)} /><CrewTable rows={L} />
    </Card>
    <Card title="Add cabin crew"><p className="sub">Paste your full cabin crew list, one person per line: number, name, position (PU, SA, CA, STG), phone. People already known are updated. Those who are on no flight of the day then appear under &quot;Not in documents&quot;.</p>
      <textarea className="inp mono" rows={5} value={txt} onChange={e => setTxt(e.target.value)} placeholder={'41000  NAME FIRST NAME  CA  0661 00 00 00'} /><button className="btn pri" disabled={!txt.trim()} onClick={add}>Add to cabin crew</button></Card>
  </>);
}
