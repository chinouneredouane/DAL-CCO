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

/* New programme of all pilots, one part per sector: the grid, the balance, and the changes to enter in AIMS. res: { sector: result of optimize } */
export async function programmePdf(res) {
  const L = SECTORS.filter(s => res[s.id] && res[s.id].ok), DAY = 864e5, two = n => String(n).padStart(2, '0'), WD = ['D', 'L', 'M', 'M', 'J', 'V', 'S'], hm = m => `${Math.floor(m / 60)}:${two(Math.round(m % 60))}`;
  const d1 = L.map(s => res[s.id].start).sort()[0], d2 = L.map(s => res[s.id].to).sort().pop(), fr = d => d.split('-').reverse().join('/');
  const P = await start('Proposition de programme - tous les PNT', `Du ${fr(d1)} au ${fr(d2)} - à valider puis à saisir dans AIMS`); let firstPage = true;
  const cell = (c, d) => {
    const a = c.acts.filter(x => x.day === d); if (a.length) return a.map(x => x.kind === 'FLT' ? `${x.flt}${x.dh ? ' MEP' : ''}\n${x.route.join('-')}\n${x.start.slice(11, 16)}-${x.end ? x.end.slice(11, 16) : ''}` : `${x.kind}\n${x.start.slice(11, 16)}-${x.end ? x.end.slice(11, 16) : ''}`).join('\n');
    const k = c.codes[d] || ''; return k === '>' || k === '/' ? '(suite)' : k.split(' ')[0];
  };
  for (const s of L) {
    const r = res[s.id], n = r.N - r.W, parts = Math.ceil(n / 16), size = Math.ceil(n / parts);
    if (!firstPage) { P.doc.addPage(); P.y = 16; } firstPage = false;
    for (let p = 0; p < parts; p++) {
      if (p) { P.doc.addPage(); P.y = 16; }
      const D = []; for (let d = r.W + p * size; d < Math.min(r.N, r.W + (p + 1) * size); d++) D.push(d); const dt = d => new Date(r.t0 + d * DAY), w = (P.W - 24 - 33) / D.length;
      head(P, `${s.long || s.name} - ${r.crews.length} pilotes - du ${fr(dt(D[0]).toISOString().slice(0, 10))} au ${fr(dt(D[D.length - 1]).toISOString().slice(0, 10))} (cases jaunes : modifiées)`);
      for (const rank of ['CP', 'FO']) { const C = r.crews.filter(c => c.rank === rank); if (!C.length) continue;
        P.doc.autoTable({ startY: P.y, margin: { left: 12, right: 12, top: 14, bottom: 12 }, theme: 'grid', rowPageBreak: 'avoid', head: [[rank === 'CP' ? 'CDB' : 'OPL', ...D.map(d => `${WD[dt(d).getUTCDay()]} ${two(dt(d).getUTCDate())}`)]],
          body: C.map(c => { const X = new Set(c.diff.map(x => x.d)); return [{ content: tx(`${c.name}\n${c.id} - ${hm(c.after.h)}`), styles: { fontSize: 6, fontStyle: 'bold' } }, ...D.map(d => { const t = cell(c.line, d), off = /^(RLH|OFF|ROFF|CONG|CA|CM|AVLB|EOS)?$/.test(t); return { content: tx(t), styles: { fillColor: X.has(d) ? [255, 236, 170] : off ? [240, 243, 240] : [255, 255, 255], textColor: off ? GREY : INK } }; })]; }),
          styles: { font: 'helvetica', fontSize: D.length > 12 ? 4.9 : 5.6, cellPadding: .7, halign: 'center', valign: 'middle', textColor: INK, lineColor: [205, 212, 218], lineWidth: .1, overflow: 'linebreak' }, headStyles: { fillColor: G, textColor: 255, fontSize: 6.5, fontStyle: 'bold' }, columnStyles: { 0: { cellWidth: 33, halign: 'left' }, ...Object.fromEntries(D.map((_, i) => [i + 1, { cellWidth: w }])) } });
        P.y = P.doc.lastAutoTable.finalY + 4; }
    }
    P.doc.addPage(); P.y = 16; head(P, `${s.long || s.name} - répartition depuis le ${fr(r.month)} (avant > après)`); const ar = (c, k, f = x => x) => `${f(c.before[k])} > ${f(c.after[k])}`;
    table(P, ['Matricule', 'Nom', 'Fonction', 'Heures de vol', 'Jours de service', 'Découchers', 'Vendredis et samedis', 'Réserves', 'Jours de repos et congés', 'Jours modifiés', 'Remarque'], r.crews.map(c => [c.id, c.name, RANK_FR[c.rank], ar(c, 'h', hm), ar(c, 'dd'), ar(c, 'n'), ar(c, 'we'), ar(c, 'sb'), ar(c, 'off'), c.diff.length || '-', [c.why ? { 'line training': 'en formation, inchangé', 'on leave': 'en congé, inchangé' }[c.why] || 'aucun vol au programme, inchangé' : '', ...c.after.viol.map(v => `A vérifier : ${({ 'Min rest': 'repos minimum', 'Max FDP': 'TSV maximum', 'Consecutive duty days': 'jours de service consécutifs', 'Friday off': 'vendredi de repos' })[v.rule] || v.rule}`)].filter(Boolean).join('\n')]));
    P.doc.addPage(); P.y = 16; head(P, `${s.long || s.name} - changements à saisir dans AIMS (${r.changed} jours, ${r.people} pilotes)`);
    table(P, ['Matricule', 'Nom', 'Date', 'Programme actuel', 'Nouveau programme'], r.crews.flatMap(c => c.diff.map(x => [c.id, c.name, fr(x.date), x.from, x.to])));
  }
  save(P, `Nouveau_programme_PNT_${L.length === 1 ? L[0].id + '_' : ''}${d1}_${d2}.pdf`);
}
