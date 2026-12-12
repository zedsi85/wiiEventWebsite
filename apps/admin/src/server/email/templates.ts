/** Minimal, brand-consistent HTML email layout. Inline styles only (email clients). */
export function layout(opts: { title: string; preheader?: string; body: string; cta?: { label: string; url: string }; footer?: string }): string {
  const cta = opts.cta ? `<p style="margin:28px 0 0"><a href="${opts.cta.url}" style="display:inline-block;background:#5466FF;color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:999px;font-family:Manrope,Arial,sans-serif">${opts.cta.label}</a></p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#F4F1EA;font-family:Manrope,Arial,sans-serif;color:#2A2A30">
<span style="display:none;max-height:0;overflow:hidden">${opts.preheader ?? ""}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%">
<tr><td style="padding:0 0 20px"><span style="font-family:Archivo,Arial Black,sans-serif;font-weight:900;font-size:22px;letter-spacing:-0.02em;color:#0B0B0D">WII EVENT</span>
<span style="font-family:'Space Mono',monospace;font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#76767F;margin-left:10px">The Event Specialists</span></td></tr>
<tr><td style="background:#fff;border:1px solid #E2DFD8;border-radius:20px;padding:32px">
<h1 style="margin:0 0 14px;font-family:Archivo,Arial Black,sans-serif;font-size:22px;letter-spacing:-0.01em;color:#0B0B0D">${opts.title}</h1>
<div style="font-size:15px;line-height:1.6">${opts.body}</div>${cta}</td></tr>
<tr><td style="padding:18px 8px 0;font-size:12px;color:#76767F;line-height:1.5">${opts.footer ?? "Wii Event · Montplaisir, Tunis · +216 28 663 001 · <a href='https://wiievent.com' style='color:#5466FF'>wiievent.com</a> · part of <a href='https://wiigroup.co' style='color:#5466FF'>WII GROUP</a>"}</td></tr>
</table></td></tr></table></body></html>`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const templates = {
  rentalRequestAck: (p: { contactName: string; requestNumber: string; startsAt: string; endsAt: string; items: { name: string; quantity: number }[] }) => ({
    subject: `Wii Event — we received your request ${p.requestNumber}`,
    html: layout({
      title: "Request received",
      preheader: `Your rental request ${p.requestNumber} is being reviewed.`,
      body: `<p>Hello ${escapeHtml(p.contactName)},</p><p>Thank you for your request <strong>${p.requestNumber}</strong> for <strong>${escapeHtml(p.startsAt)}</strong> → <strong>${escapeHtml(p.endsAt)}</strong>.</p>
      <ul>${p.items.map((i) => `<li>${i.quantity} × ${escapeHtml(i.name)}</li>`).join("")}</ul><p>Our team checks availability and comes back to you with a quotation shortly.</p>`,
    }),
  }),
  eventBriefAck: (p: { contactName: string; briefNumber: string; title: string }) => ({
    subject: `Wii Event — we received your event inquiry ${p.briefNumber}`,
    html: layout({ title: "Inquiry received", body: `<p>Hello ${escapeHtml(p.contactName)},</p><p>Thank you for telling us about <strong>${escapeHtml(p.title)}</strong>. A producer will contact you to refine the brief and prepare a proposal.</p>` }),
  }),
  quotationSent: (p: { contactName: string; number: string; total: string; validUntil: string; url?: string }) => ({
    subject: `Wii Event — quotation ${p.number}`,
    html: layout({ title: `Quotation ${p.number}`, body: `<p>Hello ${escapeHtml(p.contactName)},</p><p>Please find attached our quotation for a total of <strong>${escapeHtml(p.total)}</strong>, valid until <strong>${escapeHtml(p.validUntil)}</strong>.</p><p>Reply to this email to confirm.</p>`, cta: p.url ? { label: "View quotation", url: p.url } : undefined }),
  }),
  proposalSent: (p: { contactName: string; number: string; title: string; total: string; validUntil: string; url?: string }) => ({
    subject: `Wii Event — proposal ${p.number}: ${p.title}`,
    html: layout({ title: `Proposal ${p.number}`, body: `<p>Hello ${escapeHtml(p.contactName)},</p><p>Attached is our proposal for <strong>${escapeHtml(p.title)}</strong> (total <strong>${escapeHtml(p.total)}</strong>, valid until ${escapeHtml(p.validUntil)}).</p>`, cta: p.url ? { label: "View proposal", url: p.url } : undefined }),
  }),
  invoiceIssued: (p: { contactName: string; number: string; total: string; dueDate: string }) => ({
    subject: `Wii Event — invoice ${p.number}`,
    html: layout({ title: `Invoice ${p.number}`, body: `<p>Hello ${escapeHtml(p.contactName)},</p><p>Please find attached invoice <strong>${p.number}</strong> for <strong>${escapeHtml(p.total)}</strong>, due on <strong>${escapeHtml(p.dueDate)}</strong>.</p>` }),
  }),
  internalNotification: (p: { title: string; body?: string; url?: string }) => ({
    subject: `[Wii Event] ${p.title}`,
    html: layout({ title: escapeHtml(p.title), body: p.body ? `<p>${escapeHtml(p.body)}</p>` : "", cta: p.url ? { label: "Open in admin", url: p.url } : undefined }),
  }),
  userInvite: (p: { fullName: string; url: string; hours: number }) => ({
    subject: "Your Wii Event admin account",
    html: layout({ title: "Welcome to the team", body: `<p>Hello ${escapeHtml(p.fullName)},</p><p>An account was created for you on the Wii Event operations platform. Open the link below and choose your password to get started.</p><p style="font-size:13px;color:#76767F">The link works once and expires after ${p.hours} hour${p.hours === 1 ? "" : "s"}. If it has expired, ask your administrator to send a new one.</p>`, cta: { label: "Set up my account", url: p.url } }),
  }),
  passwordReset: (p: { fullName: string; url: string; hours: number }) => ({
    subject: "Reset your Wii Event password",
    html: layout({ title: "Reset your password", body: `<p>Hello ${escapeHtml(p.fullName)},</p><p>A password reset was requested for your Wii Event account. Open the link below and choose a new password.</p><p style="font-size:13px;color:#76767F">The link works once and expires after ${p.hours} hour${p.hours === 1 ? "" : "s"}. If you did not ask for it, ignore this email: your password stays unchanged.</p>`, cta: { label: "Choose a new password", url: p.url } }),
  }),
};
