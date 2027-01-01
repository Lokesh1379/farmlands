import { normalizeLocale } from "../../localization/locale.js";
import type { FastifyPluginAsync } from "fastify";
import { registerSchema } from "./schemas/register.schema.js";
import { verifyEmailSchema } from "./schemas/verify-email.schema.js";
import { verifyEmailAddress } from "./verification.service.js";
import {
  registerWithEmailPassword,
  RegistrationConflictError,
} from "./registration.service.js";
import { loginSchema } from "./schemas/login.schema.js";
import {
  loginWithEmailPassword,
  InvalidCredentialsError,
  AccountNotActiveError,
} from "./login.service.js";
import { requireAuth } from "./auth.middleware.js";
import { revokeSession } from "./session.service.js";
import { revokeAllUserSessions } from "./session.service.js";
import { forgotPasswordSchema } from "./schemas/forgot-password.schema.js";
import { requestPasswordReset } from "./services/password-reset.service.js";
import {
  changePasswordSchema,
  resetPasswordSchema,
} from "./schemas/reset-password.schema.js";
import { resetPassword } from "./services/password-reset.service.js";
import { googleLoginSchema } from "./schemas/google-login.schema.js";
import { loginWithGoogle } from "./google-auth.service.js";
import { linkGoogleAccountSchema } from "./schemas/link-google-account.schema.js";
import { linkGoogleAccount } from "./google-auth.service.js";
import { sendOTPSchema } from "./otp-send.schema.js";
import {
  createOTPChallenge,
  resendOTPChallenge,
  OTPServiceError,
} from "./otp-challenge.service.js";
import { Types } from "mongoose";
import { getUserSessions } from "./session.service.js";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { revokeUserSession } from "./session.service.js";
import { verifyOTPSchema } from "./otp-verify.schema.js";
import { verifyOTPChallenge } from "./otp-challenge.service.js";
import { verifyRegistrationOTP } from "./otp-registration.service.js";
import { completeRegistrationSchema } from "./complete-registration.schema.js";
import {
  completeOTPRegistration,
  OTPRegistrationConflictError,
} from "./otp-completion.service.js";
import { phoneLoginSchema } from "./schemas/phone-login.schema.js";
import User from "../users/user.model.js";
import { UserStatus } from "../users/user.types.js";
import { OTPPurpose } from "./otp-challenge.types.js";
import { phoneVerificationSendSchema } from "./schemas/phone-verification-send.schema.js";

import {
  loginWithPhoneOTP,
  InvalidPhoneOTPCredentialsError,
  PhoneOTPAccountNotActiveError,
} from "./phone-login.service.js";
import { RegistrationTokenError } from "./registration-token.service.js";
import { phoneVerificationSchema } from "./schemas/phone-verification.schema.js";

import {
  verifyAndLinkPhone,
  PhoneVerificationError,
} from "./phone-verification.service.js";
import OTPChallenge from "./otp-challenge.model.js";
import { otpResendSchema } from "./schemas/otp-resend.schema.js";
import { phonePasswordResetSchema } from "./schemas/phone-password-reset.schema.js";

import { verifyPhonePasswordResetOTP } from "./services/password-reset.service.js";
import { phonePasswordResetRequestSchema } from "./schemas/phone-password-reset-request.schema.js";

import { requestPhonePasswordReset } from "./services/password-reset.service.js";
import { createAuditLog } from "../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../audit/audit.types.js";
import { resendEmailVerification } from "./email-verification-resend.service.js";
import { EmailVerificationCooldownError } from "./verification.service.js";
import { resendEmailVerificationSchema } from "./schemas/resend-email-verification.schema.js";
import {
  changeUserPassword,
  ChangePasswordError,
} from "./change-password.service.js";

const authRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    "/register",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      const validation = registerSchema.safeParse(request.body);

      if (!validation.success) {
        return reply.status(400).send({
          success: false,
          message: "Validation failed",
          errors: validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        });
      }

      try {
        const user = await registerWithEmailPassword(validation.data, {
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"],
        });

        return reply.status(201).send({
          success: true,
          message: "Account created successfully. Please verify your email.",
          data: {
            user,
          },
        });
      } catch (error) {
        if (error instanceof RegistrationConflictError) {
          return reply.status(409).send({
            success: false,
            message: error.message,
          });
        }

        request.log.error(error, "User registration failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to complete registration",
        });
      }
    },
  );

  app.post(
    "/verify-email",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      // Validate request body.
      const validation = verifyEmailSchema.safeParse(request.body);

      if (!validation.success) {
        return reply.status(400).send({
          success: false,
          message: "Invalid verification request",
          errors: validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        });
      }

      try {
        const verified = await verifyEmailAddress(validation.data.token, {
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"] ?? null,
        });

        if (!verified) {
          return reply.status(400).send({
            success: false,
            message: "Verification link is invalid, expired, or already used",
          });
        }

        return reply.status(200).send({
          success: true,
          message:
            "Email verified successfully. Your FarmLand account is now active.",
        });
      } catch (error) {
        request.log.error(error, "Email verification failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to verify email. Please try again.",
        });
      }
    },
  );

  app.post(
    "/resend-email-verification",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = resendEmailVerificationSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Please provide a valid email address",
        });
      }

      try {
        const result = await resendEmailVerification(parsed.data.email);
        console.log(result);
        switch (result) {
          case "EMAIL_NOT_REGISTERED":
            return reply.code(404).send({
              success: false,
              message: "This email address is not registered.",
            });

          case "EMAIL_ALREADY_VERIFIED":
            return reply.code(400).send({
              success: false,
              message: "This email address is already verified.",
            });

          case "EMAIL_SENT":
            return reply.code(200).send({
              success: true,
              message: "Verification email sent successfully.",
            });
        }
      } catch (error) {
        if (error instanceof EmailVerificationCooldownError) {
          return reply.code(429).send({
            success: false,
            message:
              "Please wait 60 seconds before requesting another verification email.",
          });
        }
        request.log.error(
          { err: error },
          "Failed to process email verification resend",
        );

        return reply.code(500).send({
          success: false,
          message: "Unable to process your request. Please try again later.",
        });
      }
    },
  );

  app.post(
    "/login",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      // Validate login request.
      const validation = loginSchema.safeParse(request.body);

      if (!validation.success) {
        return reply.status(400).send({
          success: false,
          message: "Validation failed",
          errors: validation.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        });
      }

      try {
        const result = await loginWithEmailPassword(validation.data, {
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"],
        });
        // Set secure HTTP-only session cookie.
        reply.setCookie("farmland_session", result.session.token, {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          expires: result.session.expiresAt,
        });

        // Never expose the session token in JSON.
        return reply.status(200).send({
          success: true,
          message: "Login successful",
          data: {
            user: result.user,
            session: {
              id: result.session.id,
              expiresAt: result.session.expiresAt,
            },
          },
        });
      } catch (error) {
        if (error instanceof InvalidCredentialsError) {
          return reply.status(401).send({
            success: false,
            message: error.message,
          });
        }

        if (error instanceof AccountNotActiveError) {
          return reply.status(403).send({
            success: false,
            message: error.message,
          });
        }

        request.log.error(error, "Login failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to complete login",
        });
      }
    },
  );

  app.get(
    "/me",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      if (!request.user || !request.session) {
        return reply.status(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      return reply.status(200).send({
        success: true,
        message: "Authenticated user retrieved successfully",
        data: {
          user: request.user,
          session: {
            id: request.session._id,
            expiresAt: request.session.expiresAt,
            lastSeenAt: request.session.lastSeenAt,
          },
        },
      });
    },
  );

  app.post(
    "/logout",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      try {
        const token = request.cookies?.farmland_session;

        if (!token) {
          return reply.status(401).send({
            success: false,
            message: "Authentication required",
          });
        }

        // Revoke the current session.
        const revoked = await revokeSession(token);

        if (!revoked) {
          return reply.status(401).send({
            success: false,
            message: "Session is no longer active",
          });
        }

        // Clear the browser cookie.
        reply.clearCookie("farmland_session", {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
        });

        // Record successful logout.
        // Audit failure must not interrupt logout.
        if (!request.user) {
          request.log.error("Authenticated user missing during logout audit");
        } else {
          try {
            const userObjectId = new mongoose.Types.ObjectId(request.user._id);

            await createAuditLog({
              actor: {
                userId: userObjectId,
                role: request.user.role,
              },
              action: AuditAction.USER_LOGOUT,
              target: {
                resourceType: "AUTHENTICATION",
                resourceId: userObjectId,
              },
              status: AuditStatus.SUCCESS,
              metadata: {
                reason: "LOGOUT_SUCCESS",
              },
              ipAddress: request.ip,
              userAgent: request.headers["user-agent"] ?? null,
            });
          } catch (auditError) {
            request.log.error(auditError, "Logout audit logging failed");
          }
        }

        return reply.status(200).send({
          success: true,
          message: "Logged out successfully",
        });
      } catch (error) {
        request.log.error(error, "Logout failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to complete logout",
        });
      }
    },
  );

  app.post(
    "/logout-all",
    {
      preHandler: [requireAuth],
    },
    async (request, reply) => {
      try {
        if (!request.user) {
          return reply.status(401).send({
            success: false,
            message: "Authentication required",
          });
        }

        const userObjectId = new mongoose.Types.ObjectId(request.user._id);

        const revokedCount = await revokeAllUserSessions(userObjectId);

        // Clear the current browser cookie.
        reply.clearCookie("farmland_session", {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
        });

        // Record successful logout from all devices.
        // Audit failure must not interrupt logout.
        try {
          await createAuditLog({
            actor: {
              userId: userObjectId,
              role: request.user.role,
            },
            action: AuditAction.USER_LOGOUT_ALL,
            target: {
              resourceType: "AUTHENTICATION",
              resourceId: userObjectId,
            },
            status: AuditStatus.SUCCESS,
            metadata: {
              reason: "LOGOUT_ALL_SUCCESS",
              revokedSessions: revokedCount,
            },
            ipAddress: request.ip,
            userAgent: request.headers["user-agent"] ?? null,
          });
        } catch (auditError) {
          request.log.error(auditError, "Logout all audit logging failed");
        }

        return reply.status(200).send({
          success: true,
          message: "Logged out from all devices successfully",
          data: {
            revokedSessions: revokedCount,
          },
        });
      } catch (error) {
        request.log.error(error, "Logout all devices failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to log out from all devices",
        });
      }
    },
  );

  app.post(
    "/forgot-password",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = forgotPasswordSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          message: "Please provide a valid email address",
          errors: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        await requestPasswordReset(parsed.data.email);

        return reply.status(200).send({
          success: true,
          message:
            "If an account exists with this email, you will receive password reset instructions.",
        });
      } catch (error) {
        request.log.error(error, "Forgot password request failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to process your request. Please try again later.",
        });
      }
    },
  );

  app.post(
    "/reset-password",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = resetPasswordSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          message: "Invalid password reset details",
          errors: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        const resetResult = await resetPassword(
          parsed.data.token,
          parsed.data.newPassword,
        );

        if (!resetResult) {
          return reply.status(400).send({
            success: false,
            message: "Invalid or expired password reset link",
          });
        }

        // Record successful password reset.
        try {
          const userObjectId = new mongoose.Types.ObjectId(resetResult.userId);

          await createAuditLog({
            actor: {
              userId: userObjectId,
              role: null,
            },
            action: AuditAction.PASSWORD_RESET,
            target: {
              resourceType: "AUTHENTICATION",
              resourceId: userObjectId,
            },
            status: AuditStatus.SUCCESS,
            metadata: {
              provider: "EMAIL_PASSWORD",
              method: resetResult.method,
              reason: "PASSWORD_RESET_SUCCESS",
            },
            ipAddress: request.ip,
            userAgent: request.headers["user-agent"] ?? null,
          });
        } catch (auditError) {
          request.log.error(auditError, "Password reset audit logging failed");
        }

        return reply.status(200).send({
          success: true,
          message:
            "Password reset successfully. Please log in with your new password.",
        });
      } catch (error) {
        request.log.error(error, "Password reset failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to reset password. Please try again later.",
        });
      }
    },
  );

  app.get(
    "/sessions",
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      try {
        if (!request.user || !request.session) {
          return reply.status(401).send({
            success: false,
            message: "Authentication required",
          });
        }

        const sessions = await getUserSessions(
          new Types.ObjectId(request.user._id),
          request.session._id,
        );

        return reply.status(200).send({
          success: true,
          message: "Active sessions retrieved successfully",
          data: {
            sessions,
            total: sessions.length,
          },
        });
      } catch (error) {
        request.log.error(error, "Get user sessions failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to retrieve active sessions",
        });
      }
    },
  );

  app.delete(
    "/sessions/:sessionId",
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      try {
        if (!request.user || !request.session) {
          return reply.status(401).send({
            success: false,
            message: "Authentication required",
          });
        }

        const { sessionId } = request.params as {
          sessionId: string;
        };

        if (sessionId === request.session._id) {
          return reply.status(400).send({
            success: false,
            message: "Use the logout endpoint to revoke your current session",
          });
        }

        const revoked = await revokeUserSession(
          new Types.ObjectId(request.user._id),
          sessionId,
        );

        if (!revoked) {
          return reply.status(404).send({
            success: false,
            message: "Active session not found",
          });
        }

        return reply.status(200).send({
          success: true,
          message: "Device session revoked successfully",
        });
      } catch (error) {
        request.log.error(error, "Revoke device session failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to revoke device session",
        });
      }
    },
  );

  app.post(
    "/google",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = googleLoginSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          message: "Invalid Google authentication details",
          errors: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        const result = await loginWithGoogle({
          idToken: parsed.data.idToken,
          role: parsed.data.role,
          preferredLanguage: parsed.data.preferredLanguage,
          deviceName: "Web Browser",
          userAgent: request.headers["user-agent"],
          ipAddress: request.ip,
        });

        reply.setCookie("farmland_session", result.session.token, {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          expires: result.session.expiresAt,
        });

        return reply.status(200).send({
          success: true,
          message: "Google authentication successful",
          data: {
            user: result.user,
            session: {
              id: result.session.id,
              expiresAt: result.session.expiresAt,
            },
          },
        });
      } catch (error) {
        if (error instanceof Error) {
          switch (error.message) {
            case "INVALID_GOOGLE_TOKEN":
              return reply.status(401).send({
                success: false,
                message: "Invalid or expired Google token",
              });

            case "ROLE_SELECTION_REQUIRED":
              return reply.status(400).send({
                success: false,
                message: "Please select your FarmLand account role",
              });

            case "ACCOUNT_LINKING_REQUIRED":
              return reply.status(409).send({
                success: false,
                message:
                  "An account already exists with this email. Please log in using your existing authentication method.",
              });

            case "ACCOUNT_NOT_ACTIVE":
              return reply.status(403).send({
                success: false,
                message: "Your account is not active",
              });
          }
        }

        request.log.error(error, "Google authentication failed");

        return reply.status(500).send({
          success: false,
          message: "Google authentication failed. Please try again later.",
        });
      }
    },
  );

  app.post(
    "/link-google",
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.status(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      const parsed = linkGoogleAccountSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          message: "Invalid Google authentication details",
          errors: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        await linkGoogleAccount(
          new Types.ObjectId(request.user._id),
          parsed.data.idToken,
        );

        return reply.status(200).send({
          success: true,
          message: "Google account linked successfully",
        });
      } catch (error) {
        if (error instanceof Error) {
          switch (error.message) {
            case "INVALID_GOOGLE_TOKEN":
              return reply.status(401).send({
                success: false,
                message: "Invalid or expired Google token",
              });

            case "ACCOUNT_NOT_FOUND":
              return reply.status(404).send({
                success: false,
                message: "FarmLand account not found or inactive",
              });

            case "GOOGLE_EMAIL_MISMATCH":
              return reply.status(403).send({
                success: false,
                message: "Google email must match your FarmLand account email",
              });

            case "GOOGLE_ALREADY_LINKED":
              return reply.status(409).send({
                success: false,
                message: "Google account is already linked",
              });

            case "GOOGLE_ACCOUNT_ALREADY_LINKED":
              return reply.status(409).send({
                success: false,
                message:
                  "This Google account belongs to another FarmLand account",
              });

            case "GOOGLE_PROVIDER_ALREADY_CONNECTED":
              return reply.status(409).send({
                success: false,
                message: "A Google account is already connected",
              });
          }
        }

        request.log.error(error, "Google account linking failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to link Google account",
        });
      }
    },
  );
  app.post(
    "/otp/send",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = sendOTPSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const { phone, purpose } = parsed.data;

        const challenge = await createOTPChallenge({
          destination: phone,
          purpose,
          locale: normalizeLocale(request.headers["accept-language"]),
        });

        return reply.code(200).send({
          success: true,
          message: "OTP sent successfully",
          data: {
            challengeId: challenge.challengeId,
            expiresAt: challenge.expiresAt,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          return reply.code(429).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error);

        return reply.code(500).send({
          success: false,
          message: "Unable to send OTP. Please try again later.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/otp/verify",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = verifyOTPSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const { challengeId, otp } = parsed.data;

        const result = await verifyOTPChallenge(challengeId, otp);

        return reply.code(200).send({
          success: true,
          message: "OTP verified successfully",
          data: {
            verified: result.verified,
            phone: `${result.destination.slice(0, 3)}******${result.destination.slice(-2)}`,
            purpose: result.purpose,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          return reply.code(400).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error);

        return reply.code(500).send({
          success: false,
          message: "Unable to verify OTP. Please try again later.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/otp/verify-registration",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = verifyOTPSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const { challengeId, otp } = parsed.data;

        const result = await verifyRegistrationOTP(challengeId, otp);

        return reply.code(200).send({
          success: true,
          message: "Phone number verified successfully",
          data: {
            verified: result.verified,
            registrationToken: result.registrationToken,
            expiresAt: result.expiresAt,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          return reply.code(400).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error);

        return reply.code(500).send({
          success: false,
          message: "Unable to verify phone number. Please try again later.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/register/complete",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = completeRegistrationSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const result = await completeOTPRegistration(parsed.data, {
          deviceName: "Web Browser",
          userAgent: request.headers["user-agent"],
          ipAddress: request.ip,
        });

        reply.setCookie("farmland_session", result.session.token, {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          expires: result.session.expiresAt,
        });

        return reply.code(201).send({
          success: true,
          message: "FarmLand account created successfully",
          data: {
            user: result.user,
            session: {
              id: result.session.id,
              expiresAt: result.session.expiresAt,
            },
          },
        });
      } catch (error) {
        if (error instanceof RegistrationTokenError) {
          return reply.code(400).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        if (error instanceof OTPRegistrationConflictError) {
          return reply.code(409).send({
            success: false,
            message: error.message,
            error: {
              code: "REGISTRATION_CONFLICT",
            },
          });
        }

        request.log.error(error, "Phone registration failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to complete registration. Please try again.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/otp/login",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = phoneLoginSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const result = await loginWithPhoneOTP(parsed.data, {
          deviceName: "Web Browser",
          userAgent: request.headers["user-agent"],
          ipAddress: request.ip,
        });

        reply.setCookie("farmland_session", result.session.token, {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          expires: result.session.expiresAt,
        });

        return reply.code(200).send({
          success: true,
          message: "Phone login successful",
          data: {
            user: result.user,
            session: {
              id: result.session.id,
              expiresAt: result.session.expiresAt,
            },
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          const statusCode = [
            "OTP_RATE_LIMIT_EXCEEDED",
            "OTP_RESEND_COOLDOWN",
          ].includes(error.code)
            ? 429
            : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }
        if (error instanceof InvalidPhoneOTPCredentialsError) {
          return reply.code(401).send({
            success: false,
            message: error.message,
            error: {
              code: "INVALID_CREDENTIALS",
            },
          });
        }

        if (error instanceof PhoneOTPAccountNotActiveError) {
          return reply.code(403).send({
            success: false,
            message: error.message,
            error: {
              code: "ACCOUNT_NOT_ACTIVE",
            },
          });
        }

        request.log.error(error, "Phone OTP login failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to complete phone login. Please try again.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/phone/verification/send",
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      const parsed = phoneVerificationSendSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const phone = parsed.data.phone;

        const user = await User.findById(request.user._id);

        if (!user || user.status !== UserStatus.ACTIVE) {
          return reply.code(403).send({
            success: false,
            message: "Your account is not active",
          });
        }

        if (user.phone === phone && user.isPhoneVerified) {
          return reply.code(409).send({
            success: false,
            message: "This phone number is already verified",
            error: {
              code: "PHONE_ALREADY_VERIFIED",
            },
          });
        }

        const existingPhone = await User.findOne({
          phone,
          _id: { $ne: user._id },
        });

        if (existingPhone) {
          return reply.code(409).send({
            success: false,
            message: "This phone number is already linked to another account",
            error: {
              code: "PHONE_ALREADY_REGISTERED",
            },
          });
        }

        const challenge = await createOTPChallenge({
          destination: parsed.data.phone,
          purpose: OTPPurpose.VERIFY_PHONE,
          locale: normalizeLocale(request.headers["accept-language"]),
          userId: new Types.ObjectId(request.user._id),
        });

        return reply.code(200).send({
          success: true,
          message: "Phone verification OTP sent successfully",
          data: {
            challengeId: challenge.challengeId,
            expiresAt: challenge.expiresAt,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          return reply.code(429).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "Phone verification OTP request failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to send phone verification OTP",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/phone/verification/verify",
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      const parsed = phoneVerificationSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const result = await verifyAndLinkPhone({
          userId: new Types.ObjectId(request.user._id),
          challengeId: parsed.data.challengeId,
          otp: parsed.data.otp,
          ipAddress: request.ip,
          userAgent: request.headers["user-agent"] ?? null,
        });
        return reply.code(200).send({
          success: true,
          message: "Phone number verified and linked successfully",
          data: {
            verified: result.verified,
            phone: result.phone,
            isPhoneVerified: result.isPhoneVerified,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          const statusCode = [
            "OTP_RATE_LIMIT_EXCEEDED",
            "OTP_RESEND_COOLDOWN",
            "OTP_MAX_ATTEMPTS",
            "OTP_MAX_RESENDS",
          ].includes(error.code)
            ? 429
            : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }
        if (error instanceof PhoneVerificationError) {
          const statusCode =
            error.code === "ACCOUNT_NOT_ACTIVE"
              ? 403
              : error.code === "USER_NOT_FOUND"
                ? 404
                : 409;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "Phone verification failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to verify phone number. Please try again.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/phone/verification/resend",
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      if (!request.user) {
        return reply.code(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      const parsed = otpResendSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const challenge = await OTPChallenge.findById(parsed.data.challengeId);

        // Do not reveal whether another account owns the challenge.
        if (
          !challenge ||
          challenge.purpose !== OTPPurpose.VERIFY_PHONE ||
          !challenge.userId ||
          !challenge.userId.equals(new Types.ObjectId(request.user._id))
        ) {
          return reply.code(400).send({
            success: false,
            message: "Invalid or unavailable OTP challenge",
            error: {
              code: "OTP_INVALID",
            },
          });
        }

        const result = await resendOTPChallenge(parsed.data.challengeId, {
          expectedUserId: new Types.ObjectId(request.user._id),
          expectedPurpose: OTPPurpose.VERIFY_PHONE,
        });
        return reply.code(200).send({
          success: true,
          message: "Phone verification OTP resent successfully",
          data: {
            challengeId: result.challengeId,
            expiresAt: result.expiresAt,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          const statusCode = [
            "OTP_RESEND_COOLDOWN",
            "OTP_RATE_LIMIT_EXCEEDED",
            "OTP_MAX_RESENDS",
          ].includes(error.code)
            ? 429
            : 400;
          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "Phone verification OTP resend failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to resend phone verification OTP",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/otp/resend",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = otpResendSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const challenge = await OTPChallenge.findById(parsed.data.challengeId);

        if (!challenge) {
          return reply.code(400).send({
            success: false,
            message: "Invalid or expired OTP challenge",
            error: {
              code: "OTP_CHALLENGE_NOT_FOUND",
            },
          });
        }

        // Authenticated phone verification must use its own endpoint.
        const allowedPurposes = [
          OTPPurpose.LOGIN,
          OTPPurpose.REGISTER,
          OTPPurpose.PASSWORD_RESET,
        ];

        if (
          !allowedPurposes.includes(challenge.purpose) ||
          (challenge.purpose !== OTPPurpose.PASSWORD_RESET && challenge.userId)
        ) {
          return reply.code(400).send({
            success: false,
            message: "Invalid or unavailable OTP challenge",
            code: "OTP_INVALID",
          });
        }

        const result = await resendOTPChallenge(parsed.data.challengeId);

        return reply.code(200).send({
          success: true,
          message: "OTP resent successfully",
          data: {
            challengeId: result.challengeId,
            expiresAt: result.expiresAt,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          const statusCode =
            error.code === "OTP_RESEND_COOLDOWN" ||
            error.code === "OTP_RATE_LIMIT_EXCEEDED"
              ? 429
              : 400;
          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "OTP resend failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to resend OTP. Please try again later.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/forgot-password/phone/verify",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = phonePasswordResetSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const result = await verifyPhonePasswordResetOTP(
          parsed.data.challengeId,
          parsed.data.otp,
        );

        return reply.code(200).send({
          success: true,
          message: "Phone verified. You can now reset your password.",
          data: {
            resetToken: result.resetToken,
            expiresAt: result.expiresAt,
          },
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          const statusCode =
            error.code === "OTP_RESEND_COOLDOWN" ||
            error.code === "OTP_RATE_LIMIT_EXCEEDED"
              ? 429
              : 400;
          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "Phone password reset verification failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to verify OTP. Please try again later.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );
  app.post(
    "/forgot-password/phone",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = phonePasswordResetRequestSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.code(400).send({
          success: false,
          message: "Please provide a valid phone number",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      try {
        const result = await requestPhonePasswordReset(parsed.data.phone, normalizeLocale(request.headers["accept-language"]));

        // Do not reveal whether an account exists.
        // Only eligible accounts receive an actual OTP.
        if (result) {
          return reply.code(200).send({
            success: true,
            message:
              "If an eligible FarmLand account exists with this phone number, you will receive an OTP.",
            data: {
              challengeId: result.challengeId,
              expiresAt: result.expiresAt,
            },
          });
        }

        return reply.code(200).send({
          success: true,
          message:
            "If an eligible FarmLand account exists with this phone number, you will receive an OTP.",
        });
      } catch (error) {
        if (error instanceof OTPServiceError) {
          const statusCode = error.code === "OTP_RESEND_COOLDOWN" ? 429 : 400;

          return reply.code(statusCode).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "Phone password reset request failed");

        return reply.code(500).send({
          success: false,
          message: "Unable to process your request. Please try again later.",
          error: {
            code: "INTERNAL_ERROR",
          },
        });
      }
    },
  );

  app.post(
    "/change-password",
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "10 minutes",
        },
      },
    },
    async (request, reply) => {
      const parsed = changePasswordSchema.safeParse(request.body);

      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          message: "Validation failed",
          error: {
            code: "VALIDATION_ERROR",
            details: parsed.error.issues,
          },
        });
      }

      if (!request.user) {
        return reply.status(401).send({
          success: false,
          message: "Authentication required",
        });
      }

      try {
        const result = await changeUserPassword(request.user._id, parsed.data);

        // Clear the current browser session cookie.
        reply.clearCookie("farmland_session", {
          httpOnly: true,
          secure: env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
        });

        // Record successful password change.
        // Audit failure must not interrupt password change.
        try {
          const userObjectId = new mongoose.Types.ObjectId(request.user._id);

          await createAuditLog({
            actor: {
              userId: userObjectId,
              role: request.user.role,
            },
            action: AuditAction.PASSWORD_CHANGED,
            target: {
              resourceType: "AUTHENTICATION",
              resourceId: userObjectId,
            },
            status: AuditStatus.SUCCESS,
            metadata: {
              provider: "EMAIL_PASSWORD",
              reason: "PASSWORD_CHANGE_SUCCESS",
              revokedSessions: result.revokedSessions,
            },
            ipAddress: request.ip,
            userAgent: request.headers["user-agent"] ?? null,
          });
        } catch (auditError) {
          request.log.error(auditError, "Password change audit logging failed");
        }

        return reply.status(200).send({
          success: true,
          message: "Password changed successfully. Please log in again.",
          data: {
            revokedSessions: result.revokedSessions,
          },
        });
      } catch (error) {
        if (error instanceof ChangePasswordError) {
          const statusCode =
            error.code === "CURRENT_PASSWORD_INVALID" ? 400 : 400;

          return reply.status(400).send({
            success: false,
            message: error.message,
            error: {
              code: error.code,
            },
          });
        }

        request.log.error(error, "Password change failed");

        return reply.status(500).send({
          success: false,
          message: "Unable to change password. Please try again later.",
        });
      }
    },
  );
};

export default authRoutes;
