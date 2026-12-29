'use client';
import { useState } from 'react';
import useCco from '@/components/useCco';
import { Card } from '@/sector/components/ui.js';
import { OutLink } from '@/sector/nav.js';
import { SEC, SECN } from '@/sector/current.js';
import XCheck from '@/components/XCheck';
export default function Page() {
  const { db, S, D } = useCco(), [picked, setDate] = useState(null), date = picked || (D && D.sheetDates[D.sheetDates.length - 1]) || null;
  if (!D) return null;
  const long = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const days = [...new Set([...D.sheetDates, ...Object.keys(D.preview)])].sort();
  if (!date) return <Card title={`${SECN()} programme against the daily documents`}><p className="help">Load the feuille de mouvement and the TQA once, in the overview: they cover all sectors.</p><OutLink className="btn pri" href="/update/">Load the daily documents</OutLink></Card>;
  return <Card title={`${SECN()} · ${long(date)}`} right={<select className="inp" value={date} onChange={e => setDate(e.target.value)} aria-label="Day">{days.map(d => <option key={d} value={d}>{long(d)}{D.preview[d] ? ' (partial)' : ''}</option>)}</select>}><XCheck D={D} S={S} db={db} date={date} sector={SEC} dayText={long(date)} /></Card>;
}
