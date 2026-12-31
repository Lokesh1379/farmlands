import nodemailer from "nodemailer";
import { env } from "../../config/env.js";

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASSWORD,
  },
});

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  if (
    env.NODE_ENV === "development" &&
    process.env.FARMLAND_DEMO_MAIL === "1" &&
    env.SMTP_HOST === "127.0.0.1"
  ) {
    console.info("Local demo mail", input.subject, input.text);
    return;
  }
  if (env.SMTP_HOST === "disabled") throw new Error("SMTP is disabled");
  await transporter.sendMail({
    from: {
      name: env.SMTP_FROM_NAME,
      address: env.SMTP_FROM_EMAIL,
    },
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
}

export async function verifyEmailConnection(): Promise<boolean> {
  try {
    await transporter.verify();
    return true;
  } catch (error) {
    console.error("SMTP connection verification failed:", error);
    return false;
  }
}
