import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const BOT_TOKEN = Deno.env.get("GRP_SUPPORT_API_TOKEN") ?? "";
const ALLOWED_ORIGIN = "https://botsystudios.github.io";

const json = (body: unknown, status = 200, origin?: string | null) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    ...(origin === ALLOWED_ORIGIN ? {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Vary": "Origin",
    } : {}),
  },
});

async function db(path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      "apikey": SERVICE_KEY,
      "Authorization": `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}

async function sha256(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const cors = {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "content-type, x-grp-bot-token, authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
  if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed." }, 403, origin);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON." }, 400, origin); }

  const action = typeof body.action === "string" ? body.action : "submit";

  let authenticatedUserId: string | null = null;
  const authorization = req.headers.get("authorization");
  if (authorization) {
    if (!authorization.startsWith("Bearer ") || !ANON_KEY) return json({ error: "Invalid sign-in session." }, 401, origin);
    const authCheck = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: authorization } });
    if (!authCheck.ok) return json({ error: "Your Discord session has expired. Please sign in again." }, 401, origin);
    const authUser = await authCheck.json();
    const providers = authUser?.app_metadata?.providers ?? [];
    const isDiscord = authUser?.app_metadata?.provider === "discord" || (Array.isArray(providers) && providers.includes("discord"));
    if (!authUser?.id || !isDiscord) return json({ error: "Please use Discord sign-in to track GRP reports." }, 403, origin);
    authenticatedUserId = authUser.id;
  }

  if (action !== "submit") {
    if (req.headers.get("x-grp-bot-token") !== BOT_TOKEN) {
      return json({ error: "Unauthorized." }, 401, origin);
    }

    if (action === "next") {
      const response = await db("rpc/claim_next_grp_support_submission", {
        method: "POST",
        body: "{}",
      });
      const data = await response.json();
      return json(response.ok ? { submissions: data } : { error: "Could not claim the next submission." }, response.ok ? 200 : 500, origin);
    }

    if (action === "mark_notified") {
      const id = typeof body.id === "string" ? body.id : "";
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid submission ID." }, 400, origin);
      const response = await db(`grp_submissions?id=eq.${encodeURIComponent(id)}&notified_at=is.null`, {
        method: "PATCH",
        headers: { "Prefer": "return=representation" },
        body: JSON.stringify({
          notified_at: new Date().toISOString(),
          notification_claimed_at: null,
          updated_at: new Date().toISOString(),
        }),
      });
      const data = await response.json();
      return json(response.ok ? { updated: data.length > 0 } : { error: "Database request failed." }, response.ok ? 200 : 500, origin);
    }

    if (action === "update") {
      const id = typeof body.id === "string" ? body.id : "";
      const status = typeof body.status === "string" ? body.status : "";
      const staffNotes = typeof body.staff_notes === "string" ? body.staff_notes.trim().slice(0, 1000) : null;
      if (!/^[0-9a-f-]{36}$/i.test(id) || !["pending", "reviewing", "accepted", "rejected", "closed"].includes(status)) {
        return json({ error: "Invalid ID or status." }, 400, origin);
      }
      const patch: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
      if (staffNotes !== null) patch.staff_notes = staffNotes;
      const response = await db(`grp_submissions?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Prefer": "return=representation" },
        body: JSON.stringify(patch),
      });
      const data = await response.json();
      return json(response.ok ? { updated: data.length > 0, submission: data[0] ?? null } : { error: "Database request failed." }, response.ok ? 200 : 500, origin);
    }

    return json({ error: "Unknown action." }, 400, origin);
  }

  const type = typeof body.submission_type === "string" ? body.submission_type : "";
  const roblox = typeof body.roblox_username === "string" ? body.roblox_username.trim() : "";
  const discord = typeof body.discord_username === "string" ? body.discord_username.trim() : "";
  const details = typeof body.details === "string" ? body.details.trim() : "";
  const evidence = typeof body.evidence_url === "string" ? body.evidence_url.trim() : "";

  if (!["report", "appeal"].includes(type)) return json({ error: "Choose report or appeal." }, 400, origin);
  if (roblox.length < 2 || roblox.length > 32) return json({ error: "Roblox username must be 2–32 characters." }, 400, origin);
  if (discord.length < 2 || discord.length > 80) return json({ error: "Discord username must be 2–80 characters." }, 400, origin);
  if (details.length < 20 || details.length > 3000) return json({ error: "Details must be 20–3000 characters." }, 400, origin);
  if (evidence && (evidence.length > 400 || !/^https:\/\//i.test(evidence))) return json({ error: "Evidence must be a valid HTTPS link." }, 400, origin);

  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipHash = await sha256(forwarded + ":grp-public-form");
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const rate = await db(`grp_submissions?ip_hash=eq.${ipHash}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=3`);
  if (!rate.ok) return json({ error: "Could not verify submission limit. Please try again later." }, 503, origin);
  const recent = await rate.json();
  if (Array.isArray(recent) && recent.length >= 3) return json({ error: "Please wait before sending another submission." }, 429, origin);

  const response = await db("grp_submissions", {
    method: "POST",
    headers: { "Prefer": "return=representation" },
    body: JSON.stringify({
      submission_type: type,
      roblox_username: roblox,
      discord_username: discord,
      details,
      evidence_url: evidence || null,
      ip_hash: ipHash,
      user_id: authenticatedUserId,
    }),
  });
  const data = await response.json();
  if (!response.ok) return json({ error: "Your submission could not be saved. Please try again later." }, 500, origin);
  return json({ success: true, message: "Your submission has been received.", reference: data[0]?.public_reference }, 200, origin);
});
