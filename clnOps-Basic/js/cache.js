/**
 * cache.js — Simple in-memory + localStorage cache
 * ONE place for all caching. Import this before any API file.
 */

const _cache = {};

function cacheSet(key, data, ttlMs) {
  _cache[key] = { data, expires: Date.now() + (ttlMs || 60000) };
}

function cacheGet(key) {
  const entry = _cache[key];
  if (!entry) return null;
  if (Date.now() > entry.expires) { delete _cache[key]; return null; }
  return entry.data;
}

function cacheClear(key) {
  if (key) { delete _cache[key]; }
  else { Object.keys(_cache).forEach(k => delete _cache[k]); }
}

async function fetchWithCache(key, ttlMs, fetcher) {
  const cached = cacheGet(key);
  if (cached !== null) return cached;
  const data = await fetcher();
  cacheSet(key, data, ttlMs);
  return data;
}

window.cacheSet       = cacheSet;
window.cacheGet       = cacheGet;
window.cacheClear     = cacheClear;
window.fetchWithCache = fetchWithCache;

console.log('✅ cache.js loaded');
