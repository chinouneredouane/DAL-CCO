// node tests/dump-sheet.mjs file.pdf : read a real duty sheet from the command line
import { readFileSync } from 'fs';
import pdfjs from 'pdfjs-dist/legacy/build/pdf.js';
import { linesOf, parseSheet } from '../src/lib/docs.js';
export async function pdfText(f) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(f)) }).promise; let out = [];
  for (let i = 1; i <= doc.numPages; i++) { const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), t = await p.getTextContent(); out.push(...linesOf({ height: v.height, items: t.items.map(x => ({ str: x.str, x: x.transform[4], y: x.transform[5], w: x.width })) })); }
  return out.join('\n');
}
if (process.argv[1].endsWith('dump-sheet.mjs')) {
  const S = parseSheet(await pdfText(process.argv[2]));
  const z = t => t ? new Date(t).toISOString().slice(8, 16) : '-';
  for (const b of S.blocks) { console.log(b.kind, b.kind === 'FLT' ? b.legs.map(l => `${l.flt}${l.dh ? '*' : ''} ${l.dep}-${l.arr} ${z(l.std)}/${z(l.sta)} ${l.reg}`).join(' | ') : `${b.sT}-${b.eT}`); for (const c of b.crew) console.log('    ', c.rank, c.mark, c.id, c.name, z(c.rep), z(c.rel), c.phones.join('/'), JSON.stringify(c.next && [c.next.code, z(c.next.rep), z(c.next.rel), c.next.route.join('-')])); }
  console.log(S.date, S.issued, S.stats, 'unread', S.unread);
}
