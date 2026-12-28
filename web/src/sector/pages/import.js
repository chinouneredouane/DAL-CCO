'use client';
import { SEC, SECN } from '@/sector/current.js';
import { readProgramme, fromQ400App } from '@/sector/lib/source.js';
import { useEffect } from 'react';
import { Link } from '@/sector/nav.js';
import { useState } from 'react';
import { useRouter } from '@/sector/nav.js';
import { useApp } from '@/sector/components/AppContext';
import { Card, Empty, Kpi } from '@/sector/components/ui';
import ChangeReport from '@/sector/components/ChangeReport';
import AIMSParser from '@/sector/lib/parser.js';
import Store from '@/sector/lib/store.js';
import { BASE, HM } from '@/sector/lib/fmt.js';
import { splitByMonth, mergeMonth, monthKey, monthLabel, prevKey } from '@/sector/lib/months.js';
import changeReport from '@/sector/lib/changes.js';
import { checkRoster } from '@/sector/lib/checks.js';

export default function Import() {
  const app = useApp();
  const { S, toast, ask, refresh, history, sample, setDrawer, monthKeys = [] } = app;
  const router = useRouter();
  const [state, setState] = useState(null);
  const [over, setOver] = useState(false);
  const fd = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

  /* Read the PDF and compare it with the current roster (nothing is saved yet) */
  const handle = async file => {
    setState({ busy: true });
    try {
      const { nr, settings } = file.roster ? { nr: file.roster, settings: file.settings } : await readProgramme(file, SEC);
      const cur = Store.roster(sample);
      // a roster read by an older version of the app (times not yet converted) is not compared day by day
      const same = cur && cur.timesBasis && cur.period.from === nr.period.from && cur.period.days === nr.period.days;
      const report = changeReport(same ? cur : null, nr, null, null, S, null);
      const mism = nr.blockMissing ? [] : nr.crews.filter(c => { const b = c.acts.reduce((s, a) => s + a.block, 0); const [h, m] = c.aimsBlock.split(':').map(Number); return b !== h * 60 + m; });
      setState({ nr, settings, name: file.name, report, same, mism, cur, checks: checkRoster(nr, cur, S) });
    } catch (e) { console.error(e); setState({ err: e.message }); }
  };
  /* Fresh start: replace everything with the new PDF, then open the new audit */
  const apply = async () => {
    const { nr, name, report, same, cur, checks, settings } = state;
    const errs = checks.filter(c => c.level === 'error');
    if (errs.length && !(await ask(`Check before loading:\n\n${errs.map(e => '• ' + e.text).join('\n')}\n\nLoad it anyway?`, 'Load anyway'))) return;
    const had = Store.months()[monthKey(nr.period.from)];
    if (had && !(await ask(`Load ${name}?\n\nIt replaces the ${SECN()} programme of ${monthLabel(monthKey(nr.period.from))}. Swap requests are cleared, alerts and hours are rebuilt, and a new audit is generated. The other sectors are not touched.`, 'Replace'))) return;
    if (settings) Store.saveSettings({ ...Store.settings(), ...settings });
    const ok = Store.replaceAll(nr, { source: name, reports: [report], summary: same ? `${report.total} change(s) vs previous version · ${nr.crews.length} pilots` : `${monthLabel(nr.period.from.slice(0, 7))} · ${nr.crews.length} pilots` });
    if (!ok) await ask('This device refused to save the roster (browser storage full or private browsing).\n\nThe new roster and its audit are used now, but they will be lost when the page is closed. Free some space (Settings → Reset all data) or leave private browsing, then load the PDF again.', 'Continue');
    setState(null); refresh(); toast(same ? `Roster replaced: ${report.total} change(s) from the previous version` : `New roster loaded: ${nr.crews.length} pilots`);
    router.push('/audit/?auto=1');
  };

  const [q4, setQ4] = useState(null);
  useEffect(() => { if (SEC === 'Q400') fromQ400App().then(setQ4); }, []);
  const pending = null;
  const s = state;
  return (<>
    {pending && !s && (
      <div className="card" style={{ marginBottom: 14, borderColor: 'var(--amber)' }}>
        <h3 style={{ color: 'var(--amber)' }}>Update to acknowledge — {pending.source}<span className="sp" /><span className="mono dim" style={{ textTransform: 'none', letterSpacing: 0 }}>{new Date(pending.at).toLocaleString()}</span></h3>
        {pending.reports.map((r, i) => <ChangeReport key={i} r={r} />)}
        <div className="row"><button className="btn pri" id="ack" onClick={() => { Store.acknowledge(pending.id); refresh(); toast('Update acknowledged'); }}>Acknowledge</button>
          <Link className="btn" href="/alerts/">Open alerts</Link><Link className="btn" href="/hours/">Open block hours</Link><Link className="btn" href="/audit/">Open audit</Link></div>
      </div>)}
    <label className={`drop ${over ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) handle(f); }}>
      <input id="file" type="file" accept=".pdf,.json" hidden onChange={e => { if (e.target.files[0]) handle(e.target.files[0]); e.target.value = ''; }} />
      <span className="drop-ic">⤓</span><b>Choose the {SECN()} programme from AIMS</b>
      <span className="muted">Crew Schedule, Flight Details, Narrow Format (PDF). Only {SECN()} pilots are accepted. It replaces the same month and generates a new audit. Read on this device, nothing is uploaded.</span>
    </label>
    {q4 && !s && (!app.R || (q4.roster.importedAt || '') > (app.R.importedAt || '') || app.R.crews.length === 0) && <div className="card" style={{ marginTop: 14, borderColor: 'var(--amber)' }}><b>The Q400 app on this device holds the programme of {monthLabel(monthKey(q4.roster.period.from))}</b><p className="help">{q4.roster.crews.length} pilots{q4.roster.importedAt ? `, loaded ${new Date(q4.roster.importedAt).toLocaleString()}` : ''}. You can use it here without the PDF. The Q400 app is only read, never changed.</p><div className="row" style={{ marginTop: 10 }}><button className="btn pri" id="useq4" onClick={() => handle({ ...q4, name: 'Q400 app' })}>Use it</button></div></div>}
    {s && s.busy && <Card style={{ marginTop: 14 }}>Reading PDF and comparing with the stored roster…</Card>}
    {s && s.err && <div className="card" style={{ marginTop: 14, borderColor: '#6b2c2c' }}><b style={{ color: 'var(--red)' }}>Could not read this PDF</b><p className="help">{s.err}</p></div>}
    {s && s.nr && (
      <div className="card" id="prev" style={{ marginTop: 14 }}>
        <h3>Preview — {s.name}</h3>
        <div className="actbar"><button className="btn pri" id="apply" onClick={apply}>Load this programme</button><button className="btn" onClick={() => setState(null)}>Cancel</button></div>
        <div className="grid k4" style={{ marginBottom: 14 }}>
          <Kpi v={s.nr.crews.length} l="Pilots in the PDF" s={`${s.nr.crews.filter(c => c.rank === 'CP').length} Captains · ${s.nr.crews.filter(c => c.rank === 'FO').length} First Officers`} />
          <Kpi v={`${fd(s.nr.period.from).slice(0, 5)}–${fd(s.nr.period.to).slice(0, 5)}`} l="Period in the PDF" s={`${s.nr.period.days} days · ${monthLabel(s.nr.period.from.slice(0, 7))}`} />
          {s.nr.blockMissing ? <Kpi v="—" l="Flight hours" s="not in this PDF · duty times only" /> : <Kpi v={s.mism.length || '✓'} l="Block check vs AIMS" s={s.mism.length ? 'pilot(s) differ — check before loading' : 'all totals match'} alert={s.mism.length > 0} />}
          <Kpi v={s.nr.issued || '—'} l="Issued by AIMS" s={s.nr.layout === 'daily' ? 'daily update · whole month' : 'monthly programme'} />
        </div>
        <div className="checks" id="checks">
          <b>Reader check</b>
          {s.nr.leftOut && s.nr.leftOut.length > 0 && <div className="chk ok"><span>✓</span><div>{s.nr.leftOut.length} cabin crew left out, they are not pilots: {s.nr.leftOut.slice(0, 6).join(', ')}{s.nr.leftOut.length > 6 ? '…' : ''}</div></div>}
          {s.checks.map((c, i) => <div key={i} className={`chk ${c.level}`}><span>{c.level === 'ok' ? '✓' : c.level === 'warn' ? '!' : '✕'}</span><div>{c.text}</div></div>)}
        </div>
        {s.same && <p className="help" style={{ margin: '0 0 8px' }}>Same period as the current roster: here is what this version changes.</p>}
        <ChangeReport r={s.report} />
        <div className="row" style={{ marginTop: 6 }}><button className="btn pri" onClick={apply}>Load this programme</button><button className="btn" onClick={() => setState(null)}>Cancel</button></div>
      </div>)}
    <div className="grid g2" style={{ marginTop: 14 }}>
      <Card title="Current roster">
        {app.R ? <div className="kv"><div>Month</div><div>{monthLabel(app.R.period.from.slice(0, 7))}</div><div>Period</div><div className="mono">{fd(app.R.period.from)} – {fd(app.R.period.to)}</div><div>Pilots</div><div>{app.R.crews.length}</div><div>Source</div><div>{app.R.source}</div><div>Loaded</div><div className="mono">{app.R.importedAt ? new Date(app.R.importedAt).toLocaleString() : '—'}</div></div> : <Empty>No roster loaded.</Empty>}
        <div className="row" style={{ marginTop: 12 }}><Link className="btn" href="/audit/">Open audit</Link><Link className="btn" href="/alerts/">Alerts</Link><Link className="btn" href="/hours/">Block hours</Link></div>
      </Card>
      <Card title="Since this roster was loaded">
        {history.length ? <div className="scroll" style={{ maxHeight: 420 }}><table className="t"><tbody>
          {history.map(h => <tr key={h.id}><td className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{new Date(h.at).toLocaleString()}</td>
            <td>{h.type === 'swap' ? 'Swap' : h.type === 'rollback' ? 'Undo' : 'PDF update'}{h.override && <> <span className="sev VIOLATION">override</span></>}<div className="dim" style={{ fontSize: 12 }}>{h.source}</div></td>
            <td style={{ fontSize: 12.5 }}>{h.reports ? <a href="#" onClick={e => { e.preventDefault(); setDrawer({ title: 'Change report', sub: h.source, body: <>{h.reports.map((r, i) => <ChangeReport key={i} r={r} />)}</> }); }}>{h.summary}</a> : (h.summary || `${(h.changes || []).length} change(s)`)}
</td>
            <td /></tr>)}
        </tbody></table></div> : <Empty>No updates yet.</Empty>}
      </Card>
    </div>
  </>);
}
