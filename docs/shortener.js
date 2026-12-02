// URL shortener core: collision-free base62 codes, LRU cache, token-bucket rate limit, click analytics.
const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const toBase62 = (n) => { n = BigInt(n); if (n === 0n) return '0'; let s = ''; while (n > 0n) { s = ALPHA[Number(n % 62n)] + s; n /= 62n; } return s; };
export const fromBase62 = (s) => [...s].reduce((a, c) => a * 62n + BigInt(ALPHA.indexOf(c)), 0n);
// Bijective scramble so sequential IDs do not give sequential codes (multiplicative permutation modulo 62^7, gcd(K,62)=1).
const M = 62n ** 7n, K = 2654435761n;
export const idToCode = (id) => toBase62((BigInt(id) * K) % M).padStart(7, '0');
export const codeToId = (code) => { const inv = modInv(K, M); return (fromBase62(code) * inv) % M; };
function modInv(a, m) { let [g, x] = [m, 0n], [r, y] = [a % m, 1n]; while (r) { const q = g / r;[g, r] = [r, g - q * r];[x, y] = [y, x - q * y]; } return ((x % m) + m) % m; }

export class LRU {
  constructor(cap = 1000) { this.cap = cap; this.m = new Map(); this.hits = 0; this.misses = 0; }
  get(k) { if (!this.m.has(k)) { this.misses++; return undefined; } const v = this.m.get(k); this.m.delete(k); this.m.set(k, v); this.hits++; return v; }
  set(k, v) { this.m.delete(k); this.m.set(k, v); if (this.m.size > this.cap) this.m.delete(this.m.keys().next().value); }
  delete(k) { this.m.delete(k); }
}
export class TokenBucket {
  constructor(rate, burst, now = () => Date.now()) { Object.assign(this, { rate, burst, now }); this.b = new Map(); }
  take(key) { const t = this.now(); let s = this.b.get(key) || { tokens: this.burst, last: t }; s.tokens = Math.min(this.burst, s.tokens + (t - s.last) / 1000 * this.rate); s.last = t; const ok = s.tokens >= 1; if (ok) s.tokens -= 1; this.b.set(key, s); return ok; }
}
export function validateUrl(u) { let x; try { x = new URL(u); } catch { throw new Error('invalid url'); } if (!['http:', 'https:'].includes(x.protocol)) throw new Error('only http(s) urls allowed'); if (u.length > 2048) throw new Error('url too long'); return x.toString(); }

export class Shortener {
  constructor({ cacheSize = 1000, now = () => Date.now(), baseUrl = 'https://sho.rt/' } = {}) {
    this.db = new Map(); this.alias = new Map(); this.seq = 1000; this.cache = new LRU(cacheSize); this.now = now; this.baseUrl = baseUrl; this.clicks = [];
    this.limiter = new TokenBucket(5, 10, now);
  }
  create(url, { alias = null, ttlMs = null, user = 'anon' } = {}) {
    if (!this.limiter.take('create:' + user)) { const e = new Error('rate limited'); e.status = 429; throw e; }
    url = validateUrl(url); let code;
    if (alias) { if (!/^[A-Za-z0-9_-]{3,32}$/.test(alias)) throw new Error('bad alias'); if (this.db.has(alias)) { const e = new Error('alias taken'); e.status = 409; throw e; } code = alias; }
    else { do { code = idToCode(++this.seq); } while (this.db.has(code)); }
    const rec = { code, url, created: this.now(), expires: ttlMs ? this.now() + ttlMs : null, user }; this.db.set(code, rec); this.cache.set(code, rec);
    return { code, short_url: this.baseUrl + code };
  }
  resolve(code, { referrer = '-', country = '-' } = {}) {
    let rec = this.cache.get(code), src = 'cache';
    if (!rec) { rec = this.db.get(code); src = 'db'; if (rec) this.cache.set(code, rec); }
    if (!rec) return { status: 404, src };
    if (rec.expires && rec.expires < this.now()) { this.cache.delete(code); return { status: 410, src }; }
    this.clicks.push({ code, t: this.now(), referrer, country });   // in production: async publish to Kafka
    return { status: 302, location: rec.url, src };
  }
  stats(code) { const c = this.clicks.filter(x => x.code === code), by = (k) => c.reduce((m, x) => (m[x[k]] = (m[x[k]] || 0) + 1, m), {}); return { code, clicks: c.length, referrers: by('referrer'), countries: by('country') }; }
}
