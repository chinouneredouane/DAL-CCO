'use client';
import { SEC, SECN } from '@/sector/current.js';
import { useState } from 'react';
import { useApp } from '@/sector/components/AppContext';
import { AlertTable, Card, download } from '@/sector/components/ui';

export default function Alerts() {
  const { EV, S, F } = useApp();
  const [sev, setSev] = useState('ALL'); const [rule, setRule] = useState('ALL');
  const rules = [...new Set(EV.alerts.map(a => a.rule))];
  const list = EV.alerts.filter(a => (sev === 'ALL' || a.sev === sev) && (rule === 'ALL' || a.rule === rule));
  const csv = () => download(`${SEC}-alerts.csv`, 'text/csv', [['Severity', 'Pilot', 'ID', 'Rank', 'Date', 'Rule', 'Detail', 'Calculation'], ...list.map(a => [a.sev, a.name, a.crewId, a.rank, F.fmtDate(a.day), a.rule, a.msg, a.calc])].map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n'));
  return (<>
    <div className="row" style={{ marginBottom: 12 }}>
      <div className="chips">{['ALL', 'VIOLATION', 'WARNING'].map(s => <button key={s} className={`chip ${sev === s ? 'on' : ''}`} onClick={() => setSev(s)}>{s === 'ALL' ? 'All' : s === 'WARNING' ? 'TO CHECK NEXT MONTH' : s}</button>)}</div>
      <select className="inp" value={rule} onChange={e => setRule(e.target.value)}><option value="ALL">All rules</option>{rules.map(r => <option key={r}>{r}</option>)}</select>
      <span style={{ flex: 1 }} /><button className="btn" onClick={csv}>Export CSV</button>
    </div>
    <Card><AlertTable list={list} /></Card>
    <p className="help">Only rules that are not respected are shown. {S.maxConsecDutyDays} duty days followed by 1 RLH, or {S.maxConsecDutyDays + 1} followed by {S.restAfterExtended || 2} RLH, are respected and do not appear. Rest = next report − previous release; report {S.reportMin} min before STD, release {S.postMin} min after STA; {S.restBaseH} h minimum at {S.base}, {S.restAwayH} h away from base.</p>
  </>);
}
