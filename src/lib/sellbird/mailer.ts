export interface MailSendResult {
  sent: boolean;
  mode: "resend" | "dry_run";
  error?: string;
}

export async function sendOutreachEmail(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<MailSendResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.SELLBIRD_FROM_EMAIL?.trim() || "outreach@localhost.local";

  if (!resendKey) {
    return { sent: false, mode: "dry_run" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [params.to],
        subject: params.subject,
        text: params.body,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        sent: false,
        mode: "resend",
        error: `Resend HTTP ${res.status}: ${errText.slice(0, 120)}`,
      };
    }

    return { sent: true, mode: "resend" };
  } catch (err) {
    return {
      sent: false,
      mode: "resend",
      error: err instanceof Error ? err.message : "Email send failed",
    };
  }
}
