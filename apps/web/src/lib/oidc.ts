import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import {
  authorizationCodeGrant,
  buildAuthorizationUrl,
  buildEndSessionUrl,
  calculatePKCECodeChallenge,
  discovery,
  randomNonce,
  randomPKCECodeVerifier,
  randomState,
  type Configuration
} from "openid-client";

export interface AppSessionUser {
  id: string;
  username: string;
  displayName: string;
  role: "reviewer" | "auditor";
}

interface OidcTransaction {
  codeVerifier: string;
  state: string;
  nonce: string;
  expiresAt: number;
}

let configurationPromise: Promise<Configuration> | undefined;

export const oidcTransactionCookieName = "loan_copilot_oidc_transaction";
export const oidcIdTokenCookieName = "loan_copilot_oidc_id_token";

export function authMode(): "demo" | "oidc" {
  const mode = process.env.AUTH_MODE ?? "demo";
  if (mode !== "demo" && mode !== "oidc") throw new Error("AUTH_MODE must be demo or oidc.");
  return mode;
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be configured for OIDC sign-in.`);
  return value;
}

export function oidcRedirectUri(): string {
  return requiredEnvironment("OIDC_REDIRECT_URI");
}

export function oidcLogoutRedirectUri(): string {
  return process.env.OIDC_LOGOUT_REDIRECT_URI?.trim() || new URL("/login", oidcRedirectUri()).href;
}

export function oidcAppBaseUrl(): string {
  return process.env.APP_BASE_URL?.trim() || new URL(oidcRedirectUri()).origin;
}

export async function getOidcConfiguration(): Promise<Configuration> {
  if (!configurationPromise) {
    const base = new URL(oidcAppBaseUrl());
    if (base.protocol !== "https:" || base.href !== base.origin + "/" ||
        process.env.AUTH_COOKIE_SECURE !== "true" ||
        oidcRedirectUri() !== base.origin + "/api/auth/oidc/callback" ||
        oidcLogoutRedirectUri() !== base.origin + "/login") {
      throw new Error("OIDC requires secure cookies and matching HTTPS callback and logout URLs.");
    }
    const sessionSecret = requiredEnvironment("AUTH_SESSION_SECRET");
    const stateSecret = requiredEnvironment("OIDC_STATE_SECRET");
    if (sessionSecret === stateSecret || [sessionSecret, stateSecret].some(secret =>
      Buffer.byteLength(secret) < 32 || secret.startsWith("replace-with-"))) {
      throw new Error("Configure two distinct random secrets for sign-in.");
    }
    const issuer = new URL(requiredEnvironment("OIDC_ISSUER_URL"));
    if (issuer.protocol !== "https:") throw new Error("OIDC_ISSUER_URL must use HTTPS.");
    const clientId = requiredEnvironment("OIDC_CLIENT_ID");
    const clientSecret = requiredEnvironment("OIDC_CLIENT_SECRET");
    configurationPromise = discovery(issuer, clientId, clientSecret).catch(error => {
      configurationPromise = undefined;
      throw error;
    });
  }
  return configurationPromise;
}

export async function beginOidcSignIn() {
  const codeVerifier = randomPKCECodeVerifier();
  const state = randomState();
  const nonce = randomNonce();
  const codeChallenge = await calculatePKCECodeChallenge(codeVerifier);
  const config = await getOidcConfiguration();
  const authorizationUrl = buildAuthorizationUrl(config, {
    redirect_uri: oidcRedirectUri(),
    response_type: "code",
    scope: process.env.OIDC_SCOPE?.trim() || "openid profile email",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    state,
    nonce
  });
  return {
    authorizationUrl,
    transaction: sealValue<OidcTransaction>({ codeVerifier, state, nonce, expiresAt: Date.now() + 5 * 60_000 })
  };
}

export async function finishOidcSignIn(callbackUrl: URL, transactionValue: string) {
  const transaction = openValue<OidcTransaction>(transactionValue);
  if (transaction.expiresAt <= Date.now()) throw new Error("The OIDC sign-in expired. Start again.");

  const callback = new URL(oidcRedirectUri());
  callback.search = callbackUrl.search;
  const tokens = await authorizationCodeGrant(await getOidcConfiguration(), callback, {
    pkceCodeVerifier: transaction.codeVerifier,
    expectedState: transaction.state,
    expectedNonce: transaction.nonce
  });
  const claims = tokens.claims() as Record<string, unknown> | undefined;
  if (!claims || typeof claims.sub !== "string" || !claims.sub || typeof claims.iss !== "string") {
    throw new Error("The identity provider did not return a valid subject.");
  }

  const roleClaimName = process.env.OIDC_ROLE_CLAIM?.trim() || "roles";
  const rawRoles = claims[roleClaimName];
  const assignedRoles = Array.isArray(rawRoles)
    ? rawRoles.filter((role): role is string => typeof role === "string")
    : typeof rawRoles === "string" ? rawRoles.split(/[ ,]+/).filter(Boolean) : [];
  const reviewerRole = requiredEnvironment("OIDC_REVIEWER_ROLE");
  const auditorRole = requiredEnvironment("OIDC_AUDITOR_ROLE");
  if (assignedRoles.includes(reviewerRole) === assignedRoles.includes(auditorRole)) {
    throw new Error("Exactly one application role is required.");
  }
  const role = assignedRoles.includes(reviewerRole) ? "reviewer" : "auditor";
  if (!role) throw new Error("The signed-in account is not assigned a Loan Copilot role.");

  const username = [claims.preferred_username, claims.email, claims.sub].find((claim): claim is string => typeof claim === "string" && claim.length > 0)!;
  const displayName = [claims.name, claims.email, username].find((claim): claim is string => typeof claim === "string" && claim.length > 0)!;
  const user: AppSessionUser = { id: `oidc:${claims.iss}:${claims.sub}`, username, displayName: displayName.slice(0, 120), role };
  return {
    user,
    token: createApiSessionToken(user),
    sealedIdToken: tokens.id_token ? sealValue({ idToken: tokens.id_token }) : undefined
  };
}

export async function oidcProviderLogoutUrl(sealedIdToken: string): Promise<URL> {
  const { idToken } = openValue<{ idToken: string }>(sealedIdToken);
  return buildEndSessionUrl(await getOidcConfiguration(), {
    id_token_hint: idToken,
    post_logout_redirect_uri: oidcLogoutRedirectUri()
  });
}

export function createApiSessionToken(user: AppSessionUser): string {
  const secret = requiredEnvironment("AUTH_SESSION_SECRET");
  if (Buffer.byteLength(secret, "utf8") < 32) throw new Error("AUTH_SESSION_SECRET must contain at least 32 bytes.");
  const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60;
  const encodedPayload = Buffer.from(JSON.stringify({ user, expiresAt }), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(encodedPayload).digest("base64url");
  return `${encodedPayload}.${signature}`;
}

function transactionKey(): Buffer {
  const secret = requiredEnvironment("OIDC_STATE_SECRET");
  if (Buffer.byteLength(secret, "utf8") < 32) throw new Error("OIDC_STATE_SECRET must contain at least 32 bytes.");
  return createHash("sha256").update(secret, "utf8").digest();
}

function sealValue<T>(value: T): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", transactionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

function openValue<T>(sealed: string): T {
  if (sealed.length > 8192) throw new Error("OIDC transaction cookie is invalid.");
  const payload = Buffer.from(sealed, "base64url");
  if (payload.length < 29) throw new Error("OIDC transaction cookie is invalid.");
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", transactionKey(), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")) as T;
}
