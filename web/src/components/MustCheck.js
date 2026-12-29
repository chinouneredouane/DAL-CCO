'use client';
/* Pop-up "Must be checked": opens by itself when a new mismatch appears, in the overview and in each sector. */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { mustCheck } from '@/lib/xcheck.js';
import { setChecked } from '@/lib/prog.js';
import c from './mustcheck.module.css';
const KEY = 'dal.seen', seen = () => { try { return new Set(JSON.parse(sessionStorage.getItem(KEY) || '[]')); } catch (e) { return new Set(); } };
const long = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' });
export default function MustCheck({ D, S, db, sectors, viewed, from, actions }) {
  const items = useMemo(() => D ? mustCheck(D, S, db, { sectors, viewed, from }) : [], [D, S, db, viewed, from, sectors]);
  const [open, setOpen] = useState(false), [all, setAll] = useState(false);
  useEffect(() => { if (!items.length) { setOpen(false); return; } const k = seen(); if (items.some(i => !k.has(i.sig))) setOpen(true); }, [items]);
  useEffect(() => { if (!open) return; const f = e => e.key === 'Escape' && later(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  const later = () => { try { sessionStorage.setItem(KEY, JSON.stringify([...new Set([...seen(), ...items.map(i => i.sig)])].slice(-3000))); } catch (e) {} setOpen(false); };
  if (!items.length) return null;
  const G = []; for (const i of all ? items : items.slice(0, 40)) { const g = G[G.length - 1]; if (g && g.date === i.date && g.s === i.s) g.L.push(i); else G.push({ date: i.date, s: i.s, n: i.n, L: [i] }); }
  return (<>
    <button className={c.badge} onClick={() => setOpen(true)}><b>{items.length}</b> to check</button>
    {open && createPortal(<div className={c.back}><div className={c.box} role="alertdialog" aria-modal="true" aria-labelledby="mc-t">
      <header><h2 id="mc-t">Must be checked: {items.length} mismatch{items.length > 1 ? 'es' : ''}</h2><p>The programmes, the feuille de mouvement and the cabin crew duties do not say the same thing, and no TQA or change explains it.</p></header>
      <div className={c.list}>{G.map(g => <section key={g.date + g.s}><div className={c.gh}><h3>{g.n}<span>{long(g.date)}</span></h3><button onClick={() => setChecked(items.filter(i => i.date === g.date && i.s === g.s).map(i => i.sig))}>Mark all as checked</button></div>
        {g.L.map(i => <div key={i.sig} className={c.it}><div><b>{i.t}</b>{i.d && <small>{i.d}</small>}</div><div className={c.act}>{actions && actions(i, later)}<button className={c.ok} onClick={() => setChecked([i.sig])}>Mark checked</button></div></div>)}</section>)}
        {!all && items.length > 40 && <button className={c.more} onClick={() => setAll(true)}>Show the other {items.length - 40}</button>}</div>
      <footer><p>They stay in the list until you mark them as checked. A new difference opens this window again.</p><button autoFocus onClick={later}>Check later</button></footer>
    </div></div>, document.body)}
  </>);
}
