/**
 * Sending email (password resets, confirming an address) through Resend. With no RESEND_API_KEY set (like when testing
 * on a computer), the email is written to the log instead of being sent.
 */
export interface MailEnv {
  RESEND_API_KEY?: string;
  /** Who emails come from, e.g. "Dove Dollar <no-reply@dovedollar.com>". */
  MAIL_FROM?: string;
}

export async function sendMail(env: MailEnv, msg: { to: string; subject: string; html: string; text: string }) {
  const from = env.MAIL_FROM || 'Dove Dollar <no-reply@dovedollar.com>';
  if (!env.RESEND_API_KEY) {
    console.log(`[email not sent: no RESEND_API_KEY] to=${msg.to} subject=${msg.subject}\n${msg.text}`);
    return false;
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
  });
  if (!r.ok) {
    console.error('email failed', r.status, (await r.text()).slice(0, 300));
    return false;
  }
  return true;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function resetEmail(link: string, appName: string) {
  const text = `Someone (hopefully you) asked to reset the password for your ${appName} account.

Choose a new password here (this link works for 1 hour, one time):
${link}

If you didn't ask for this, you can ignore this email. Your password won't change.`;
  const html = `<!doctype html><html><body style="margin:0;background:#F4F5FA;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14152B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:20px;padding:32px 28px">
<tr><td style="font-size:30px;text-align:center">🕊️</td></tr>
<tr><td style="font-size:22px;font-weight:800;text-align:center;padding-top:8px">Reset your password</td></tr>
<tr><td style="font-size:15px;line-height:22px;color:#6B6F86;text-align:center;padding:12px 0 24px">Someone (hopefully you) asked to reset the password for your ${esc(appName)} account. Tap the button to choose a new one.</td></tr>
<tr><td align="center"><a href="${esc(link)}" style="display:inline-block;background:#5B4CF0;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:14px">Choose a new password</a></td></tr>
<tr><td style="font-size:13px;line-height:19px;color:#A3A7BC;text-align:center;padding-top:24px">This link works once and expires in 1 hour.<br>If you didn’t ask for this, you can ignore this email. Your password won’t change.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject: `Reset your ${appName} password`, text, html };
}

export function confirmEmail(link: string, appName: string) {
  const text = `Welcome to ${appName}! Please confirm this is your email, so we can help you back in if you ever forget your password:
${link}

This link works for 7 days. If you didn't make an account, you can ignore this email.`;
  const html = `<!doctype html><html><body style="margin:0;background:#F4F5FA;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14152B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:20px;padding:32px 28px">
<tr><td style="font-size:30px;text-align:center">🕊️</td></tr>
<tr><td style="font-size:22px;font-weight:800;text-align:center;padding-top:8px">Welcome to ${esc(appName)}</td></tr>
<tr><td style="font-size:15px;line-height:22px;color:#6B6F86;text-align:center;padding:12px 0 24px">Tap the button to confirm this is your email. That way we can help you back in if you ever forget your password.</td></tr>
<tr><td align="center"><a href="${esc(link)}" style="display:inline-block;background:#5B4CF0;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:14px">Confirm my email</a></td></tr>
<tr><td style="font-size:13px;line-height:19px;color:#73778E;text-align:center;padding-top:24px">This link works for 7 days.<br>If you didn’t make an account, you can ignore this email.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject: `Confirm your email for ${appName}`, text, html };
}
