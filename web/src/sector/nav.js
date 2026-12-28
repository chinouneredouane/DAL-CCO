'use client';
/* Links inside a sector: "/alerts/" means the alerts of the sector being managed. */
import NextLink from 'next/link';
import { usePathname as up, useRouter as ur, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { SEC } from './current.js';
const pre = h => typeof h === 'string' && h.startsWith('/') ? `/s/${SEC.toLowerCase()}${h}` : h;
export const Link = ({ href, ...p }) => <NextLink href={pre(href)} {...p} />;
export const OutLink = NextLink;
export const usePathname = () => (up() || '/').replace(/^\/s\/[^/]+/, '') || '/';
export function useRouter() { const r = ur(); return useMemo(() => ({ ...r, push: h => r.push(pre(h)), replace: h => r.replace(pre(h)), refresh: () => r.refresh() }), [r]); }
export { useSearchParams };
