'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/AppContext';
import { Card, Tabs, useOpenLeg } from '@/components/ui';
import XCheck from '@/components/XCheck';
import { crossCheck } from '@/lib/xcheck.js';
import { SECTORS } from '@/lib/config.js';
export default function Page() {
  const { D, S, F, db, date } = useApp(), open = useOpenLeg(), [sec, setSec] = useState('all');
  useEffect(() => { const s = new URLSearchParams(location.search).get('s'); if (s) setSec(s); }, []);
  const A = [...SECTORS.map(s => [s.id, s.name]), ['CABIN', 'Cabin crew']];
  return (<>
    <div className="bar1"><Tabs value={sec} set={setSec} items={[['all', 'All'], ...A.map(([k, n]) => { const x = crossCheck(D, S, db, date, k); return [k, n, x.ready ? x.open : null]; })]} /></div>
    <p className="lead">Each sector programme is compared with the feuille de mouvement of {F.long(date)}, then with the TQA. What the TQA or a change made here explains is marked; the rest needs an answer.</p>
    {A.filter(([k]) => sec === 'all' || k === sec).map(([k, n]) => <Card key={k} title={n} right={k !== 'CABIN' && <Link className="btn sm" href={`/s/${k.toLowerCase()}/`}>Manage {n}</Link>}><XCheck D={D} S={S} db={db} date={date} sector={k} dayText={F.long(date)} onLeg={open} /></Card>)}
  </>);
}
