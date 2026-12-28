/* Browser: turn any file or pasted text into parsed documents. Nothing leaves the device. */
import { linesOf, kindOf, parseSheet, parseTQA, rowsOfText } from './docs.js';
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';

async function pdfPages(file) {
  const pdfjs = await import('pdfjs-dist/build/pdf');
  pdfjs.GlobalWorkerOptions.workerSrc = `${BASE}/pdf.worker.min.js`;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), v = p.getViewport({ scale: 1 }), t = await p.getTextContent();
    pages.push({ width: v.width, height: v.height, items: t.items.map(x => ({ str: x.str, x: x.transform[4], y: x.transform[5], w: x.width })) });
  }
  return pages;
}
/* Word file: paragraphs as text, tables as rows of cells */
async function docx(file) {
  const { unzipSync, strFromU8 } = await import('fflate');
  const z = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: f => f.name === 'word/document.xml' });
  const x = new DOMParser().parseFromString(strFromU8(z['word/document.xml']), 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main', txt = n => [...n.getElementsByTagNameNS(W, 't')].map(t => t.textContent).join('');
  const rows = [...x.getElementsByTagNameNS(W, 'tr')].map(tr => [...tr.children].filter(c => c.localName === 'tc').map(txt));
  return { rows, text: [...x.getElementsByTagNameNS(W, 'p')].map(txt).filter(Boolean).join('\n') };
}
export function readText(text) {
  const k = kindOf(text);
  if (k === 'sheet') return parseSheet(text);
  if (k === 'tqa') return parseTQA(rowsOfText(text), text);
  return { kind: 'text', text };
}
export async function readFile(file) {
  const n = file.name.toLowerCase();
  if (/\.docx$/.test(n)) { const d = await docx(file); if (/TRAITEMENT|PREVU|REMPLACEMENT/i.test(d.text)) return parseTQA(d.rows, d.text); const t = d.rows.length ? d.rows.map(r => r.join('\t')).join('\n') : d.text; return readText(d.text + '\n' + t); }
  if (/\.doc$/.test(n)) throw new Error('Old .doc format: save it as .docx, or copy the table and paste it.');
  if (/\.json$/.test(n)) return { kind: 'json', data: JSON.parse(await file.text()) };
  if (/\.pdf$/.test(n) || file.type === 'application/pdf') {
    const pages = await pdfPages(file), text = pages.map(p => linesOf(p).join('\n')).join('\n');
    if (!text.trim()) throw new Error('This PDF is a picture: it holds no text. Ask for the PDF exported by AIMS, or paste the text.');
    if (/Crew\s+Schedule/i.test(text) || kindOf(text) === 'month') { const { AIMSParser } = await import('@/sector/lib/parser.js'); return { kind: 'month', roster: AIMSParser.parse(pages, { source: file.name }) }; }
    return readText(text);
  }
  return readText(await file.text());
}
