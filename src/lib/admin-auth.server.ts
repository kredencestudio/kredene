import { deleteCookie, getCookie, getRequestProtocol, setCookie } from "@tanstack/react-start/server";

const COOKIE_NAME = "kredence_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function readServerEnv(key: string): string {
  const runtimeEnv = (globalThis as Record<string, unknown>)["__kredenceRuntimeEnv"];
  if (runtimeEnv && typeof runtimeEnv === "object") {
    const val = (runtimeEnv as Record<string, unknown>)[key];
    if (typeof val === "string" && val.length > 0) {
      return val;
    }
  }
  if (typeof process !== "undefined" && process.env) {
    const val = process.env[key];
    if (typeof val === "string" && val.length > 0) {
      return val;
    }
  }
  return "";
}

function getExpectedPassword(): string {
  return readServerEnv("ADMIN_PASSWORD") || "170206";
}

function getSessionSecret(password: string): string {
  return readServerEnv("ADMIN_SESSION_SECRET") || `kredence-session:${password}`;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(digest);
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function signValue(payload: string, secret: string): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return new Uint8Array(sig);
}

async function createSessionToken(secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = String(exp);
  const sig = await signValue(payload, secret);
  return `${payload}.${toBase64Url(sig)}`;
}

async function verifySessionToken(token: string | undefined, secret: string): Promise<boolean> {
  if (!token) return false;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return false;
  const payload = token.slice(0, dotIdx);
  const sigPart = token.slice(dotIdx + 1);
  const exp = Number(payload);
  if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  const actualSig = fromBase64Url(sigPart);
  if (!actualSig) return false;
  const expectedSig = await signValue(payload, secret);
  return timingSafeEqualBytes(actualSig, expectedSig);
}

export async function checkAdminAuthServer(): Promise<{
  authenticated: boolean;
  configured: boolean;
}> {
  const expectedPassword = getExpectedPassword();
  if (!expectedPassword) {
    return { authenticated: false, configured: false };
  }
  const token = getCookie(COOKIE_NAME);
  const authenticated = await verifySessionToken(token, getSessionSecret(expectedPassword));
  return { authenticated, configured: true };
}

export async function loginAdminServer(
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  const expectedPassword = getExpectedPassword();
  if (!expectedPassword) {
    return {
      ok: false,
      error: "Admin password is not configured. Set ADMIN_PASSWORD in your environment.",
    };
  }

  const [providedHash, expectedHash] = await Promise.all([
    sha256Bytes(password),
    sha256Bytes(expectedPassword),
  ]);

  if (!timingSafeEqualBytes(providedHash, expectedHash)) {
    return { ok: false, error: "Incorrect password." };
  }

  const token = await createSessionToken(getSessionSecret(expectedPassword));
  const isHttps = getRequestProtocol() === "https";
  setCookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: isHttps,
  });

  return { ok: true };
}

export async function logoutAdminServer(): Promise<{ ok: boolean }> {
  deleteCookie(COOKIE_NAME, { path: "/" });
  return { ok: true };
}
