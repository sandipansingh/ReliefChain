/*
 * In-memory cache replacing Redis for hackathon simplicity.
 * TTL-aware Map implementation — no external dependencies required.
 */

const _cache = new Map();
const _ttls = new Map();

function cacheGet(key) {
  const expiry = _ttls.get(key);
  if (expiry !== undefined && Date.now() > expiry) {
    _cache.delete(key);
    _ttls.delete(key);
    return null;
  }
  return _cache.get(key) ?? null;
}

function cacheSet(key, value, ttlSeconds = 60) {
  _cache.set(key, value);
  _ttls.set(key, Date.now() + ttlSeconds * 1000);
}

function cacheDel(key) {
  _cache.delete(key);
  _ttls.delete(key);
}

export { cacheGet, cacheSet, cacheDel };
