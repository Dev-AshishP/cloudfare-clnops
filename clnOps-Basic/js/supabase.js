/**
 * supabase.js — Supabase client factory.
 * Credentials stored in localStorage by admin during onboarding.
 * Run once in console:
 *   localStorage.setItem('clinic_sb_url', 'https://xxx.supabase.co')
 *   localStorage.setItem('clinic_sb_anon', 'your-anon-key')
 */

let _client = null;

function getClient() {
  return _client;
}

const FALLBACK_SUPABASE_URL = 'https://tphvaeektrrlqtjhurjx.supabase.co';
const FALLBACK_SUPABASE_ANON = 'sb_publishable_cVDdFnKs3cRqBcigJtYmiQ_VDFUsIMa';

async function waitForClient(maxTries = 10) {
  if (_client) return _client;

  const url = localStorage.getItem('clinic_sb_url') || FALLBACK_SUPABASE_URL;
  const key = localStorage.getItem('clinic_sb_anon') || FALLBACK_SUPABASE_ANON;

  if (!url || !key) {
    console.error('❌ No Supabase credentials in localStorage.');
    return null;
  }

  if (!window.supabase?.createClient) {
    // Wait for Supabase CDN to load
    let tries = 0;
    while (!window.supabase?.createClient && tries < maxTries) {
      await new Promise(r => setTimeout(r, 200));
      tries++;
    }
  }

  if (!window.supabase?.createClient) {
    console.error('❌ Supabase library not loaded');
    return null;
  }

  _client = window.supabase.createClient(url, key);
  console.log('✅ Supabase client ready');
  return _client;
}

window.getClient     = getClient;
window.waitForClient = waitForClient;

console.log('✅ supabase.js loaded');
