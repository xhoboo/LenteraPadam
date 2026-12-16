// Pintu masuk di Vercel: /api/create, /api/join, /api/act, /api/state, dan /api/cek.
import { handle } from '../lib/api.js';
import { supabaseStore } from '../lib/store-supabase.js';

const store = supabaseStore();
export const GET = req => handle(req, store);
export const POST = req => handle(req, store);
