import { createClient } from "npm:@supabase/supabase-js@2.89.0";

const allowedOrigin = "https://krishansir.online";
const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

type RpcReservation = {
  reservation_id: string;
  reservation_state: string;
  reservation_expires_at: string;
  reused: boolean;
};

const reply = (status: number, body: Record<string, unknown>, origin: string | null) => {
  const headers = new Headers(corsHeaders);
  headers.set("Content-Type", "application/json");
  headers.set("Cache-Control", "no-store");
  if (origin === allowedOrigin) headers.set("Access-Control-Allow-Origin", allowedOrigin);
  return new Response(JSON.stringify(body), { status, headers });
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && origin !== allowedOrigin) return reply(403, { error: "Origin not allowed" }, null);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: {
    ...corsHeaders,
    ...(origin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
  } });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" }, origin);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return reply(401, { error: "Login required" }, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return reply(503, { error: "Storage control is not configured" }, origin);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return reply(401, { error: "Invalid session" }, origin);

  const { data: isAdmin, error: roleError } = await userClient.rpc("ksol_presentation_admin");
  if (roleError || isAdmin !== true) return reply(403, { error: "Admin only" }, origin);

  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return reply(415, { error: "JSON required" }, origin);
  }

  const rawBody = await req.text();
  if (rawBody.length > 4096) return reply(413, { error: "Request too large" }, origin);
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return reply(400, { error: "Invalid JSON" }, origin);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return reply(400, { error: "Invalid request" }, origin);
  }

  const body = parsed as Record<string, unknown>;
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "inventory") {
    if (Object.keys(body).some((key) => key !== "action")) return reply(400, { error: "Unexpected request fields" }, origin);
    const { data, error } = await adminClient.rpc("ksol_media_storage_inventory");
    if (error || !data || !Array.isArray(data.buckets)) return reply(503, { error: "Inventory unavailable" }, origin);
    return reply(200, { ok: true, inventory: data }, origin);
  }

  if (body.action === "status") {
    if (Object.keys(body).some((key) => key !== "action")) {
      return reply(400, { error: "Unexpected request fields" }, origin);
    }
    const { data, error } = await adminClient.rpc("ksol_media_get_connection_status");
    if (error || !Array.isArray(data)) {
      return reply(503, { error: "Connection status unavailable" }, origin);
    }
    const providers = (data as Array<Record<string, unknown>>).map((row) => ({
      provider: row.provider,
      connectionState: row.connection_state,
      connectionVerifiedAt: row.connection_verified_at,
      routeEnabled: row.route_enabled === true,
      usageSource: row.usage_source,
      observedAt: row.observed_at,
      billingWindowStart: row.billing_window_start,
      billingWindowEnd: row.billing_window_end,
      storageBytes: row.storage_bytes,
      classAOps: row.class_a_ops,
      classBOps: row.class_b_ops,
      registeredObjects: row.registered_objects,
      registeredBytes: row.registered_bytes,
      activeReservations: row.active_reservations,
      reservedBytes: row.reserved_bytes,
    }));
    return reply(200, { ok: true, providers, uploadUrlIssuanceAvailable: false }, origin);
  }

  if (body.action === "reserve-r2") {
    if (Object.keys(body).some((key) => !["action", "idempotencyKey", "byteSize"].includes(key))) {
      return reply(400, { error: "Unexpected request fields" }, origin);
    }
    if (typeof body.idempotencyKey !== "string" || !uuidPattern.test(body.idempotencyKey)) {
      return reply(400, { error: "Valid idempotencyKey required" }, origin);
    }
    if (typeof body.byteSize !== "number" || !Number.isSafeInteger(body.byteSize) ||
        body.byteSize <= 0 || body.byteSize > 8_000_000_000) {
      return reply(400, { error: "Invalid byteSize" }, origin);
    }

    const { data, error } = await adminClient.rpc("ksol_media_reserve_r2_upload", {
      p_idempotency_key: body.idempotencyKey,
      p_reserved_bytes: body.byteSize,
    });
    if (error) {
      const status = error.code === "22023" ? 400
        : error.code === "55000" || error.code === "P0001" ? 409
        : 503;
      return reply(status, { error: "R2 reservation unavailable", code: "RESERVATION_BLOCKED" }, origin);
    }
    const reservation = (Array.isArray(data) ? data[0] : data) as RpcReservation | null;
    if (!reservation) return reply(503, { error: "Reservation response unavailable" }, origin);
    if (reservation.reservation_state !== "reserved") {
      return reply(409, {
        error: "Reservation is no longer active",
        reservationId: reservation.reservation_id,
        state: reservation.reservation_state,
      }, origin);
    }
    return reply(200, {
      ok: true,
      reservationId: reservation.reservation_id,
      state: reservation.reservation_state,
      expiresAt: reservation.reservation_expires_at,
      reused: reservation.reused,
      uploadUrlIssued: false,
      providerConnected: false,
    }, origin);
  }

  if (body.action === "release-r2") {
    if (Object.keys(body).some((key) => !["action", "reservationId"].includes(key))) {
      return reply(400, { error: "Unexpected request fields" }, origin);
    }
    if (typeof body.reservationId !== "string" || !uuidPattern.test(body.reservationId)) {
      return reply(400, { error: "Valid reservationId required" }, origin);
    }
    const { data, error } = await adminClient.rpc("ksol_media_release_upload_reservation", {
      p_reservation_id: body.reservationId,
    });
    if (error) {
      const status = error.code === "22023" ? 404 : 503;
      return reply(status, { error: "Reservation release unavailable" }, origin);
    }
    const released = (Array.isArray(data) ? data[0] : data) as {
      reservation_state: string;
      reservation_expires_at: string;
    } | null;
    if (!released) return reply(503, { error: "Release response unavailable" }, origin);
    if (released.reservation_state !== "released") {
      return reply(409, { error: "Reservation cannot be released", state: released.reservation_state }, origin);
    }
    return reply(200, {
      ok: true,
      state: released.reservation_state,
      expiresAt: released.reservation_expires_at,
    }, origin);
  }

  return reply(400, { error: "Unsupported action" }, origin);
});
