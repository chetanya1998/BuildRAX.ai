# Distribution release

## Staging setup

1. Apply all repository Supabase migrations through `202611290017_distribution_controls.sql` to staging. Run `npm run db:test` against an isolated Supabase stack.
2. Set the Supabase project URL, publishable key, service-role key, and the existing worker and signature secrets in the target environment. Generate separate signing secrets of at least 32 characters. Keep service-role and provider credentials server-side.
3. Set the Supabase Site URL and exact allowed callback URLs for each environment. Enable Google and GitHub only after configuring their provider credentials and redirect URLs. For email links, configure custom SMTP and confirmation, disable email link rewriting, and verify both signup and returning-user sign-in using a real inbox. Use the same Turnstile site and secret in the app and Supabase Bot and Abuse Protection settings.
4. Set `OPENAI_API_KEY` and the model. Start with `AI_PROVIDER_ENABLED=false` and turn it on in staging after applying the migration. `AI_MAX_DAILY_PROVIDER_CALLS` defaults to 200 reserved provider calls per UTC day. Each new synthesis reserves two calls for the initial request and its optional repair. Confirm both the app budget and the provider project’s usage limits.
5. Set `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` to a PostHog project token and set `NEXT_PUBLIC_POSTHOG_REGION` to `us` or `eu`. Redeploy after changing public environment variables. Confirm that consent is off by default and that the selected PostHog project receives a test journey only after opt-in. BuildRAX sends events and route categories with a tab-scoped identifier. It does not send prompt contents, account IDs, or raw URLs.

## Plans and usage

Free accounts receive 10 live AI generations per UTC calendar month and active Pro accounts receive 100. A new admitted generation uses one plan credit even when synthesis hits the account’s 15-minute cache. Guests can use templates, edit local drafts, and generate deterministic drafts. The synchronous generation endpoint is closed in production and the queued path enforces admission.

Pro is an operator-activated launch tier. Set `NEXT_PUBLIC_PRO_MONTHLY_PRICE` to the approved price display before publishing. The default display is $19 per month. After confirming access, a trusted operator can add or change a row in `public.account_entitlements` using the user’s Supabase account UUID, the `pro` plan, and an expiry timestamp. Remove or expire the row to return a user to Free. Browser roles cannot modify entitlements. The pricing CTA requests access by email.

## Release checks

- Run `npm run release:check`, `npm run db:test`, and the desktop and mobile browser suites. Load-test concurrent admissions, provider outages, and quota boundaries in staging before enabling live AI on a public deploy.
- Verify real signup, sign-in, sign-out, and draft recovery on the hosted staging domain. Check that an unverified or signed-out request cannot start paid work.
- Create a sample canvas and download its MCP export. Register it independently in Claude Code, Codex, Antigravity, and OpenCode, then call `get_architecture` with `brief`, `architecture`, and `notes`. The file needs a supported Node.js runtime and holds an unencrypted copy of the exported version. Download a new export when the canvas changes.
- Check PostHog event ingestion and verify production access and quotas with a Free account and a Pro account. Exercise budget exhaustion and turn the provider kill switch off to confirm that guests and templates still work.
