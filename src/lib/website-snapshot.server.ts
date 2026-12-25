import { checkAdminAuthServer } from "./admin-auth.server";

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower === "0.0.0.0" ||
    lower === "::1"
  ) {
    return true;
  }
  if (/^127\./.test(lower) || /^10\./.test(lower) || /^192\.168\./.test(lower)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(lower) || /^169\.254\./.test(lower)) {
    return true;
  }
  return false;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function fetchWebsiteSnapshotServer(
  rawUrl: string,
): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  const { authenticated } = await checkAdminAuthServer();
  if (!authenticated) {
    return { ok: false, error: "Admin session expired. Please unlock again." };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "Enter a website URL first." };
  }

  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, error: "Invalid website URL." };
  }

  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || isDisallowedHostname(parsed.hostname)) {
    return { ok: false, error: "Unsupported website URL." };
  }

  try {
    const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(parsed.toString())}&screenshot=true&meta=false&viewport.width=1280&viewport.height=800`;
    const metaRes = await fetch(apiUrl);
    if (!metaRes.ok) {
      return { ok: false, error: `Screenshot service returned ${metaRes.status}.` };
    }
    const metaJson = (await metaRes.json()) as {
      status?: string;
      data?: { screenshot?: { url?: string } };
    };
    const shotUrl = metaJson?.data?.screenshot?.url;
    if (metaJson?.status !== "success" || !shotUrl) {
      return { ok: false, error: `Could not capture snapshot for ${parsed.hostname}.` };
    }

    const imgRes = await fetch(shotUrl);
    if (!imgRes.ok) {
      return { ok: false, error: "Failed to download captured screenshot." };
    }
    const contentType = imgRes.headers.get("content-type") || "image/png";
    const buffer = await imgRes.arrayBuffer();
    const base64 = arrayBufferToBase64(buffer);
    return { ok: true, dataUrl: `data:${contentType};base64,${base64}` };
  } catch {
    return { ok: false, error: `Could not reach ${parsed.hostname}.` };
  }
}
