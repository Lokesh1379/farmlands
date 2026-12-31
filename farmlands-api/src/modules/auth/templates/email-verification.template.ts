interface EmailVerificationTemplateInput {
  firstName: string;
  verificationUrl: string;
  expiresInMinutes: number;
}

export function emailVerificationTemplate(
  input: EmailVerificationTemplateInput,
) {
  const { firstName, verificationUrl, expiresInMinutes } = input;

  const safeFirstName = firstName.replace(/[<>&"']/g, "");
  const safeUrl = verificationUrl
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;");

  return {
    subject: "Verify your FarmLand account",

    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:0;background:#f5f7f2;font-family:Arial,sans-serif;">
          <div style="max-width:600px;margin:40px auto;background:#ffffff;border-radius:12px;overflow:hidden;">
            <div style="background:#166534;padding:28px;text-align:center;color:#ffffff;">
              <h1 style="margin:0;">FarmLand</h1>
              <p style="margin:8px 0 0;">Growing together, connecting directly.</p>
            </div>

            <div style="padding:36px 30px;color:#27272a;">
              <h2>Hello ${safeFirstName}!</h2>

              <p>
                Welcome to FarmLand. We're excited to have you join
                our farming community.
              </p>

              <p>
                Please verify your email address to activate your account.
              </p>

              <div style="text-align:center;margin:32px 0;">
                <a
                  href="${safeUrl}"
                  style="background:#166534;color:#ffffff;padding:14px 28px;
                  text-decoration:none;border-radius:8px;font-weight:bold;"
                >
                  Verify My Email
                </a>
              </div>

              <p>
                This verification link expires in
                <strong>${expiresInMinutes} minutes</strong>.
              </p>

              <p style="font-size:13px;color:#71717a;">
                If you did not create a FarmLand account, you can ignore
                this email.
              </p>
            </div>

            <div style="padding:20px;text-align:center;background:#fafafa;
            color:#71717a;font-size:12px;">
              © ${new Date().getFullYear()} FarmLand. All rights reserved.
            </div>
          </div>
        </body>
      </html>
    `,

    text: `
Hello ${safeFirstName}!

Welcome to FarmLand.

Verify your email using this link:
${verificationUrl}

This link expires in ${expiresInMinutes} minutes.

If you did not create a FarmLand account, ignore this email.
    `.trim(),
  };
}
