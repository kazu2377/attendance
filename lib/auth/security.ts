import "server-only";

import { getSupabaseServerClient } from "@/lib/supabase/server";

const DEFAULT_MAX_ATTEMPTS = 30;
const DEFAULT_WINDOW_SECONDS = 15 * 60;
const DEFAULT_BLOCK_SECONDS = 15 * 60;
const MINIMUM_IP_HASH_SECRET_LENGTH = 32;

type AuditEvent = {
  action:
    | "auth.login_failed"
    | "auth.login_rate_limited"
    | "auth.logout"
    | "authorization.denied";
  resourceType: string;
  actorUserId?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
};

type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
  shouldAudit: boolean;
};

function firstForwardedAddress(value: string | null) {
  const address = value?.split(",", 1)[0]?.trim().toLowerCase();
  if (!address) return "unknown";
  return address.slice(0, 128);
}

/**
 * Vercel overwrites its forwarding headers at the public edge. Outside Vercel,
 * forwarded headers are ignored unless the deployment operator explicitly
 * declares that a trusted reverse proxy is in front of the application.
 */
function getTrustedClientAddress(request: Request) {
  if (process.env.VERCEL === "1") {
    // Do not fall back to a generic forwarding header here. Keeping a missing
    // platform header in the shared "unknown" bucket fails closed and avoids a
    // future proxy configuration accidentally turning caller input into trust.
    return firstForwardedAddress(request.headers.get("x-vercel-forwarded-for"));
  }

  if (process.env.TRUST_PROXY_IP_HEADERS === "true") {
    return firstForwardedAddress(request.headers.get("x-forwarded-for"));
  }

  // The standard Request object has no peer socket address. A single local
  // bucket is safer than trusting a caller-controlled forwarding header.
  return "untrusted-direct-request";
}

function getIpHashSecret() {
  const secret = process.env.IP_HASH_SECRET;
  if (secret && secret.length >= MINIMUM_IP_HASH_SECRET_LENGTH) {
    return secret;
  }

  if (process.env.NODE_ENV !== "production") {
    return "attendance-local-development-only-ip-hash-secret";
  }

  throw new Error(
    `IP_HASH_SECRET must contain at least ${MINIMUM_IP_HASH_SECRET_LENGTH} characters.`,
  );
}

async function hmacSha256Hex(secret: string, value: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function getClientIpHash(request: Request) {
  return hmacSha256Hex(getIpHashSecret(), getTrustedClientAddress(request));
}

function boundedIntegerEnvironmentValue(
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value >= minimum && value <= maximum
    ? value
    : fallback;
}

/**
 * Consume one IP-wide login attempt in Supabase. The RPC locks the IP bucket,
 * so the limit remains effective across concurrent Vercel serverless instances.
 */
export async function consumeLoginRateLimit(
  request: Request,
): Promise<RateLimitResult> {
  const ipHash = await getClientIpHash(request);
  const maxAttempts = boundedIntegerEnvironmentValue(
    "LOGIN_RATE_LIMIT_MAX_ATTEMPTS",
    DEFAULT_MAX_ATTEMPTS,
    5,
    1_000,
  );
  const windowSeconds = boundedIntegerEnvironmentValue(
    "LOGIN_RATE_LIMIT_WINDOW_SECONDS",
    DEFAULT_WINDOW_SECONDS,
    60,
    86_400,
  );
  const blockSeconds = boundedIntegerEnvironmentValue(
    "LOGIN_RATE_LIMIT_BLOCK_SECONDS",
    DEFAULT_BLOCK_SECONDS,
    60,
    86_400,
  );

  const { data, error } = await getSupabaseServerClient().rpc(
    "consume_login_rate_limit",
    {
      p_ip_hash: ipHash,
      p_max_attempts: maxAttempts,
      p_window_seconds: windowSeconds,
      p_block_seconds: blockSeconds,
    },
  );

  if (error || !data || typeof data !== "object") {
    throw new Error("Login rate limiter is unavailable.");
  }

  const result = data as {
    allowed?: unknown;
    retry_after_seconds?: unknown;
    audit_event?: unknown;
  };
  return {
    allowed: result.allowed === true,
    retryAfterSeconds:
      typeof result.retry_after_seconds === "number" &&
      Number.isFinite(result.retry_after_seconds)
        ? Math.max(1, Math.ceil(result.retry_after_seconds))
        : blockSeconds,
    shouldAudit: result.audit_event === true,
  };
}

/**
 * Security-event auditing is deliberately best effort: an audit backend outage
 * must not disclose account state or prevent a user from clearing their cookie.
 */
export async function writeSecurityAudit(
  request: Request,
  event: AuditEvent,
) {
  let ipHash: string | null = null;
  try {
    ipHash = await getClientIpHash(request);
  } catch {
    // Keep the event even when production has not yet received its HMAC secret.
  }

  try {
    const { error } = await getSupabaseServerClient().from("audit_logs").insert({
      actor_user_id: event.actorUserId ?? null,
      action: event.action,
      resource_type: event.resourceType.slice(0, 100),
      resource_id: event.resourceId?.slice(0, 200) ?? null,
      metadata: event.metadata ?? {},
      ip_hash: ipHash,
    });
    if (error) {
      console.error("Security audit insert failed.", { code: error.code });
      return false;
    }
    return true;
  } catch {
    console.error("Security audit insert failed.");
    return false;
  }
}

export async function auditAuthorizationDenied(
  request: Request,
  resourceType: string,
  actorUserId?: string | null,
) {
  return writeSecurityAudit(request, {
    actorUserId,
    action: "authorization.denied",
    resourceType,
    metadata: { route: new URL(request.url).pathname },
  });
}
