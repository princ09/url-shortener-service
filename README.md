# URL Shortener Service

Short links with collision-free base62 codes, custom aliases, expiry, an LRU cache in front of the store, per-user rate limiting (token bucket) and click analytics. Design write-up: [system-design-notebook](https://github.com/princ09/system-design-notebook/blob/main/designs/01-url-shortener.md).

**Live demo:** https://princ09.github.io/url-shortener-service/ (in-browser engine by default; switch "Engine" to use the real server)
**Live API (Render free tier, cold start up to ~50 s, in-memory, shared by all visitors, resets on restart):** https://url-shortener-service-jdnc.onrender.com (`POST /v1/links`, `GET /:code` redirect, `GET /v1/links/:code/stats`, `GET /v1/links`)

## What is implemented (tested)
- Code generation: incrementing ID, scrambled with a multiplicative permutation modulo 62^7, then base62 (7 chars). No collision checks needed, codes are not guessable-sequential.
- `create` validates http(s) URLs, aliases (3 to 32 chars) and returns 409 on alias conflicts, 429 when rate limited.
- `resolve` goes cache first, then store; 404 for unknown, 410 for expired; records a click event.
- Stats per code: clicks by referrer and country.

## Run
```bash
npm test
npm start    # POST /v1/links {"url":"https://..."}, GET /:code (302), GET /v1/links/:code/stats
```

## Honest limits
Storage is in memory, so a restart loses links. In production: a sharded KV store or Postgres for `code -> url`, Redis for the cache, and a queue for click events. The permutation key is fixed in code; rotate it per deployment. No auth.
