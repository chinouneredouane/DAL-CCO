'use client';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/AppContext';
import { Card, Tabs, sectorTabs, Empty, dayRow } from '@/components/ui';
import CrewTable, { KINDS, inKind } from '@/components/CrewTable';
import { isPilot, secName } from '@/lib/config.js';
export default function Pilots() {
  const { D, S, F, date } = useApp(), [sec, setSec] = useState('all'), [k, setK] = useState('all'), [q, setQ] = useState('');
  useEffect(() => { if (new URLSearchParams(location.search).get('f') === 'none') setSec('none'); }, []);
  const rows = useMemo(() => Object.values(D.people).filter(p => isPilot(p.rank)).map(p => dayRow(D, S, p, date)).sort((a, b) => a.p.rank.localeCompare(b.p.rank) || a.p.name.localeCompare(b.p.name)), [D, S, date]);
  if (!rows.length) return <Empty />;
  const inS = (r, s) => s === 'all' ? true : s === 'none' ? !r.p.sector : r.p.sector === s, u = q.trim().toUpperCase();
  const A = rows.filter(r => inS(r, sec)), L = A.filter(r => inKind(r, k, S) && (!u || `${r.p.name} ${r.p.id} ${r.act}`.toUpperCase().includes(u)));
  return (<>
    <div className="bar1"><Tabs value={sec} set={setSec} items={sectorTabs(s => rows.filter(r => inS(r, s)).length, [['none', 'To confirm', rows.filter(r => inS(r, 'none')).length]])} /><input className="inp" type="search" placeholder="Name, number or flight" value={q} onChange={e => setQ(e.target.value)} /><button className="btn" onClick={async () => (await import('@/lib/pdf.js')).crewPdf(D, L, `Pilotes ${sec === 'all' ? 'tous secteurs' : sec === 'none' ? 'a confirmer' : secName(sec)}`, date)}>Download PDF</button></div>
    {sec === 'none' && <p className="lead">The duty sheet does not print the aircraft of pilots on standby, EOS or simulator. Choose the sector once for each: the app remembers it, and never proposes a pilot outside his sector.</p>}
    <Card title={`${F.long(date)}: ${L.length} pilots`} right={<Tabs value={k} set={setK} items={KINDS.map(([x, l]) => [x, l, A.filter(r => inKind(r, x, S)).length]).filter(x => x[2] || x[0] === 'all')} />}><CrewTable rows={L} confirm={sec === 'none'} /></Card>
  </>);
}
