/* The sector being managed. Set by the sector layout before any page is drawn. */
import { SECTORS } from '../lib/config.js';
export let SEC = 'Q400';
export const setSector = id => { SEC = id; };
export const SECN = () => (SECTORS.find(s => s.id === SEC) || {}).name || SEC;
export const slug = id => id.toLowerCase();
export const fromSlug = s => (SECTORS.find(x => x.id.toLowerCase() === s) || {}).id || null;
