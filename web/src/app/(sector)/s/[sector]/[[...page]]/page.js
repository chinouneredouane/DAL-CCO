import { SECTORS } from '@/lib/config.js';
import View from './view.js';
export const dynamicParams = false;
export const generateStaticParams = () => SECTORS.flatMap(s => ['', 'crosscheck', 'roster', 'rosters', 'hours', 'rotations', 'alerts', 'training', 'audit', 'swaps', 'planning', 'import', 'settings', 'crew'].map(p => ({ sector: s.id.toLowerCase(), page: p ? [p] : [] })));
export default function Page({ params }) { return <View page={(params.page || [''])[0] || ''} />; }
