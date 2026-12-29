import './sector.css';
import Lock from '@/components/Lock';
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const metadata = { title: 'DAL CCO · Sector', description: 'One Domestic Airlines sector: programme, roster, alerts, hours, training, audit and swaps', manifest: `${BASE}/manifest.webmanifest`, icons: { icon: `${BASE}/icons/icon-192.png`, apple: `${BASE}/icons/apple-touch-icon.png` }, appleWebApp: { capable: true, title: 'DAL CCO' } };
export const viewport = { themeColor: '#3E8B2F', width: 'device-width', initialScale: 1 };
export default function SectorRoot({ children }) { return <html lang="en"><body><Lock>{children}</Lock></body></html>; }
