'use client';
/* Lock screen in front of every page. It keeps people who pick up this device out of the app.
   It is not encryption: the site is static, so the check runs in the browser. Only a salted hash is stored here. */
import { useEffect, useRef, useState } from 'react';
const SALT = 'cf46a466d474c305aea2715b2ef36b16', HASH = 'a6f1519f3cddefca7c4129418734c4c4868586eae234dc4b96003d01b8c91ae7', KEY = 'dal.lock', HOURS = 12;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function derive(pw) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: Uint8Array.from(SALT.match(/../g), x => parseInt(x, 16)) }, k, 256)); }
const isOpen = () => { try { const o = JSON.parse(localStorage.getItem(KEY)); return !!o && o.h === HASH && o.until > Date.now(); } catch (e) { return false; } };
export function lockNow() { try { localStorage.removeItem(KEY); } catch (e) {} dispatchEvent(new Event('dal-lock')); }
const box = { minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: '#0c131d', color: '#e3eaf3' }, field = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', fontSize: 18, borderRadius: 8, border: '1px solid #33496a', background: '#182536', color: '#e3eaf3' };
export default function Lock({ children }) {
  const [st, setSt] = useState('wait'), [pw, setPw] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), bad = useRef(0);
  useEffect(() => { const chk = () => setSt(s => isOpen() ? 'open' : s === 'open' && document.visibilityState !== 'visible' ? s : 'shut'); chk(); const E = ['dal-lock', 'storage']; E.forEach(e => addEventListener(e, chk)); document.addEventListener('visibilitychange', chk); return () => { E.forEach(e => removeEventListener(e, chk)); document.removeEventListener('visibilitychange', chk); }; }, []);
  if (st === 'open') return children;
  if (st === 'wait') return <div style={box} />;
  const go = async e => {
    e.preventDefault(); if (busy || !pw) return; setBusy(true); setMsg('');
    try {
      if (await derive(pw.trim()) === HASH) { bad.current = 0; try { localStorage.setItem(KEY, JSON.stringify({ h: HASH, until: Date.now() + HOURS * 36e5 })); } catch (x) {} setPw(''); setSt('open'); }
      else { bad.current++; if (bad.current >= 3) await new Promise(r => setTimeout(r, Math.min(30, 2 ** (bad.current - 2)) * 1000)); setMsg('Wrong password. Try again.'); setPw(''); }
    } catch (x) { setMsg('This browser cannot check the password. Open the site with https.'); }
    setBusy(false);
  };
  return (<main style={box}><form onSubmit={go} style={{ width: 'min(330px,100%)', display: 'flex', flexDirection: 'column', gap: 14 }}>
    <div><h1 style={{ margin: 0, fontSize: 24 }}>DAL CCO</h1><p style={{ margin: '4px 0 0', color: '#9aacc4' }}>Crew control, Domestic Airlines</p></div>
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, color: '#9aacc4' }}>Password<input id="lockpw" type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={pw} onChange={e => setPw(e.target.value)} aria-describedby="lockmsg" style={field} /></label>
    <button type="submit" disabled={busy} style={{ padding: '12px 14px', fontSize: 16, fontWeight: 600, borderRadius: 8, border: 0, background: '#f4b73e', color: '#1a1405', cursor: 'pointer', opacity: busy ? .6 : 1 }}>{busy ? 'Checking' : 'Open'}</button>
    <p id="lockmsg" role="alert" style={{ margin: 0, minHeight: 22, color: '#ff8080' }}>{msg}</p>
  </form></main>);
}
