/* PDF exports (jsPDF, loaded only when needed; works offline). */
import { RANK, RANK_FR, CODE, SECTORS, secName, isPilot } from './config.js';
import { stateOf, absences, tqaStatus, crewCheck, zt, dur, MIN } from './engine.js';
const G = [62, 139, 47], RED = [168, 72, 60], INK = [28, 30, 36], GREY = [110, 116, 128];
const tx = v => String(v == null ? '' : v).replace(/[→›]/g, '-').replace(/[–—]/g, '-').replace(/≥/g, '>=').replace(/[^\x00-\xFF]/g, '');
const dfr = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
let LOGO = null;
async function start(title, sub, o = 'l') {
  const { jsPDF } = await import('jspdf'); const at = await import('jspdf-autotable'); if (at.applyPlugin) at.applyPlugin(jsPDF);
  const doc = new jsPDF({ orientation: o, unit: 'mm', format: 'a4' }), W = doc.internal.pageSize.getWidth();
  if (!LOGO) try { const b = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/brand/domestic-airlines.png`).then(r => r.blob()); LOGO = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); } catch (e) { LOGO = null; }
  if (LOGO) doc.addImage(LOGO, 'PNG', 12, 8, 58, 10);
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...G).text(tx(title), W - 12, 12.5, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...GREY).text(tx(sub), W - 12, 17.5, { align: 'right' });
  doc.setFillColor(...G).rect(12, 21, W - 24, 0.8, 'F'); doc.setFillColor(...RED).rect(12, 22.2, W - 24, 0.3, 'F');
  return { doc, y: 28, W };
}
function head(P, t) { const H = P.doc.internal.pageSize.getHeight(); if (P.y > H - 30) { P.doc.addPage(); P.y = 16; } P.doc.setFont('helvetica', 'bold').setFontSize(10.5).setTextColor(...G).text(tx(t), 12, P.y + 2); P.y += 4.5; }
function table(P, h, rows, w = {}) {
  if (!rows.length) { P.doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...GREY).text('-', 12, P.y + 3); P.y += 8; return; }
  P.doc.autoTable({ startY: P.y, head: [h.map(tx)], body: rows.map(r => r.map(c => c && c.t !== undefined ? { content: tx(c.t), styles: c.s } : tx(c))), margin: { left: 12, right: 12, bottom: 14 }, theme: 'grid', rowPageBreak: 'avoid',
    styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 1.3, textColor: INK, lineColor: [214, 220, 226], lineWidth: 0.1, overflow: 'linebreak' }, headStyles: { fillColor: G, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [246, 249, 245] }, columnStyles: w });
  P.y = P.doc.lastAutoTable.finalY + 8;
}
function text(P, lines, size = 9) { const H = P.doc.internal.pageSize.getHeight(); P.doc.setFont('helvetica', 'normal').setFontSize(size).setTextColor(...INK); for (const l of lines.flatMap(x => P.doc.splitTextToSize(tx(x), P.W - 24))) { if (P.y > H - 14) { P.doc.addPage(); P.y = 16; } P.doc.text(l, 12, P.y); P.y += size * .48; } }
function save(P, name) {
  const n = P.doc.getNumberOfPages(), H = P.doc.internal.pageSize.getHeight(), now = new Date();
  for (let i = 1; i <= n; i++) { P.doc.setPage(i); P.doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...GREY); P.doc.text(tx(`DAL CCO - ${now.toLocaleString('fr-FR')} - horaires en TU (UTC)`), 12, H - 6); P.doc.text(`${i} / ${n}`, P.W - 12, H - 6, { align: 'right' }); }
  P.doc.save(name.replace(/[^\w.-]+/g, '_'));
}
const nm = (D, id) => D.people[id] ? D.people[id].name : id;
const ST = { cnl: 'Annulé', blk: 'Bloqué', done: 'Terminé', lnd: 'Atterri', air: 'En vol', rep: 'Présentation', sch: 'Prévu' };

export async function dayPdf(D, S, db, date, now, sector) {
  const P = await start('CCO - Situation des vols et des équipages', dfr(date) + (sector ? ` - ${secName(sector)}` : ''));
  for (const s of [...SECTORS.map(x => x.id), null]) {
    if (sector && s !== sector) continue;
    const L = D.all.filter(l => l.date === date && (l.sector || null) === s); if (!L.length) continue;
    head(P, `${s ? secName(s) : 'Secteur non confirmé'} - ${L.length} ${L[0].prelim ? 'rotations (programme partiel)' : 'étapes'}`);
    table(P, ['Vol', 'Route', 'STD', 'STA', 'Avion', 'Etat', 'CDB', 'OPL', 'PNC', 'Mise en place / observations'], L.map(l => {
      const c = l.crew.filter(x => !x.dh), f = r => c.filter(x => r.includes(x.rank)).map(x => nm(D, x.id) + (x.mark ? ` (${x.mark})` : '')).join('\n'), dh = l.crew.filter(x => x.dh).map(x => nm(D, x.id));
      const ck = l.prelim ? [] : crewCheck(l, D.people, S).map(x => x.t);
      return [l.flt, l.route.join('-'), zt(l.etd), zt(l.eta), l.reg || '', ST[stateOf(l, now, S)] + (l.delay ? ` +${l.delay} min` : ''), f(['CP']), f(['FO']), f(['PU', 'SA', 'CA', 'CC', 'STG']).replace(/\n/g, ', '), [...ck, dh.length ? 'MEP : ' + dh.join(', ') : '', l.op.note || ''].filter(Boolean).join('\n')];
    }), { 0: { cellWidth: 15 }, 1: { cellWidth: 27 }, 2: { cellWidth: 11 }, 3: { cellWidth: 11 }, 4: { cellWidth: 16 }, 5: { cellWidth: 19 }, 6: { cellWidth: 36 }, 7: { cellWidth: 36 } });
  }
  head(P, 'Réserves et disponibles');
  const free = D.duties.filter(d => d.date === date && ['SBY', 'ASBY', 'EOS', 'AVLB'].includes(d.kind) && !d.removed);
  table(P, ['Code', 'Horaire', 'Fonction', 'Nom', 'Secteur', 'Téléphone'], free.sort((a, b) => a.kind.localeCompare(b.kind) || (a.rep || 0) - (b.rep || 0)).map(d => { const p = D.people[d.id]; return [d.kind + (d.used ? ' (utilisé)' : ''), d.rep ? `${zt(d.rep)}-${zt(d.rel)}` : '', RANK_FR[d.rank], p.name, isPilot(p.rank) ? secName(p.sector) : 'PNC', p.phones.join(' / ')]; }));
  treatmentRows(P, D, S, db, date);
  save(P, `CCO_${date}${sector ? '_' + sector : ''}.pdf`);
}
function treatmentRows(P, D, S, db, date) {
  const A = absences(db, D, date), C = db.changes.filter(c => c.date === date);
  head(P, 'Traitement quotidien des absences');
  table(P, ['Secteur', 'PN prévu', 'Fonction', 'Code', 'Motif avancé', 'PN remplacement', 'Position', 'Vol', 'Dest', 'Contrôle'], A.map(a => { const s = a.date === date ? tqaStatus(a, D) : { t: `Absent depuis le ${a.date}` }; return [a.sec, a.person ? a.person.name : a.name, RANK_FR[a.rank] || a.rank, a.code, a.why, s.who ? s.who.name : a.repl, a.pos, a.flt, a.dest, s.lvl === 'ok' ? 'Conforme' : s.t]; }));
  if (C.length) { head(P, 'Changements faits par le CCO'); table(P, ['Heure', 'Vol', 'Fonction', 'PN prévu', 'PN remplacement', 'Motif', 'Mise en place'], C.map(c => [zt(Date.parse(c.at)), c.flt, RANK_FR[c.rank] || c.rank, c.outId ? nm(D, c.outId) : '-', c.inId ? nm(D, c.inId) : 'A désigner', c.reason || '', c.dh ? c.dh.text : ''])); }
}
export async function treatmentPdf(D, S, db, date) { const P = await start('Traitement quotidien des absences', `Journée du ${dfr(date)}`); treatmentRows(P, D, S, db, date); save(P, `TQA_CCO_${date}.pdf`); }

export async function crewPdf(D, rows, title, date) {
  const P = await start(title, dfr(date)); head(P, `${rows.length} membres d'équipage`);
  table(P, ['Matricule', 'Nom', 'Fonction', 'Secteur', 'Activité du jour', 'Début', 'Fin', 'Fin à', 'Lendemain', 'Téléphone'], rows.map(r => [r.p.id, r.p.name, RANK_FR[r.p.rank], isPilot(r.p.rank) ? secName(r.p.sector) : '', r.act, r.rep ? zt(r.rep) : '', r.rel ? zt(r.rel) : '', r.at || '', r.next, r.p.phones.join(' / ')]));
  save(P, `${title.replace(/\s+/g, '_')}_${date}.pdf`);
}
export async function briefPdf(txt, date) { const P = await start("Proposition d'équipages", date ? dfr(date) : '', 'p'); P.y = 32; text(P, txt.split('\n')); save(P, `Proposition_equipages_${date || ''}.pdf`); }
