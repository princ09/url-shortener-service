import http from 'node:http';
import { Shortener } from '../docs/shortener.js';
const port = process.env.PORT || 3000, base = process.env.BASE_URL || (process.env.RENDER_EXTERNAL_URL ? process.env.RENDER_EXTERNAL_URL + '/' : `http://localhost:${port}/`);
export const S = new Shortener({ baseUrl: base });
const send = (res, c, o, h = {}) => { res.writeHead(c, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', ...h }); res.end(JSON.stringify(o)); };
export const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const p = new URL(req.url, 'http://x').pathname.split('/').filter(Boolean);
  const who = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
  if (req.method === 'POST' && p.join('/') === 'v1/links') { let d = ''; req.on('data', c => { d += c; if (d.length > 5000) req.destroy(); }); req.on('end', () => { try { if (S.db.size >= 5000) return send(res, 507, { error: 'public demo store is full' }); const b = JSON.parse(d || '{}'); send(res, 201, S.create(b.url, { alias: b.alias, ttlMs: b.ttl_seconds ? b.ttl_seconds * 1000 : null, user: who })); } catch (e) { send(res, e.status || 400, { error: e.message }); } }); return; }
  if (req.method === 'GET' && p.join('/') === 'v1/links') return send(res, 200, { base, links: [...S.db.values()].slice(-15).reverse().map(r => ({ code: r.code, url: r.url })) });
  if (req.method === 'GET' && p[0] === 'v1' && p[1] === 'links' && p[3] === 'stats') return send(res, 200, S.stats(p[2]));
  if (req.method === 'GET' && p[0] === 'health') return send(res, 200, { ok: true, cache: { hits: S.cache.hits, misses: S.cache.misses } });
  if (req.method === 'GET' && p.length === 1) { const r = S.resolve(p[0], { referrer: req.headers.referer || '-', country: req.headers['cf-ipcountry'] || '-' }); return r.status === 302 ? (res.writeHead(302, { location: r.location }), res.end()) : send(res, r.status, { error: r.status === 404 ? 'not found' : 'expired' }); }
  send(res, 404, { error: 'not found' });
});
if (process.argv[1].endsWith('server.js')) server.listen(port, () => console.log('shortener on :' + port));
