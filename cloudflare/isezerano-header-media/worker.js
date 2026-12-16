export default {
  async fetch(request, env, ctx) {
    return handleHeaderMediaRequest(request, env, ctx);
  }
};

const DEFAULT_PROJECT_ID = 'isezerano-news';
const DEFAULT_ADMIN_EMAIL = 'twizerefelix90@gmail.com';
const GOOGLE_SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const HEADER_KEY_REGEX = /^hdr_bg_[a-zA-Z0-9_-]{6,80}\.(webp|jpg|jpeg|png)$/;

const ALLOWED_MIME_MAP = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png'
};

const EXT_TO_MIME = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png'
};

const TRUSTED_ORIGINS = new Set([
  'https://isezerano.online',
  'https://www.isezerano.online',
  'https://ais-dev-a7az4u6j4emzxaw3vwjczy-591146875574.europe-west2.run.app',
  'https://ais-pre-a7az4u6j4emzxaw3vwjczy-591146875574.europe-west2.run.app',
  'https://isezerano-news.web.app',
  'https://isezerano-news.firebaseapp.com'
]);

let cachedJwks = null;
let cachedJwksExpiresAtMs = 0;

function base64UrlToUint8Array(b64Url) {
  const padded = String(b64Url || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(String(b64Url || '').length / 4) * 4, '=');
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPartJson(b64Url) {
  const bytes = base64UrlToUint8Array(b64Url);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text);
}

function parseMaxAgeSeconds(cacheControlHeader) {
  const match = String(cacheControlHeader || '').match(/max-age=(\d+)/i);
  const parsed = match ? Number(match[1]) : 300;
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 3600) : 300;
}

async function fetchGoogleSecureTokenJwks(fetchFn, forceRefresh = false) {
  const nowMs = Date.now();
  if (!forceRefresh && cachedJwks && nowMs < cachedJwksExpiresAtMs) {
    return cachedJwks;
  }

  const res = await fetchFn(GOOGLE_SECURETOKEN_JWKS_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google Firebase public keys (HTTP ${res.status}).`);
  }

  const data = await res.json();
  if (!data || !Array.isArray(data.keys) || data.keys.length === 0) {
    throw new Error('Google Firebase JWKS response contained no signing keys.');
  }

  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedJwks = data.keys;
  cachedJwksExpiresAtMs = nowMs + maxAgeSec * 1000;
  return cachedJwks;
}

export function __resetJwksCacheForTests() {
  cachedJwks = null;
  cachedJwksExpiresAtMs = 0;
}

function getAllowedAdminEmails(env) {
  const raw = String(env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL);
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function getRequestOrigin(request) {
  return String(request.headers.get('Origin') || '').trim();
}

export function resolveAllowedCorsOrigin(request, env = {}) {
  const origin = getRequestOrigin(request);
  if (!origin) return null;

  try {
    const parsed = new URL(origin);
    const normalized = parsed.origin;
    const host = parsed.hostname.toLowerCase();

    if (TRUSTED_ORIGINS.has(normalized)) {
      return normalized;
    }

    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === 'localhost' || host === '127.0.0.1')
    ) {
      return normalized;
    }

    const extraOrigins = String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (extraOrigins.includes(normalized)) {
      return normalized;
    }
  } catch {
    // ignore malformed Origin header
  }

  return null;
}

function corsHeaders(request, env) {
  const allowedOrigin = resolveAllowedCorsOrigin(request, env);
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS, DELETE, GET, HEAD',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  return headers;
}

function jsonResponse(request, env, status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(request, env)
    }
  });
}

export async function verifyFirebaseAdminToken(request, env = {}, deps = {}) {
  const authHeader = String(request.headers.get('Authorization') || '').trim();
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  if (!match) {
    return {
      ok: false,
      status: 401,
      code: 'auth/missing-token',
      error: 'Missing or invalid Bearer Firebase Authentication ID token.'
    };
  }

  const token = match[1];
  const parts = token.split('.');
  if (parts.length !== 3) {
    return {
      ok: false,
      status: 401,
      code: 'auth/malformed-token',
      error: 'Malformed JWT token.'
    };
  }

  let header;
  let payload;
  try {
    header = decodeJwtPartJson(parts[0]);
    payload = decodeJwtPartJson(parts[1]);
  } catch {
    return {
      ok: false,
      status: 401,
      code: 'auth/invalid-encoding',
      error: 'Unable to decode Firebase ID token header or claims.'
    };
  }

  const projectId = String(env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID).trim();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = typeof deps.nowSec === 'number' ? deps.nowSec : Math.floor(Date.now() / 1000);

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid.trim()) {
    return {
      ok: false,
      status: 401,
      code: 'auth/invalid-header',
      error: 'Firebase ID token must use RS256 with a valid key ID.'
    };
  }

  if (payload?.iss !== expectedIssuer || payload?.aud !== projectId) {
    return {
      ok: false,
      status: 401,
      code: 'auth/invalid-audience',
      error: `Firebase ID token issuer or audience does not match project "${projectId}".`
    };
  }

  if (typeof payload?.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    return {
      ok: false,
      status: 401,
      code: 'auth/invalid-subject',
      error: 'Firebase ID token subject (uid) is invalid.'
    };
  }

  if (
    typeof payload?.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload?.iat !== 'number' ||
    payload.iat > nowSec + 60 ||
    typeof payload?.auth_time !== 'number' ||
    payload.auth_time > nowSec + 60
  ) {
    return {
      ok: false,
      status: 401,
      code: 'auth/token-expired',
      error: 'Firebase ID token is expired or has invalid timestamps. Please sign in again.'
    };
  }

  const verifiedEmail = String(payload?.email || '').trim().toLowerCase();
  const allowedAdmins = getAllowedAdminEmails(env);
  if (payload?.email_verified !== true || !verifiedEmail) {
    return {
      ok: false,
      status: 403,
      code: 'auth/email-unverified',
      error: 'A verified email address is required for administrator uploads.'
    };
  }

  const signInProvider = payload?.firebase?.sign_in_provider;
  if (signInProvider !== 'google.com') {
    return {
      ok: false,
      status: 403,
      code: 'auth/provider-required',
      error: 'Administrator uploads require verified Google Sign-In authentication.'
    };
  }

  if (!allowedAdmins.has(verifiedEmail)) {
    return {
      ok: false,
      status: 403,
      code: 'auth/forbidden-admin',
      error: `Account "${verifiedEmail}" is not authorized to modify Header background media.`
    };
  }

  try {
    const fetchFn = deps.fetch || globalThis.fetch.bind(globalThis);
    let keys = deps.getJwks
      ? await deps.getJwks(header.kid)
      : await fetchGoogleSecureTokenJwks(fetchFn, false);

    let jwk = Array.isArray(keys) ? keys.find((k) => k && k.kid === header.kid) : null;
    if (!jwk && !deps.getJwks) {
      keys = await fetchGoogleSecureTokenJwks(fetchFn, true);
      jwk = Array.isArray(keys) ? keys.find((k) => k && k.kid === header.kid) : null;
    }

    if (!jwk) {
      return {
        ok: false,
        status: 401,
        code: 'auth/unknown-key',
        error: 'Firebase ID token signing key could not be matched to Google public keys.'
      };
    }

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signatureBytes = base64UrlToUint8Array(parts[2]);
    const signatureValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      signatureBytes,
      signedData
    );

    if (!signatureValid) {
      return {
        ok: false,
        status: 401,
        code: 'auth/invalid-signature',
        error: 'Firebase ID token cryptographic signature verification failed.'
      };
    }

    return {
      ok: true,
      uid: payload.sub,
      email: verifiedEmail
    };
  } catch (err) {
    return {
      ok: false,
      status: 401,
      code: 'auth/verification-error',
      error: err?.message || 'Unable to verify Firebase ID token.'
    };
  }
}

export function hasValidImageMagicBytes(bytes, mimeType) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return false;

  if (mimeType === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }

  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mimeType === 'image/png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  return false;
}

export function extractValidHeaderBgKey(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  let candidate = raw;
  if (raw.includes('/header-bg/')) {
    try {
      const parsed = raw.startsWith('http') ? new URL(raw) : new URL(raw, 'https://isezerano.online');
      const idx = parsed.pathname.indexOf('/header-bg/');
      candidate = idx >= 0 ? parsed.pathname.slice(idx + '/header-bg/'.length) : '';
    } catch {
      candidate = raw.split('/header-bg/').pop()?.split('?')[0] || '';
    }
  }

  candidate = candidate.replace(/^\/+|\/+$/g, '');
  return HEADER_KEY_REGEX.test(candidate) ? candidate : null;
}

function generateRandomHex(bytesLen = 6) {
  const arr = new Uint8Array(bytesLen);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function handleHeaderMediaRequest(request, env = {}, _ctx = null, deps = {}) {
  try {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (!pathname.startsWith('/header-bg')) {
      return new Response('Not Found', {
        status: 404,
        headers: {
          'Cache-Control': 'no-store',
          ...corsHeaders(request, env)
        }
      });
    }

    const requestOrigin = getRequestOrigin(request);
    const allowedOrigin = resolveAllowedCorsOrigin(request, env);

    if (request.method === 'OPTIONS') {
      if (requestOrigin && !allowedOrigin) {
        return jsonResponse(request, env, 403, {
          success: false,
          code: 'cors/untrusted-origin',
          error: 'Request origin is not authorized for this Worker.'
        });
      }
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request, env)
      });
    }

    const isPublicImageRead =
      (request.method === 'GET' || request.method === 'HEAD') && pathname !== '/header-bg/health';
    if (!isPublicImageRead && requestOrigin && !allowedOrigin) {
      return jsonResponse(request, env, 403, {
        success: false,
        code: 'cors/untrusted-origin',
        error: 'Request origin is not authorized for this Worker.'
      });
    }

    if (pathname === '/header-bg/health' && (request.method === 'GET' || request.method === 'HEAD')) {
      const payload = {
        ok: true,
        service: 'isezerano-header-media',
        kvConfigured: Boolean(env.HEADER_MEDIA_KV),
        projectId: String(env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID)
      };
      if (request.method === 'HEAD') {
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...corsHeaders(request, env)
          }
        });
      }
      return jsonResponse(request, env, 200, payload);
    }

    if (pathname === '/header-bg/upload' && (request.method === 'POST' || request.method === 'PUT')) {
      const auth = await verifyFirebaseAdminToken(request, env, deps);
      if (!auth.ok) {
        return jsonResponse(request, env, auth.status, {
          success: false,
          code: auth.code,
          error: auth.error
        });
      }

      if (!env.HEADER_MEDIA_KV) {
        return jsonResponse(request, env, 503, {
          success: false,
          code: 'kv/not-bound',
          error:
            'Cloudflare KV namespace binding HEADER_MEDIA_KV is not configured on this Worker yet.'
        });
      }

      let fileBytes;
      let rawMime = '';
      let previousKey = null;

      const reqContentType = String(request.headers.get('Content-Type') || '').toLowerCase();
      try {
        if (reqContentType.includes('multipart/form-data')) {
          const form = await request.formData();
          const uploadedFile = form.get('file');
          if (!uploadedFile || typeof uploadedFile === 'string') {
            return jsonResponse(request, env, 400, {
              success: false,
              code: 'upload/missing-file',
              error: 'No image file found in multipart field "file".'
            });
          }
          rawMime = String(uploadedFile.type || '').toLowerCase().split(';')[0].trim();
          fileBytes = new Uint8Array(await uploadedFile.arrayBuffer());
          previousKey = extractValidHeaderBgKey(form.get('previousUrl') || form.get('replaceKey'));
        } else {
          rawMime = reqContentType.split(';')[0].trim();
          fileBytes = new Uint8Array(await request.arrayBuffer());
          previousKey = extractValidHeaderBgKey(url.searchParams.get('replaceKey') || '');
        }
      } catch (err) {
        return jsonResponse(request, env, 400, {
          success: false,
          code: 'upload/invalid-body',
          error: err?.message || 'Failed to read uploaded image body.'
        });
      }

      const ext = ALLOWED_MIME_MAP[rawMime];
      if (!ext) {
        return jsonResponse(request, env, 415, {
          success: false,
          code: 'upload/unsupported-mime',
          error: `Unsupported image type "${rawMime || 'unknown'}". Allowed formats: JPEG, PNG, WebP.`
        });
      }

      if (!fileBytes || fileBytes.byteLength === 0) {
        return jsonResponse(request, env, 400, {
          success: false,
          code: 'upload/empty-file',
          error: 'Uploaded image file is empty.'
        });
      }

      if (fileBytes.byteLength > MAX_UPLOAD_BYTES) {
        const sizeMb = (fileBytes.byteLength / (1024 * 1024)).toFixed(2);
        return jsonResponse(request, env, 413, {
          success: false,
          code: 'upload/too-large',
          error: `Image payload (${sizeMb} MB) exceeds the 2.0 MB Worker limit after optimization.`
        });
      }

      const normalizedMime = EXT_TO_MIME[ext];
      if (!hasValidImageMagicBytes(fileBytes, normalizedMime)) {
        return jsonResponse(request, env, 415, {
          success: false,
          code: 'upload/invalid-image-signature',
          error: 'Uploaded file signature does not match a valid JPEG, PNG, or WebP image.'
        });
      }

      const key = `hdr_bg_${Date.now().toString(36)}_${generateRandomHex(5)}.${ext}`;
      const uploadedAt = new Date().toISOString();
      const valueBuffer = fileBytes.buffer.slice(
        fileBytes.byteOffset,
        fileBytes.byteOffset + fileBytes.byteLength
      );

      await env.HEADER_MEDIA_KV.put(key, valueBuffer, {
        metadata: {
          contentType: normalizedMime,
          byteSize: fileBytes.byteLength,
          uploadedBy: auth.email,
          uploadedAt
        }
      });

      let replacedKey = null;
      if (previousKey && previousKey !== key) {
        try {
          await env.HEADER_MEDIA_KV.delete(previousKey);
          replacedKey = previousKey;
        } catch {
          // Non-fatal cleanup error; new upload is already persisted safely
        }
      }

      const publicBaseUrl = String(env.PUBLIC_BASE_URL || url.origin).replace(/\/+$/, '');
      const publicUrl = `${publicBaseUrl}/header-bg/${key}`;

      return jsonResponse(request, env, 201, {
        success: true,
        key,
        url: publicUrl,
        contentType: normalizedMime,
        byteSize: fileBytes.byteLength,
        replacedKey
      });
    }

    if (pathname === '/header-bg/delete' && request.method === 'POST') {
      const auth = await verifyFirebaseAdminToken(request, env, deps);
      if (!auth.ok) {
        return jsonResponse(request, env, auth.status, {
          success: false,
          code: auth.code,
          error: auth.error
        });
      }

      if (!env.HEADER_MEDIA_KV) {
        return jsonResponse(request, env, 503, {
          success: false,
          code: 'kv/not-bound',
          error: 'Cloudflare KV namespace binding HEADER_MEDIA_KV is not configured.'
        });
      }

      let body = {};
      try {
        body = await request.json();
      } catch {
        return jsonResponse(request, env, 400, {
          success: false,
          code: 'delete/invalid-json',
          error: 'Expected JSON payload containing image key or URL.'
        });
      }

      const key = extractValidHeaderBgKey(body?.key || body?.url);
      if (!key) {
        return jsonResponse(request, env, 400, {
          success: false,
          code: 'delete/invalid-key',
          error: 'Invalid Header background image key or URL.'
        });
      }

      await env.HEADER_MEDIA_KV.delete(key);
      return jsonResponse(request, env, 200, {
        success: true,
        deletedKey: key
      });
    }

    const key = extractValidHeaderBgKey(pathname.slice('/header-bg/'.length));
    if (!key) {
      return jsonResponse(request, env, 404, {
        success: false,
        code: 'media/not-found',
        error: 'Header background resource not found.'
      });
    }

    if (request.method === 'DELETE') {
      const auth = await verifyFirebaseAdminToken(request, env, deps);
      if (!auth.ok) {
        return jsonResponse(request, env, auth.status, {
          success: false,
          code: auth.code,
          error: auth.error
        });
      }

      if (!env.HEADER_MEDIA_KV) {
        return jsonResponse(request, env, 503, {
          success: false,
          code: 'kv/not-bound',
          error: 'Cloudflare KV namespace binding HEADER_MEDIA_KV is not configured.'
        });
      }

      await env.HEADER_MEDIA_KV.delete(key);
      return jsonResponse(request, env, 200, {
        success: true,
        deletedKey: key
      });
    }

    if (request.method === 'GET' || request.method === 'HEAD') {
      if (!env.HEADER_MEDIA_KV) {
        return jsonResponse(request, env, 503, {
          success: false,
          code: 'kv/not-bound',
          error: 'Cloudflare KV namespace binding HEADER_MEDIA_KV is not configured.'
        });
      }

      const result = await env.HEADER_MEDIA_KV.getWithMetadata(key, { type: 'arrayBuffer' });
      if (!result || !result.value) {
        return new Response('Image not found', {
          status: 404,
          headers: {
            'Cache-Control': 'no-store',
            ...corsHeaders(request, env)
          }
        });
      }

      const ext = key.split('.').pop()?.toLowerCase() || 'webp';
      const contentType = result.metadata?.contentType || EXT_TO_MIME[ext] || 'image/webp';
      const byteLength = result.value.byteLength;

      return new Response(request.method === 'HEAD' ? null : result.value, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(byteLength),
          'Cache-Control': 'public, max-age=31536000, immutable',
          ETag: `"${key}"`,
          'X-Content-Type-Options': 'nosniff',
          ...corsHeaders(request, env)
        }
      });
    }

    return jsonResponse(request, env, 405, {
      success: false,
      code: 'method/not-allowed',
      error: `HTTP method ${request.method} is not allowed for this endpoint.`
    });
  } catch (err) {
    console.warn('[isezerano-header-media] Worker error:', err?.message || String(err));
    return jsonResponse(request, env, 500, {
      success: false,
      code: 'worker/internal-error',
      error: err?.message || 'Internal Cloudflare Worker error while processing Header background request.'
    });
  }
}
