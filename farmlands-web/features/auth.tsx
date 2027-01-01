import { useErrorMessage } from "@/lib/localized-error";
import { useLocale, useTranslate } from "@/lib/i18n";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { toast } from "sonner";
import { choice, f, Form, type Field } from "@/components/forms";
import { useUI } from "@/lib/ui";
import { call, label, type Row } from "@/lib/api";
const roles = ["CUSTOMER", "FARMER", "FACTORY", "ORGANIZATION", "EXPERT"];
const names = [f("firstName"), f("lastName")];
const email = f("email", "Email", "email"),
  password = f("password", "Password", "password"),
  confirm = f("confirmPassword", "Confirm password", "password");
const phone = {
  ...f("phone", "Mobile number", "tel"),
  placeholder: "+919876543210",
};
const role = choice("role", roles, "Account type");
const flows: Record<string, [string, Field[]]> = {
  "Sign in": ["login", [email, password]],
  "Create account": ["register", [...names, email, role, password]],
  "Forgot password": ["forgot-password", [email]],
  "Reset password": [
    "reset-password",
    [f("newPassword", "New password", "password"), confirm],
  ],
  "Change password": [
    "change-password",
    [
      f("currentPassword", "Current password", "password"),
      f("newPassword", "New password", "password"),
      confirm,
    ],
  ],
  "Verify email": ["verify-email", []],
  "Resend verification": ["resend-email-verification", [email]],
  "Accept invitation": ["admin/invitations/accept", [password, confirm]],
  "Mobile sign in": ["otp/send", [phone]],
  "Mobile registration": ["otp/send", [phone]],
  "Verify mobile": ["phone/verification/send", [phone]],
  "Mobile recovery": ["forgot-password/phone", [phone]],
  "Finish registration": ["register/complete", [...names, role]],
};
const otp: Record<string, string> = {
  "Mobile sign in": "otp/login",
  "Mobile registration": "otp/verify-registration",
  "Verify mobile": "phone/verification/verify",
  "Mobile recovery": "forgot-password/phone/verify",
};
export const isAuth = (name: string) => name in flows || name === "Link Google";
export function Auth() {
  const tr = useTranslate();
  const describeError = useErrorMessage();
  const { locale } = useLocale();
  const { open, panel, user } = useUI(),
    client = useQueryClient();
  const name = panel!.name,
    data = panel?.data || {};
  const [path, fields] = flows[name] || ["", []];
  const [challenge, setChallenge] = useState("");
  const [googleRole, setGoogleRole] = useState("CUSTOMER");
  const id = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  async function done(message: string) {
    await client.invalidateQueries({ queryKey: ["auth/me"] });
    toast.success(tr(message));
    open(data.next as string | undefined);
  }
  return (
    <>
      {[
        "Create account",
        "Change password",
        "Reset password",
        "Accept invitation",
      ].includes(name) && (
        <p>
          {tr(
            "Use at least 8 characters, including upper and lower case letters and a number.",
          )}
        </p>
      )}
      {path && (
        <Form
          key={name + challenge}
          fields={
            challenge
              ? [{ ...f("otp", "Six-digit code"), placeholder: "000000" }]
              : fields
          }
          submit={challenge ? "Verify code" : name}
          initial={data}
          save={async (values) => {
            const endpoint = challenge ? otp[name] : path;
            const result = await call(
              endpoint.startsWith("admin/") ? endpoint : "auth/" + endpoint,
              "POST",
              {
                ...values,
                ...(["register", "register/complete"].includes(endpoint)
                  ? { preferredLanguage: locale }
                  : {}),
                ...(challenge ? { challengeId: challenge } : {}),
                ...(path === "otp/send" && !challenge
                  ? {
                      purpose: name === "Mobile sign in" ? "LOGIN" : "REGISTER",
                    }
                  : {}),
                ...(data.token ? { token: data.token } : {}),
                ...(data.registrationToken
                  ? { registrationToken: data.registrationToken }
                  : {}),
              },
            );
            if ((result.user as Row)?.verificationEmailSent === false) {
              open("Resend verification", { email: values.email });
              toast.error(
                tr(
                  "Verification email was not sent. Check delivery settings before retrying.",
                ),
              );
              return;
            }
            if (result.challengeId) {
              setChallenge(String(result.challengeId));
              toast.success(tr("Check your phone for the code"));
              return;
            }
            if (result.registrationToken)
              return open("Finish registration", {
                registrationToken: result.registrationToken,
              });
            if (result.resetToken)
              return open("Reset password", { token: result.resetToken });
            if (
              [
                "Forgot password",
                "Create account",
                "Resend verification",
              ].includes(name)
            ) {
              toast.success(tr("Check your inbox to continue"));
              open("Sign in");
              return;
            }
            if (data.token) history.replaceState(null, "", "/");
            await done(
              name === "Sign in"
                ? "Welcome back"
                : String(result.message || "Account updated"),
            );
          }}
        />
      )}
      {challenge && (
        <button
          className="text"
          onClick={async () => {
            try {
              const res = await call(
                name === "Verify mobile"
                  ? "auth/phone/verification/resend"
                  : "auth/otp/resend",
                "POST",
                { challengeId: challenge },
              );
              setChallenge(String(res.challengeId || challenge));
              toast.success(tr("Another code was sent"));
            } catch (e) {
              toast.error(describeError(e));
            }
          }}
        >
          {tr("Resend code")}
        </button>
      )}
      {id && ["Sign in", "Create account", "Link Google"].includes(name) && (
        <div className="stack">
          {name === "Create account" && (
            <label>
              {tr("Google account type")}
              <select
                value={googleRole}
                onChange={(e) => setGoogleRole(e.target.value)}
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {tr(label(r))}
                  </option>
                ))}
              </select>
            </label>
          )}
          <GoogleOAuthProvider clientId={id}>
            <GoogleLogin
              onSuccess={async (r) => {
                try {
                  await call(
                    user ? "auth/link-google" : "auth/google",
                    "POST",
                    {
                      idToken: r.credential,
                      ...(name === "Create account"
                        ? { role: googleRole, preferredLanguage: locale }
                        : {}),
                    },
                  );
                  await done("Google account connected");
                } catch (e) {
                  toast.error(describeError(e));
                }
              }}
              onError={() => toast.error(tr("Google sign-in failed"))}
            />
          </GoogleOAuthProvider>
        </div>
      )}
      {!user && (
        <div className="links">
          {(name === "Sign in"
            ? [
                "Create account",
                "Forgot password",
                "Mobile sign in",
                "Resend verification",
              ]
            : name === "Create account"
              ? ["Sign in", "Mobile registration"]
              : name === "Forgot password"
                ? ["Sign in", "Mobile recovery"]
                : ["Sign in"]
          ).map((t) => (
            <button key={t} onClick={() => open(t, { next: data.next })}>
              {tr(t)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
