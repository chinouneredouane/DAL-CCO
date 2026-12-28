import { AppProvider } from '@/sector/components/AppContext.js';
import Shell from '@/sector/components/Shell.js';
import { fromSlug } from '@/sector/current.js';
export default function L({ children, params }) { const id = fromSlug(params.sector); return <AppProvider key={id} sector={id}><Shell>{children}</Shell></AppProvider>; }
