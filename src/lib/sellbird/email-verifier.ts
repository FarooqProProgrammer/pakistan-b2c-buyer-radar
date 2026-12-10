import { resolveMx } from "node:dns/promises";

export type EmailVerificationStatus = "valid" | "risky" | "invalid";

export interface EmailVerifyResult {
  email: string;
  status: EmailVerificationStatus;
  reason: string;
}

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "temp-mail.org",
  "10minutemail.com",
  "yopmail.com",
]);

const ROLE_PREFIXES = new Set([
  "noreply",
  "no-reply",
  "donotreply",
  "mailer-daemon",
]);

export async function verifyEmail(rawEmail: string): Promise<EmailVerifyResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { email, status: "invalid", reason: "Invalid email syntax" };
  }

  const [localPart, domain] = email.split("@");
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { email, status: "invalid", reason: "Disposable domain" };
  }

  try {
    const records = await resolveMx(domain);
    if (!records || records.length === 0) {
      return { email, status: "invalid", reason: "No MX records found" };
    }
  } catch {
    return { email, status: "risky", reason: "MX lookup failed or timed out" };
  }

  if (ROLE_PREFIXES.has(localPart)) {
    return { email, status: "risky", reason: "Role/no-reply address" };
  }

  return { email, status: "valid", reason: "Syntax and MX records verified" };
}
