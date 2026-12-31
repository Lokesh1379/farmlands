import type { FastifyReply, FastifyRequest } from "fastify";
import { validateSession } from "./session.service.js";
import { UserRole, UserStatus } from "../users/user.types.js";
import { AdminRole } from "./permissions/permission.types.js";
export interface AuthenticatedUser {
  _id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  role: UserRole;
  adminRole?: AdminRole | null;
  status: UserStatus;
  avatarUrl?: string;
}

export interface AuthenticatedSession {
  _id: string;
  userId: string;
  deviceName?: string;
  expiresAt: Date;
  lastSeenAt: Date;
  createdAt: Date;
}

declare module "fastify" {
  interface FastifyRequest {
    user: AuthenticatedUser | null;
    session: AuthenticatedSession | null;
  }
}

// Initialize authentication properties on every request.
export async function initializeAuthContext(
  request: FastifyRequest,
): Promise<void> {
  request.user = null;
  request.session = null;
}

// Require an authenticated user.

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const token = request.cookies?.farmland_session;

  if (!token) {
    return reply.status(401).send({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const result = await validateSession(token);

    if (!result) {
      return reply.status(401).send({
        success: false,
        message: "Invalid or expired session",
      });
    }

    request.user = {
      _id: result.user._id.toString(),
      firstName: result.user.firstName,
      lastName: result.user.lastName,
      email: result.user.email,
      phone: result.user.phone,
      role: result.user.role,
      adminRole: result.user.adminRole ?? null,
      status: result.user.status,
      avatarUrl: result.user.avatarUrl,
    };

    request.session = {
      _id: result.session._id.toString(),
      userId: result.session.userId.toString(),
      deviceName: result.session.deviceName,
      expiresAt: result.session.expiresAt,
      lastSeenAt: result.session.lastSeenAt,
      createdAt: result.session.createdAt,
    };
  } catch (error) {
    request.log.error(error, "Authentication validation failed");

    return reply.status(503).send({
      success: false,
      message: "Authentication service temporarily unavailable",
    });
  }
}
