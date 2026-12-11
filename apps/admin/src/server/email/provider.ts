import "server-only";
import { serverEnv } from "@/lib/env";

export interface EmailMessage {
  to: string | string[];
  cc?: string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<{ id: string }>;
}

/** Brevo transactional email API (https://developers.brevo.com/reference/sendtransacemail). Plain REST, no SDK. */
class BrevoProvider implements EmailProvider {
  readonly name = "brevo";
  private sender: { email: string; name?: string };
  constructor(private apiKey: string, from: string) {
    const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
    this.sender = m ? { name: (m[1] ?? "").replace(/^"|"$/g, "") || undefined, email: (m[2] ?? "").trim() } : { email: from.trim() };
  }
  async send(m: EmailMessage) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": this.apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: this.sender,
        to: (Array.isArray(m.to) ? m.to : [m.to]).map((email) => ({ email })),
        cc: m.cc?.length ? m.cc.map((email) => ({ email })) : undefined,
        replyTo: m.replyTo ? { email: m.replyTo } : undefined,
        subject: process.env.NEXT_PUBLIC_ENVIRONMENT === "training" ? `[TRAINING] ${m.subject}` : m.subject, htmlContent: m.html, textContent: m.text,
        attachment: m.attachments?.map((a) => ({ name: a.filename, content: a.content.toString("base64") })),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const j = (await res.json().catch(() => null)) as { messageId?: string; message?: string } | null;
    if (!res.ok || !j?.messageId) throw new Error(j?.message ?? `Brevo returned ${res.status}`);
    return { id: j.messageId };
  }
}

/** Used when BREVO_API_KEY is missing: records the email as SKIPPED_NO_PROVIDER. */
class NoopProvider implements EmailProvider {
  readonly name = "none";
  async send(): Promise<{ id: string }> { throw new NoProviderError(); }
}

export class NoProviderError extends Error {
  constructor() { super("No email provider configured"); this.name = "NoProviderError"; }
}

let provider: EmailProvider | null = null;
export function emailProvider(): EmailProvider {
  if (provider) return provider;
  const env = serverEnv();
  provider = env.BREVO_API_KEY ? new BrevoProvider(env.BREVO_API_KEY, env.EMAIL_FROM) : new NoopProvider();
  return provider;
}
