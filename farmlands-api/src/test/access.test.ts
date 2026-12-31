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
  });
  expect(register.statusCode, register.body).toBe(201);
  const readToken = () =>
    mailbox.mock.calls.at(-1)?.[0].text?.match(/token=([a-zA-Z0-9_-]+)/)?.[1];
  const token = readToken();
  expect(token).toBeTruthy();
  const verify = await post("verify-email", { token });
  expect(verify.statusCode, verify.body).toBe(200);
  const session = await post("login", { email, password });
  expect(session.statusCode, session.body).toBe(200);
  expect(session.cookies[0].httpOnly).toBe(true);
  const forgot = await post("forgot-password", { email });
  expect(forgot.statusCode, forgot.body).toBe(200);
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
    const sent = await post("otp/send", { phone, purpose });
    expect(sent.statusCode, sent.body).toBe(200);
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
  });
  expect([200, 201], complete.body).toContain(complete.statusCode);
  const login = await post("otp/login", await challenge("LOGIN"));
  expect(login.statusCode, login.body).toBe(200);
});
