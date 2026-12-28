'use client';
import dynamic from 'next/dynamic';
import { Suspense } from 'react';
const P = {
  '': dynamic(() => import('@/sector/pages/dashboard.js')), crosscheck: dynamic(() => import('@/sector/pages/crosscheck.js')), roster: dynamic(() => import('@/sector/pages/roster.js')), rosters: dynamic(() => import('@/sector/pages/rosters.js')), hours: dynamic(() => import('@/sector/pages/hours.js')), rotations: dynamic(() => import('@/sector/pages/rotations.js')), alerts: dynamic(() => import('@/sector/pages/alerts.js')),
  training: dynamic(() => import('@/sector/pages/training.js')), audit: dynamic(() => import('@/sector/pages/audit.js')), swaps: dynamic(() => import('@/sector/pages/swaps.js')), planning: dynamic(() => import('@/sector/pages/planning.js')), import: dynamic(() => import('@/sector/pages/import.js')), settings: dynamic(() => import('@/sector/pages/settings.js')), crew: dynamic(() => import('@/sector/pages/crew.js'))
};
export default function View({ page }) { const C = P[page] || P['']; return <Suspense><C /></Suspense>; }
