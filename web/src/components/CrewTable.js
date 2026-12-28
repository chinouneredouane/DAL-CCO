'use client';
import { useMemo } from 'react';
import { useApp } from './AppContext';
import { RANK, SECTORS, isPilot, secName } from '@/lib/config.js';
import { Sec, Tel, useOpenLeg } from './ui';
export default function CrewTable({ rows, confirm }) {
  const { D, F, update, ask } = useApp(), open = useOpenLeg();
  const set = (p, s) => update(d => { const x = d.people[p.id]; x.sector = s || null; x.src = s ? 'confirmed' : null; delete x.conflict; }, s ? `${p.name.split(',')[0]} is on ${secName(s)}` : `${p.name.split(',')[0]}: sector removed`);
  return (<div className="scroll"><table className="t crew"><thead><tr><th>Name</th><th>Position</th>{rows.some(r => isPilot(r.p.rank)) && <th>Sector</th>}<th>This day</th><th>From</th><th>To</th><th>Ends at</th><th>Next day</th><th>Phone</th></tr></thead><tbody>
    {rows.map(r => { const p = r.p, go = r.legs.length ? () => open(r.legs[0], p.id) : null; return <tr key={p.id}>
      <td><b>{p.name}</b><small>{p.id}</small></td><td>{RANK[p.rank]}{p.role && <small className="red">one document says {RANK[p.role]} <button className="link" onClick={async () => { if (await ask(`Confirm that ${p.name} (${p.id}) is a ${RANK[p.role]} and not cabin crew?`, `Is a ${RANK[p.role]}`)) update(d => { d.people[p.id] = { ...p, rank: p.role, role: undefined, roleOk: true, sector: null, src: null }; }, `${p.name.split(',')[0]} is now a pilot, sector to confirm`); }}>He or she is a pilot</button> <button className="link" onClick={() => update(d => { d.people[p.id] = { ...p, role: undefined, roleOk: true }; }, `${p.name.split(',')[0]} stays cabin crew`)}>Cabin crew is right</button></small>}</td>
      {isPilot(p.rank) && <td>{confirm || !p.sector ? <div className="pick">{SECTORS.map(s => <button key={s.id} className={`sec ${s.id} ${p.hint && p.hint.sector === s.id ? 'hint' : ''}`} onClick={() => set(p, s.id)}>{s.name}</button>)}{p.hint && <small>probably {secName(p.hint.sector)}: {p.hint.why}</small>}</div> : p.src === 'programme' ? <Sec s={p.sector} /> : <button className="plainbtn" title="Change sector" onClick={() => set(p, null)}><Sec s={p.sector} /></button>}{p.conflict && <small className="red">seen flying {secName(p.conflict)}</small>}</td>}
      <td>{go ? <button className="link" onClick={go}>{r.act}</button> : <span className={r.k ? '' : 'dim'}>{r.act}</span>}</td><td className="num">{r.rep ? F.t(r.rep) : ''}</td><td className="num">{r.rel ? F.t(r.rel) : ''}</td><td>{r.at}</td><td>{r.next}</td><td><Tel p={p} all /></td></tr>; })}
  </tbody></table>{!rows.length && <p className="quiet">Nobody in this list.</p>}</div>);
}
export const KINDS = [['all', 'All'], ['FLT', 'Flying'], ['SBY', 'Standby'], ['EOS', 'EOS / available'], ['off', 'Rest or leave'], ['gnd', 'Ground'], ['', 'Not in documents']];
export const inKind = (r, k, S) => k === 'all' ? true : k === 'SBY' ? /SBY/.test(r.k) : k === 'EOS' ? ['EOS', 'AVLB'].includes(r.k) : k === 'off' ? S.offCodes.includes(r.k) || S.leaveCodes.includes(r.k) : k === 'gnd' ? S.groundCodes.includes(r.k) : r.k === k;
