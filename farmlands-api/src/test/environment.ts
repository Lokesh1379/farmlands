// Override inherited settings before importing application modules.
Object.assign(process.env, {
  SMS_PROVIDER: "MOCK",
  MSG91_AUTH_KEY: "",
  MSG91_TEMPLATE_ID: "",
  NODE_ENV: "test",
  TRUSTED_PROXY_IP: "",
  MONGODB_URI: "mongodb://127.0.0.1:1/unused",
  GOOGLE_CLIENT_ID: "test",
  FRONTEND_URL: "http://localhost:3000",
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: "1",
  SMTP_USER: "test",
  SMTP_PASSWORD: "test",
  SMTP_FROM_EMAIL: "test@example.invalid",
  OTP_HASH_SECRET: "test-only-secret-000000000000000000000000",
});
