// Choisit automatiquement le mode démo ou le mode Supabase.
import { SUPABASE_URL, SUPABASE_ANON_KEY, R2_PUBLIC_URL, DEMO_SUR } from './config.js?v=100';

const enDemo = (DEMO_SUR || []).some((h) => location.hostname === h || location.hostname.endsWith(`.${h}`));
export const MODE = SUPABASE_URL && SUPABASE_ANON_KEY && !enDemo ? 'supabase' : 'demo';

let api = null;

export async function getApi() {
  if (api) return api;
  if (MODE === 'supabase') {
    const m = await import('./backend-supabase.js?v=100');
    api = await m.create(SUPABASE_URL, SUPABASE_ANON_KEY, { r2: R2_PUBLIC_URL || '' });
  } else {
    const m = await import('./backend-demo.js?v=100');
    api = m.create();
  }
  return api;
}
