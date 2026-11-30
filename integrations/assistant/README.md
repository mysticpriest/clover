# Clover assistant — AI activation

The website currently runs a clearly labeled local website guide; no network AI requests occur until an endpoint is configured. The guide answers service, pricing, fit and launch questions and links to existing pages and Calendly.

For genuine AI responses, deploy this Cloudflare Worker. GitHub Pages remains unchanged as the website host. No DNS changes or browser API keys are needed.

1. Create/sign into a Cloudflare account. Workers AI has a daily free allocation; review pricing and stay on Workers Free if you want to avoid usage charges. Free limits may stop AI requests.
2. With Node.js installed, open PowerShell in this repository's `integrations/assistant` directory.
3. Run `npx.cmd wrangler login`, then `npx.cmd wrangler deploy`. Approve login and the Workers AI binding. Check deployment output for your actual workers.dev URL.
4. Set `endpoint` in the repository root `chat-config.js` to the actual HTTPS Worker URL followed by `/chat`. Commit and deploy. Bump the config script version in index.html when changing it to avoid caching.
5. Test on https://cloverb2b.online: pricing, unusual question, follow-up, unavailable AI, reset, mobile and keyboard. Inspect Cloudflare usage and errors. No customer information should be used in tests.

The Worker limits request sizes, model output length and requests per IP (8/minute, per Cloudflare location). CORS allows only Clover's domain; this is not authentication and is not sufficient to prevent all abuse. Keep provider quota/billing limits in place; add Turnstile or stronger abuse prevention for higher traffic. The model's knowledge is the verified service information in worker.mjs; update it when pricing or services change. No conversation logs are explicitly written by this code. Provider processing/retention is subject to its settings and policies. Review privacy disclosures before enabling AI. No personal data collection, CRM, lead capture or human chat handoff is implemented; booking and fit links are available.

Docs:
https://developers.cloudflare.com/workers-ai/configuration/bindings/
https://developers.cloudflare.com/workers-ai/platform/pricing/
https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
