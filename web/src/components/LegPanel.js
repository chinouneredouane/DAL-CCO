'use client';
/* One flight: times, delay / block / cancel, its crew, and the crew finder. */
import { useMemo, useState } from 'react';
import { useApp } from './AppContext';
import { RANK, isPilot, secName, CITY } from '@/lib/config.js';
import { candidates, rotFor, stateOf, crewCheck, groupName, dur, zt, MIN } from '@/lib/engine.js';
import { LegWx } from './Weather';
import { Sec, STATE, Tel, when, last } from './ui';
const REASONS = ['Absent', 'Sick leave (CM)', 'Late', 'Duty time limit', 'Training', 'Operational need'];

export default function LegPanel({ legKey, who }) {
  const { D, S, F, clock, update, setDrawer } = useApp();
  const l = D.legs.get(legKey);
  const [seat, setSeat] = useState(who ? { rank: (l && l.crew.find(c => c.id === who) || {}).rank, out: who } : null);
  if (!l) return <div className="dr-bd"><p>This flight is no longer in the programme.</p></div>;
  const op = (patch, msg) => update(db => { const o = { ...(db.ops[l.key] || {}), ...patch }; Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; }); if (Object.keys(o).length) db.ops[l.key] = o; else delete db.ops[l.key]; }, msg);
  const st = stateOf(l, clock, S), ck = crewCheck(l, D.people, S), miss = [...new Set(ck.filter(c => c.miss).map(c => c.miss))];
  const ops = l.crew.filter(c => !c.dh), dh = l.crew.filter(c => c.dh), set = l.op.delay || 0;
  return (<>
    <header className="dr-hd"><div><h2>{/^\d/.test(l.flt) ? 'SF ' : ''}{l.flt} <Sec s={l.sector} /></h2><p>{l.route.map(a => CITY[a] || a).join(' › ')}</p></div><button className="x" aria-label="Close" onClick={() => setDrawer(null)}>×</button></header>
    <div className="dr-bd">
      <div className={`legbar ${st}`}><div><b>{F.t(l.etd)}</b><small>{l.route[0]}</small></div><div className="mid"><span>{STATE[st]}{st !== 'done' && st !== 'cnl' && st !== 'blk' ? `, ${when(l, clock, S)}` : ''}</span><i /><small>{l.reg || 'aircraft not known'} · {dur((l.eta - l.etd) / MIN)}{l.prelim ? ' (approx.)' : ''}</small></div><div><b>{F.t(l.eta)}</b><small>{l.arr}</small></div></div>
      {l.delay > 0 && <p className="note warn">{l.delay} min late (planned {F.t(l.std)}){l.knock ? `, ${l.knock} min of it because the aircraft arrives late` : ''}.</p>}
      <div className="ops"><span>Delay</span>{[15, 30, 60].map(m => <button key={m} className="btn sm" onClick={() => op({ delay: set + m }, `${l.flt} delayed by ${set + m} min`)}>+{m}</button>)}{set > 0 && <button className="btn sm" onClick={() => op({ delay: 0 }, `${l.flt} back on time`)}>On time</button>}
        <button className={`btn sm ${l.blocked ? 'red' : ''}`} onClick={() => op({ status: l.blocked ? '' : 'blocked' }, l.blocked ? `${l.flt} released` : `${l.flt} blocked`)}>{l.blocked ? 'Release flight' : 'Block flight'}</button>
        <button className="btn sm" onClick={() => op({ status: l.cancelled ? '' : 'cancelled' }, l.cancelled ? `${l.flt} restored` : `${l.flt} cancelled`)}>{l.cancelled ? 'Restore' : 'Cancel'}</button></div>
      {l.blocked && <input className="inp wide" placeholder="Why is it blocked? (kept with the flight)" defaultValue={l.op.note || ''} onBlur={e => e.target.value !== (l.op.note || '') && op({ note: e.target.value })} />}
      {ck.map((c, i) => <p key={i} className={`note ${c.lvl === 'error' && !l.prelim ? 'no' : 'warn'}`}>{c.t}{l.prelim && c.miss ? ' in the documents loaded' : ''}</p>)}

      {l.reg && <p className="sub"><a className="link" href={`https://www.flightradar24.com/data/aircraft/${l.reg.toLowerCase()}`} target="_blank" rel="noreferrer">Follow {l.reg} on Flightradar24</a></p>}
      <h3>Crew</h3>
      <ul className="people">{ops.map(c => { const p = D.people[c.id]; return <li key={c.id} className={seat && seat.out === c.id ? 'sel' : ''}><div><b>{p.name}</b><small>{RANK[c.rank]}{c.mark ? ` · mark ${c.mark}` : ''} · {p.id}{c.duty.src === 'change' ? ' · assigned here' : ''}</small></div><Tel p={p} />{c.rank !== 'STG' && <button className="btn sm" onClick={() => setSeat({ rank: c.rank, out: c.id })}>Replace</button>}</li>; })}
        {miss.map(r => <li key={r} className="empty-seat"><div><b>{r === 'CA' ? 'Cabin crew missing' : `No ${RANK[r]}`}</b></div><button className="btn sm pri" onClick={() => setSeat({ rank: r, out: null })}>Find crew</button></li>)}
        {dh.map(c => <li key={c.id} className="dim"><div><b>{D.people[c.id].name}</b><small>{RANK[c.rank]} · travelling as passenger (positioning)</small></div></li>)}</ul>
      {!seat && <LegWx l={l} />}
      {seat && <Finder key={seat.rank + seat.out} leg={l} seat={seat} done={() => setSeat(null)} />}
    </div>
  </>);
}

function Finder({ leg, seat, done }) {
  const { D, S, F, db, clock, now, today, update, ref } = useApp();
  const [why, setWhy] = useState(REASONS[0]), [all, setAll] = useState(false), [open, setOpen] = useState(null);
  const rot = useMemo(() => rotFor(D, S, leg, seat.out), [D, S, leg, seat.out]);
  const live = leg.date === today && !ref;
  const C = useMemo(() => candidates(D, S, db, rot, seat.rank, { exclude: new Set(leg.crew.map(c => c.id)), now: live ? now : 0 }), [D, S, db, rot, seat.rank, leg, live && Math.floor(now / 6e5)]);
  const good = C.list.filter(x => x.ok), shown = all ? C.list : good.slice(0, 8), out = seat.out && D.people[seat.out];
  const assign = x => {
    const id = Math.random().toString(36).slice(2, 9), k = x && x.dh && x.dh.pick;
    update(d => { d.changes.push({ id, at: new Date().toISOString(), date: leg.date, legKeys: rot.legKeys, flt: rot.flt, route: rot.route.join('-'), rank: seat.rank, outId: seat.out, inId: x ? x.p.id : null, reason: why,
      dh: x && x.dh ? { from: x.dh.from, to: x.dh.to, rep: k && !k.rested ? k.rep : null, text: k ? `${k.legs.map(l => `${l.flt} ${l.dep}-${l.arr} ${zt(l.etd)}`).join(' + ')}Z` : `${x.dh.from}-${x.dh.to} : à organiser` } : null });
      if (d.ops[leg.key] && d.ops[leg.key].status === 'blocked' && x) { delete d.ops[leg.key].status; delete d.ops[leg.key].note; if (!Object.keys(d.ops[leg.key]).length) delete d.ops[leg.key]; } }, x ? `${last(x.p.name)} assigned to ${rot.flt}` : `${last(out.name)} removed from ${rot.flt}`);
    done();
  };
  const setSector = p => update(d => { d.people[p.id].sector = leg.sector; d.people[p.id].src = 'confirmed'; }, `${last(p.name)} confirmed on ${secName(leg.sector)}`);
  let g = null;
  const sby = p => (D.byId[p.id] || []).some(d => d.date === leg.date && /SBY|EOS|AVLB/.test(d.kind) && !d.removed), conf = [...C.confirm].sort((a, b) => sby(b) - sby(a));
  const first = conf.some(sby) && !good.some(x => /SBY|EOS|AVLB/.test(x.g));      // free or standby pilots waiting for a sector come before pilots on a later flight
  const confirmBox = conf.length > 0 && <details className="conf" open={conf.some(sby) || !good.length}><summary>{C.confirm.length} {RANK[seat.rank]}{C.confirm.length > 1 ? 's' : ''} with no confirmed sector</summary><p className="sub">{first ? 'Some of them are on EOS, available or standby, so check them first. ' : ''}They are not proposed until you confirm that they fly the {secName(leg.sector)}.</p><ul className="people">{conf.map(p => <li key={p.id}><div><b>{p.name}</b><small>{p.hint ? `probably ${secName(p.hint.sector)}: ${p.hint.why}` : dayCodes(D, p.id, leg.date)}</small></div><Tel p={p} />{leg.sector && <button className="btn sm" onClick={() => setSector(p)}>Confirm {secName(leg.sector)}</button>}</li>)}</ul></details>;
  return (<div className="finder">
    <h3>{out ? `Replace ${last(out.name)}` : `Find a ${RANK[seat.rank]}`}</h3>
    <p className="sub">{rot.flt} · {rot.route.join(' › ')} · report {F.t(rot.rep)}{F.unit}, release {F.t(rot.rel)}{F.unit}{rot.prelim ? ' (approx.)' : ''}. {isPilot(seat.rank) ? `Only ${secName(leg.sector)} pilots are proposed.` : 'All cabin crew are considered.'} Order: EOS, available, standby, RLH, lowest flight hours first.</p>
    {out && <div className="chips">{REASONS.map(r => <button key={r} className={why === r ? 'on' : ''} onClick={() => setWhy(r)}>{r}</button>)}</div>}
    {isPilot(seat.rank) && !leg.sector && <p className="note no">The sector of this flight is not known, so no pilot can be proposed. Load its duty sheet, or confirm the sector of its crew in Pilots.</p>}
    {!shown.length && (leg.sector || !isPilot(seat.rank)) && <p className="note warn">Nobody fits the rules in the documents loaded.</p>}
    {first && confirmBox}
    <ul className="cands">{shown.map(x => { const h = x.g !== g; g = x.g; const isO = open === x.p.id; return [h && <li key={'h' + x.g + x.ok} className="grp">{groupName(x.g)}</li>,
      <li key={x.p.id} className={x.ok ? '' : 'bad'}><div className="c-top"><div><b>{x.p.name}</b><small>{x.p.id}{isPilot(x.p.rank) ? '' : ` · ${RANK[x.p.rank]}`} · at {x.loc}{x.hours != null ? ` · ${dur(x.hours)} flight ${x.hoursFrom === 'programme' ? 'this month' : 'in the feuilles loaded'}` : ''}</small></div><Tel p={x.p} all /><button className={`btn sm ${x.ok ? 'pri' : ''}`} onClick={() => assign(x)}>Assign</button></div>
        <ul className="why">{x.notes.map((n, i) => <li key={i} className={n.lvl}>{n.t}</li>)}</ul>
        {x.dh && <><button className="link" aria-expanded={isO} onClick={() => setOpen(isO ? null : x.p.id)}>{isO ? 'Hide' : 'Show'} deadhead options {x.dh.from} › {x.dh.to}</button>{isO && <DhOptions dh={x.dh} std={rot.std} />}</>}</li>]; })}</ul>
    {C.list.length > shown.length && !all && <button className="btn sm" onClick={() => setAll(true)}>Show all {C.list.length}, with the reasons against</button>}
    {!first && confirmBox}
    {C.out.length > 0 && <details className="conf"><summary>{C.out.length} not available</summary><p className="sub">{C.out.map(o => `${last(o.p.name)} (${o.why})`).join(', ')}</p></details>}
    {out && <button className="link red" onClick={() => assign(null)}>Remove {last(out.name)} without a replacement</button>}
  </div>);
}
const dayCodes = (D, id, date) => { const d = (D.byId[id] || []).filter(x => x.date === date); return d.length ? d.map(x => x.kind + (x.rep ? ` ${zt(x.rep)}-${zt(x.rel)}Z` : '')).join(', ') : 'no activity that day'; };

export function DhOptions({ dh, std }) {
  const { F, D } = useApp();
  const Path = ({ p }) => <li>{p.legs.map((l, i) => <span key={i} className="hop"><b>{l.flt}</b> {l.dep} {F.t(l.etd)} › {l.arr} {F.t(l.eta)}{l.sector && <Sec s={l.sector} />}</span>)}{p.approx && <small>approximate times: day-before data</small>}</li>;
  return (<div className="dhs">
    <h4>Our network</h4>
    {dh.own.length > 0 ? <ul>{dh.own.map((p, i) => <Path key={i} p={p} />)}</ul> : <p className="sub">No own flight {std ? 'arrives in time' : 'found'}.</p>}
    {dh.maybe.map(l => <p key={l.key} className="sub"><b>{l.flt}</b> {l.route.join(' › ')} passes there: the time of each leg is not known yet.</p>)}
    {!dh.own.length && dh.late.map((p, i) => <p key={i} className="sub">First own arrival is too late: {p.legs.map(l => l.flt).join(' + ')} lands {F.t(p.eta)}{F.unit}{std ? `, so the flight would leave about ${dur((p.eta - std) / MIN + 45)} late` : ''}.</p>)}
    <h4>Air Algérie</h4>
    {dh.ah.length ? <ul>{dh.ah.map((a, i) => a.timed ? <Path key={i} p={a} /> : <li key={i}><span className="hop"><b>{a.route.join(' › ')}</b> {a.flts.map(f => f.join(' or ')).filter(Boolean).join(', then ')}</span><small>{a.road ? `No AH service known to ${a.road}: fly to ${a.route[a.route.length - 1]}, then road. ` : ''}{a.back ? `AH flies ${a.route[1]}-${a.route[0]} (${a.back.join(', ')}): ask for the flight in this direction.` : 'Flight numbers seen on public sites: check day and time with AH.'}</small></li>)}</ul> : <p className="sub">No AH route known. Ask the AH operations desk.</p>}
  </div>);
}
