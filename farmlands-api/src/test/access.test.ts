import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { buildApp } from "../app.js";
import * as emailService from "../modules/auth/email.service.js";
import * as smsService from "../modules/auth/sms/sms.service.js";

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});
afterAll(async () => {
  await app.close();
});
const post = (endpoint: string, payload: object) =>
  app.inject({ url: "/api/v1/auth/" + endpoint, method: "POST", payload });
it("creates an email account, verifies it, logs in and resets the password", async () => {
  const email = "buyer@example.test",
    password = "OnlyForTests82!";
  const mailbox = vi
    .spyOn(emailService, "sendEmail")
    .mockResolvedValue(undefined);
  const register = await post("register", {
    firstName: "Demo",
    lastName: "Customer",
    role: "CUSTOMER",
    email,
    password,
    preferredLanguage: "te",
  });
  expect(register.statusCode, register.body).toBe(201);
  expect(mailbox.mock.calls.at(-1)?.[0].subject).toContain("ధ్రువీకరించండి");
  expect(mailbox.mock.calls.at(-1)?.[0].text).toContain("lang=te");
  const readToken = () =>
    mailbox.mock.calls.at(-1)?.[0].text?.match(/token=([a-zA-Z0-9_-]+)/)?.[1];
  const token = readToken();
  expect(token).toBeTruthy();
  const verify = await post("verify-email", { token });
  expect(verify.statusCode, verify.body).toBe(200);
  const session = await post("login", { email, password });
  expect(session.statusCode, session.body).toBe(200);
  expect(session.cookies[0].httpOnly).toBe(true);
  const profileUrl = "/api/v1/users/me/profile";
  const cookies = { farmland_session: session.cookies[0].value };
  const profile = await app.inject({ method: "GET", url: profileUrl, cookies });
  expect(profile.json().data.profile.preferredLanguage).toBe("te");
  const invalid = await app.inject({ method: "PATCH", url: profileUrl, cookies, payload: { preferredLanguage: "xx" } });
  expect(invalid.statusCode).toBe(400);
  const patch = await app.inject({ method: "PATCH", url: profileUrl, cookies, payload: { preferredLanguage: "ml" } });
  expect(patch.statusCode, patch.body).toBe(200);
  const otherSession = await post("login", { email, password });
  const otherProfile = await app.inject({ method: "GET", url: profileUrl, cookies: { farmland_session: otherSession.cookies[0].value } });
  expect(otherProfile.json().data.profile.preferredLanguage).toBe("ml");
  const forgot = await post("forgot-password", { email });
  expect(forgot.statusCode, forgot.body).toBe(200);
  expect(mailbox.mock.calls.at(-1)?.[0].subject).toContain("പാസ്‌വേഡ്");
  expect(mailbox.mock.calls.at(-1)?.[0].text).toContain("lang=ml");
  const newPassword = "NewPassword893";
  const reset = await post("reset-password", {
    token: readToken(),
    newPassword,
    confirmPassword: newPassword,
  });
  expect(reset.statusCode, reset.body).toBe(200);
  expect(
    (await post("login", { email, password: newPassword })).statusCode,
  ).toBe(200);
});
it("completes mobile registration and phone sign-in", async () => {
  const phone = "+919000000001";
  const sms = vi
    .spyOn(smsService, "sendOTPViaSMS")
    .mockResolvedValue({ provider: "TEST", success: true });
  async function challenge(purpose: string) {
    const sent = await app.inject({url: "/api/v1/auth/otp/send", method: "POST", payload: { phone, purpose }, headers: { "accept-language": "ta" }});
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sms.mock.calls.at(-1)?.[0].locale).toBe("ta");
    return {
      challengeId: sent.json().data.challengeId,
      otp: sms.mock.calls.at(-1)![0].otp,
    };
  }
  const verified = await post(
    "otp/verify-registration",
    await challenge("REGISTER"),
  );
  expect(verified.statusCode, verified.body).toBe(200);
  const complete = await post("register/complete", {
    registrationToken: verified.json().data.registrationToken,
    firstName: "Farm",
    lastName: "Tester",
    role: "FARMER",
    preferredLanguage: "ta",
  });
  expect([200, 201], complete.body).toContain(complete.statusCode);
  const login = await post("otp/login", await challenge("LOGIN"));
  expect(login.statusCode, login.body).toBe(200);
  const preferred = await app.inject({url: "/api/v1/users/me/profile", cookies: {farmland_session: login.cookies[0].value}});
  expect(preferred.json().data.profile.preferredLanguage).toBe("ta");
});
