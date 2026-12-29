'use client';
/* Weather reports: NOAA copy made by GitHub (METAR + TAF), completed by the live METAR relay of VATSIM. The last reports stay readable offline. */
import { useEffect, useState } from 'react';
import { ICAO, readMetar } from '@/lib/wx.js';
const RAW = 'https://raw.githubusercontent.com/chinouneredouane/DAL-CCO/weather/weather.json', LIVE = 'https://metar.vatsim.net/';
const EMPTY = { m: {}, t: {}, p: {}, at: null }; let cur = null, busy = null, last = 0; const subs = new Set();
const get = (u, ms = 15000) => fetch(u, { signal: AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined, cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r; });
export function refreshWx() {
  if (busy) return busy; last = Date.now();
  busy = Promise.allSettled([get(RAW).then(r => r.json()), get(LIVE + Object.values(ICAO).join(',')).then(r => r.text())]).then(([a, b]) => {
    const o = structuredClone(cur || EMPTY), now = Date.now(), put = (k, raw) => { const n = readMetar(raw, now), p = readMetar(o.m[k], now); if (n && (!p || n.t >= p.t)) o.m[k] = raw; };
    if (a.status === 'fulfilled') { for (const k in a.value.m) put(k, a.value.m[k]); Object.assign(o.t, a.value.t); Object.assign(o.p, a.value.p); o.tafAt = a.value.at; }
    if (b.status === 'fulfilled') for (const l of b.value.split('\n')) { const k = l.trim().slice(0, 4); if (/^[A-Z]{4}$/.test(k)) put(k, l.trim()); }
    o.ok = a.status === 'fulfilled' || b.status === 'fulfilled'; if (o.ok) o.at = new Date().toISOString();
    cur = o; try { localStorage.setItem('dal.wx', JSON.stringify(o)); } catch (e) {} subs.forEach(f => f(o));
  }).finally(() => { busy = null; });
  return busy;
}
export default function useWx() {
  const [wx, set] = useState(cur || EMPTY);
  useEffect(() => {
    if (!cur) { try { cur = JSON.parse(localStorage.getItem('dal.wx')) || null; } catch (e) {} if (cur) set(cur); }
    subs.add(set); const tick = () => { if (Date.now() - last > 5 * 6e4 && document.visibilityState === 'visible') refreshWx(); }; tick();
    const t = setInterval(tick, 30000); document.addEventListener('visibilitychange', tick); addEventListener('online', tick);
    return () => { subs.delete(set); clearInterval(t); document.removeEventListener('visibilitychange', tick); removeEventListener('online', tick); };
  }, []);
  return wx;
}
