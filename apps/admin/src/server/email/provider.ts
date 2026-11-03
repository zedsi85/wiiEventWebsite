import "server-only";
import { Resend } from "resend";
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

class ResendProvider implements EmailProvider {
  readonly name = "resend";
  private client: Resend;
  constructor(apiKey: string, private from: string) { this.client = new Resend(apiKey); }
  async send(m: EmailMessage) {
    const { data, error } = await this.client.emails.send({
      from: this.from, to: Array.isArray(m.to) ? m.to : [m.to], cc: m.cc, subject: m.subject, html: m.html, text: m.text, replyTo: m.replyTo,
      attachments: m.attachments?.map((a) => ({ filename: a.filename, content: a.content, contentType: a.contentType })),
    });
    if (error || !data) throw new Error(error?.message ?? "Resend returned no id");
    return { id: data.id };
  }
}

/** Used when RESEND_API_KEY is missing: records the email as SKIPPED_NO_PROVIDER. */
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
  provider = env.RESEND_API_KEY ? new ResendProvider(env.RESEND_API_KEY, env.EMAIL_FROM) : new NoopProvider();
  return provider;
}
