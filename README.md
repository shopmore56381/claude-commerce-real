# CommercePilot — Claude + Shopify + Meta Ads starter

A responsive dashboard starter with server-side API routes. It is not a ready-to-publish SaaS or a live ad account. Real integrations require credentials, permissions, business setup, and testing.

## Run locally
1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env`.
3. Add the credentials you are authorized to use (see below).
4. Run `npm start` and open `http://localhost:3000`.

No npm packages are required.

## Integrations
- **Claude:** product-copy generation through Anthropic Messages API. Set `ANTHROPIC_API_KEY` and optionally `ANTHROPIC_MODEL`.
- **Shopify:** read-only product catalogue sync through Shopify Admin REST API. Create an app with only the product read permission needed, set `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_ADMIN_ACCESS_TOKEN`.
- **Meta Pixel:** set `META_PIXEL_ID` to enable browser pixel after adding a consent-management flow and required privacy disclosures. This starter currently reports configuration status only; it deliberately does not silently track visitors.
- **Meta Ads reporting:** read-only campaign list and last-7-day insights through Meta Graph API. Set a valid business-authorized `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID` (format `act_...`) and supported `META_GRAPH_VERSION`. Token needs the appropriate ads reporting permission and account access.

## Important security and launch notes
- Keep `.env` private. Never commit it, upload it to a public repository, or paste access tokens into browser JavaScript.
- Add `.env` to `.gitignore` before using Git.
- Use HTTPS, authentication, rate limits, CSRF protections, secure secret storage, and a privacy/consent system before public deployment.
- Meta app review/business verification and Shopify app permissions may be required. API versions and permission requirements change; check current official platform documentation before deployment.
- The dashboard is read-only for Meta campaigns. It does not create, edit, publish, pause, or pay for ads.
- A store owner or authorized adult administrator should manage business accounts, app approvals, billing and credentials.

## Included routes
- `GET /api/status`
- `GET /api/shopify/products`
- `POST /api/claude/product-copy`
- `GET /api/meta/campaigns`
- `GET /api/meta/insights`
