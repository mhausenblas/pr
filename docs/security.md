# Security Report: Panta Rhei

**Date:** 2026-04-24  
**Scope:** Full source code review of the Panta Rhei SvelteKit application  
**Severity Scale:** Critical / High / Medium / Low / Informational

## Executive Summary

Panta Rhei is a SvelteKit-based AI-powered changelog explorer that integrates with multiple LLM providers (Bedrock, Claude, OpenAI, Gemini, local) and source platforms (GitHub, GitLab, Codeberg). This review identified 3 findings across 2 severity levels. Several issues from previous audits have been resolved, including the SSRF bypass for the local LLM provider, the dead API key input fields in Settings, and the dead source token input fields in Source.

## Findings

### 1. Encryption Key Stored Alongside Encrypted Data — MEDIUM

**File:** `src/lib/crypto.ts`, lines 5 and 12

```ts
const KEY_STORAGE = 'enc-key';
// ...
sessionStorage.setItem(KEY_STORAGE, btoa(String.fromCharCode(...new Uint8Array(exported))));
```

The AES-GCM encryption key used to encrypt sensitive config values (API keys, tokens) is stored in `sessionStorage` under the key `enc-key`, right alongside the encrypted data it protects. Any JavaScript running on the same origin — including a successful XSS payload — can read both the key and the ciphertext, then decrypt all secrets.

This reduces the encryption to an obfuscation layer rather than a true security boundary. It prevents casual inspection in DevTools but does not protect against programmatic access.

**Recommendation:**
- Accept this as a known limitation of client-side-only encryption (there is no secure place to store a key in the browser that JS cannot access)
- Consider deriving the key from a user-provided passphrase (PBKDF2) so it is never stored
- Alternatively, move all secret storage server-side (encrypted cookies or a backend vault)

### 2. No Content Security Policy (CSP) Headers — LOW

**File:** `src/hooks.server.ts`, `src/app.html`

The application does not set any security headers. The existing `hooks.server.ts` handles rate limiting but does not add response headers:

- No `Content-Security-Policy` (would mitigate XSS impact)
- No `X-Frame-Options` or `frame-ancestors` (clickjacking risk)
- No `X-Content-Type-Options`
- No `Strict-Transport-Security`

**Recommendation:** Add security headers in the hooks handler:

```ts
export const handle: Handle = async ({ event, resolve }) => {
    // ... existing rate limiting ...
    const response = await resolve(event);
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https: data:;"
    );
    return response;
};
```

### 3. Verbose Error Messages Leak Upstream Details — LOW

**File:** `src/routes/api/chat/+server.ts`, lines 60, 91, 109

Error responses from upstream LLM APIs are forwarded directly to the client:

```ts
throw new Error(`Claude API error: ${res.status} ${await res.text()}`);
throw new Error(`OpenAI API error: ${res.status} ${await res.text()}`);
throw new Error(`Gemini API error: ${res.status} ${await res.text()}`);
```

These are caught and re-thrown as `error(502, msg)`, so the full upstream error text (which may contain account details, rate limit info, or internal error messages) reaches the client.

**Recommendation:** Log full error details server-side but return generic messages to the client:

```ts
console.error(`Claude API error: ${res.status} ${await res.text()}`);
throw new Error('LLM provider returned an error');
```

## Summary Table

| # | Finding | Severity | OWASP Category |
|---|---------|----------|----------------|
| 1 | Encryption key stored alongside encrypted data | Medium | A02:2021 – Cryptographic Failures |
| 2 | No security headers (CSP, etc.) | Low | A05:2021 – Security Misconfiguration |
| 3 | Verbose error messages | Low | A04:2021 – Insecure Design |

## Resolved Since Last Audit

| Original # | Finding | Resolution |
|------------|---------|------------|
| 1 | XSS via unsanitized `@html` | DOMPurify integrated — `{@html DOMPurify.sanitize(...)}` |
| 2 | API keys in localStorage plaintext | Migrated to `sessionStorage` with AES-GCM encryption via Web Crypto API |
| 3 | Client-to-server API key forwarding | API keys now managed server-side via `$lib/server/secrets` reading from env vars |
| 4 | Gemini API key in URL parameter | Moved to `x-goog-api-key` header |
| 5 | No input validation on API endpoints | Zod schemas added for all 3 API routes (`ChatRequestSchema`, `ChangelogRequestSchema`, `EnrichRequestSchema`) |
| 6 | SSRF mitigation blocks local LLM provider | `skipSsrfCheck` parameter added to `callOpenAI`; local provider bypasses the check |
| 7 | No rate limiting | Sliding window rate limiter added in `hooks.server.ts` (20 req/min per IP) |
| 8 | Dead API key UI fields in Settings | API key inputs removed; replaced with hint that keys are configured server-side via `LLM_API_KEY` env var |
| 9 | Dead source token UI fields in Source | Token inputs removed; replaced with hints that tokens are configured server-side via env vars (`GITHUB_TOKEN`, etc.) |

## Positive Observations

- `.env` files are properly gitignored
- `type="password"` is used for token input fields
- Links use `rel="noopener"` via the custom marked renderer
- Bedrock uses ambient AWS credentials (IAM) rather than hardcoded keys
- GitHub API enrichment is capped at 20 refs to limit blast radius
- No hardcoded secrets found in the codebase
- DOMPurify sanitizes all LLM-generated HTML before rendering
- Zod schemas enforce strict types and size limits on all API inputs
- Server-side secrets are loaded from environment variables, never from client requests
- Rate limiting protects all `/api/` endpoints
- SvelteKit's built-in CSRF protection is enabled (not disabled in config)
