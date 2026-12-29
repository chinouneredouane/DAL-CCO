'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export default function CabinTabs() { const p = (usePathname() || '').replace(/\/?$/, '/'); return <div className="tabs" role="navigation" style={{ alignSelf: 'flex-start' }}>{[['/cabin/', 'Day'], ['/cabin/duties/', 'Duties of the month'], ['/cabin/update/', 'Update']].map(([h, l]) => <Link key={h} href={h} className={p === h ? 'on' : ''}>{l}</Link>)}</div>; }
