import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type UserRole = "reviewer" | "auditor";

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

declare module "fastify" {
  interface FastifyRequest {
    sessionUser: SessionUser | null;
  }
}

interface SessionPayload {
  user: SessionUser;
  expiresAt: number;
}

interface DemoAccount extends SessionUser {
  password: string;
}

const sessionDurationSeconds = 60 * 60;
const sessionCookieName = "loan_copilot_session";

function configuredAccounts(): DemoAccount[] {
  const accounts: DemoAccount[] = [];
  const reviewerUsername = process.env.DEMO_REVIEWER_USERNAME;
  const reviewerPassword = process.env.DEMO_REVIEWER_PASSWORD;
  if (reviewerUsername && reviewerPassword) {
    accounts.push({
      id: "demo-reviewer",
      username: reviewerUsername,
      password: reviewerPassword,
      displayName: "Alex Reviewer",
      role: "reviewer"
    });
  }

  const auditorUsername = process.env.DEMO_AUDITOR_USERNAME;
  const auditorPassword = process.env.DEMO_AUDITOR_PASSWORD;
  if (auditorUsername && auditorPassword) {
    accounts.push({
      id: "demo-auditor",
      username: auditorUsername,
      password: auditorPassword,
      displayName: "Morgan Auditor",
      role: "auditor"
    });
  }
  return accounts;
}

function sessionSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("AUTH_SESSION_SECRET must be configured with at least 32 bytes.");
  }
  return secret;
}

export function assertAuthenticationConfiguration() {
  sessionSecret();
  const mode = process.env.AUTH_MODE ?? "demo";
  if (mode !== "demo" && mode !== "oidc") throw new Error("AUTH_MODE must be demo or oidc.");
  if (process.env.NODE_ENV === "production" && mode === "oidc" && process.env.AUTH_COOKIE_SECURE !== "true") {
    throw new Error("AUTH_COOKIE_SECURE=true is required for production authentication.");
  }
  if (mode === "oidc") return;
  const accounts = configuredAccounts();
  if (!accounts.some((account) => account.role === "reviewer")) {
    throw new Error("A demo reviewer username and password must be configured.");
  }
  const usernames = accounts.map((account) => account.username.toLowerCase());
  if (new Set(usernames).size !== usernames.length) {
    throw new Error("Demo account usernames must be unique.");
  }
}

function constantTimeTextEquals(left: string, right: string): boolean {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

export function authenticateDemoUser(username: string, password: string): SessionUser | null {
  const normalizedUsername = username.trim().toLowerCase();
  const accounts = configuredAccounts();
  let matched: DemoAccount | undefined;
  for (const account of accounts) {
    const usernameMatches = constantTimeTextEquals(normalizedUsername, account.username.toLowerCase());
    const passwordMatches = constantTimeTextEquals(password, account.password);
    if (usernameMatches && passwordMatches) matched = account;
  }
  if (!matched) return null;
  const { password: _password, ...user } = matched;
  return user;
}

export function createSessionToken(user: SessionUser): { token: string; expiresAt: string } {
  const expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds;
  const payload: SessionPayload = { user, expiresAt };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", sessionSecret()).update(encodedPayload).digest("base64url");
  return { token: `${encodedPayload}.${signature}`, expiresAt: new Date(expiresAt * 1000).toISOString() };
}

export function verifySessionToken(token: string): SessionUser | null {
  if (token.length > 4096) return null;
  const [encodedPayload, suppliedSignature, extra] = token.split(".");
  if (!encodedPayload || !suppliedSignature || extra !== undefined) return null;

  try {
    const expectedSignature = createHmac("sha256", sessionSecret()).update(encodedPayload).digest();
    const receivedSignature = Buffer.from(suppliedSignature, "base64url");
    if (expectedSignature.length !== receivedSignature.length || !timingSafeEqual(expectedSignature, receivedSignature)) return null;

    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<SessionPayload>;
    if (!payload.user || typeof payload.expiresAt !== "number" || payload.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    if (payload.user.role !== "reviewer" && payload.user.role !== "auditor") return null;
    if (typeof payload.user.id !== "string" || typeof payload.user.username !== "string" || typeof payload.user.displayName !== "string") return null;
    if (payload.user.id.startsWith("oidc:") !== (process.env.AUTH_MODE === "oidc")) return null;
    return payload.user as SessionUser;
  } catch {
    return null;
  }
}

export const authSessionDurationSeconds = sessionDurationSeconds;
export const authSessionCookieName = sessionCookieName;
