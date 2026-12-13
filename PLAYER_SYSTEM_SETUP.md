# GRP Player System setup

## Required provider setup

1. In Supabase Authentication > Sign In / Providers, enable Discord and enter the Discord application's client ID and client secret.
2. In Discord Developer Portal, add this OAuth redirect URI to the Discord application:
   \`https://vlskzejpxxfocgwpphaj.supabase.co/auth/v1/callback\`
3. In Supabase Authentication > URL Configuration, set the Site URL to:\n   `https://botsystudios.github.io/GRP---Global-Roleplay/`\n\n   Add these URLs to the redirect allowlist:
   - \`https://botsystudios.github.io/GRP---Global-Roleplay/player.html\`
   - \`https://botsystudios.github.io/GRP---Global-Roleplay/reports.html\`

## Roblox identity verification

Register a Roblox OAuth application through the Roblox Creator Dashboard. The Roblox app's registered redirect URI must be exactly:

\`https://vlskzejpxxfocgwpphaj.supabase.co/functions/v1/grp-player?action=roblox_callback\`

Enable the \`openid\` and \`profile\` scopes. Use the authorization-code flow with PKCE. Roblox currently documents OAuth as a beta feature and requires the app publisher to meet Roblox's account verification requirements. The GRP project owner must complete the normal Roblox registration requirements; do not attempt to bypass them.

Add these values under Supabase Edge Functions > Secrets. Never place the client secret in GitHub or browser JavaScript.

- \`ROBLOX_CLIENT_ID\`
- \`ROBLOX_CLIENT_SECRET\`
- \`ROBLOX_REDIRECT_URI\` (the exact callback URI above)
- \`GRP_PLAYER_PAGE_URL\` (optional; defaults to the published player.html URL)

## Report tracking

The existing public report form remains available. If a player signs in with Discord before submitting, \`grp-support\` verifies the Supabase session server-side and associates the submission with that account. Guest submissions continue to reach staff but cannot be attached to a player later without a verified ownership process.

Player report queries deliberately omit staff notes. The database grants authenticated players column-level read access only to the public tracker fields, plus row-level ownership restrictions.

## Deployment notes

- \`grp-player\` handles player profile retrieval and Roblox OAuth.
- \`grp-support\` retains the existing Discord bot actions and report queue, and now attaches the authenticated Supabase user ID when a Discord session is present.
- Do not enable direct client INSERT or UPDATE access on either player or submission tables.
