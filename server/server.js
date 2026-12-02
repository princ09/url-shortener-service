import http from 'node:http';
import { Shortener } from '../docs/shortener.js';
const port = process.env.PORT || 3000, base = process.env.BASE_URL || `http://localhost:${port}/`;
export const S = new Shortener({ baseUrl: base });
const send = (res, c, o, h = {}) => { res.writeHead(c, { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...h }); res.end(JSON.stringify(o)); };
export const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname.split('/').filter(Boolean);
  if (req.method === 'POST' && p.join('/') === 'v1/links') { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { const b = JSON.parse(d || '{}'); send(res, 201, S.create(b.url, { alias: b.alias, ttlMs: b.ttl_seconds ? b.ttl_seconds * 1000 : null, user: req.socket.remoteAddress })); } catch (e) { send(res, e.status || 400, { error: e.message }); } }); return; }
  if (req.method === 'GET' && p[0] === 'v1' && p[1] === 'links' && p[3] === 'stats') return send(res, 200, S.stats(p[2]));
  if (req.method === 'GET' && p[0] === 'health') return send(res, 200, { ok: true, cache: { hits: S.cache.hits, misses: S.cache.misses } });
  if (req.method === 'GET' && p.length === 1) { const r = S.resolve(p[0], { referrer: req.headers.referer || '-', country: req.headers['cf-ipcountry'] || '-' }); return r.status === 302 ? (res.writeHead(302, { location: r.location }), res.end()) : send(res, r.status, { error: r.status === 404 ? 'not found' : 'expired' }); }
  send(res, 404, { error: 'not found' });
});
if (process.argv[1].endsWith('server.js')) server.listen(port, () => console.log('shortener on :' + port));
