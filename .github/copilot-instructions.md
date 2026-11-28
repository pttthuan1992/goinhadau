# Pull-request review priorities

- Preserve exact VND calculations, decimal database strings, invoice transactions,
  request-id retry deduplication, and commission/tip balance rules.
- Verify authentication on staff APIs. Public booking submission must validate
  input and must never expose other customers' information.
- Surface API/database failures; do not convert failed writes into success.
- Production deploys use `backend/wrangler.production.json` and the fetch-only
  `backend/workerFetch.js`. Do not introduce startup migrations, imports, resets,
  R2 bindings, scheduled handlers, or changes to custom domains in this path.
- Preserve the separation between the public commercial page and authenticated
  staff pages, accessible controls, and SEO prerendered asset URLs.
- Reuse existing helpers and dependencies. Focus on actionable correctness bugs
  and unnecessary complexity, not speculative abstractions or style churn.
- CI must test frontend/backend and build the prerendered site before deployment.
  Pull-request jobs must not receive production deployment or TiDB credentials.
