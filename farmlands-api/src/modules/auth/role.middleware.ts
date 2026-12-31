import type { FastifyReply, FastifyRequest } from "fastify";
import { UserRole } from "../users/user.types.js";

export function requireRole(...allowedRoles: UserRole[]) {
  return async function (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    // Authentication must run before role authorization.
    if (!request.user) {
      return reply.status(401).send({
        success: false,
        message: "Authentication required",
      });
    }

    if (!allowedRoles.includes(request.user.role as UserRole)) {
      return reply.status(403).send({
        success: false,
        message: "You do not have permission to access this resource",
      });
    }
  };
}
