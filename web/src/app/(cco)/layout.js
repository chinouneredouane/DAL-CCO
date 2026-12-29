import './globals.css';
import { AppProvider } from '@/components/AppContext';
import Lock from '@/components/Lock';
import Shell from '@/components/Shell';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const metadata = {
  title: 'DAL CCO · Domestic Airlines',
  description: 'Flights, pilots and cabin crew of every Domestic Airlines sector on one dashboard',
  manifest: `${BASE}/manifest.webmanifest`,
  icons: { icon: `${BASE}/icons/icon-192.png`, apple: `${BASE}/icons/apple-touch-icon.png` },
  appleWebApp: { capable: true, title: 'DAL CCO' }
};
export const viewport = { themeColor: '#3E8B2F', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Lock><AppProvider><Shell>{children}</Shell></AppProvider></Lock>
      </body>
    </html>
  );
}
