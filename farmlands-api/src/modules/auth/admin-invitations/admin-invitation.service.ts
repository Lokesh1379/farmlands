import mongoose from "mongoose";
import { createAuditLog } from "../../audit/audit.service.js";
import { AuditAction, AuditStatus } from "../../audit/audit.types.js";
import User from "../../users/user.model.js";
import { UserRole, UserStatus } from "../../users/user.types.js";

import AdminInvitation from "./admin-invitation.model.js";
import type { IAdminInvitation } from "./admin-invitation.types.js";

import { AdminRole } from "../permissions/permission.types.js";

import { generateAdminInvitationToken } from "./admin-invitation-token.service.js";

import { sendEmail } from "../email.service.js";
import { env } from "../../../config/env.js";

export interface CreateAdminInvitationInput {
  firstName: string;
  lastName: string;
  email: string;
  adminRole: AdminRole;
  invitedBy: string;
}

export interface CreateAdminInvitationResult {
  invitationId: string;
  email: string;
  adminRole: AdminRole;
  expiresAt: Date;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character] ?? character;
  });
}

function getInvitationEmail(input: {
  firstName: string;
  adminRole: AdminRole;
  invitationUrl: string;
  expiresAt: Date;
}) {
  const firstName = escapeHtml(input.firstName);
  const adminRole = escapeHtml(input.adminRole);
  const invitationUrl = escapeHtml(input.invitationUrl);

  const expiry = input.expiresAt.toUTCString();

  return {
    subject: "You're invited to join FarmLand Administration",

    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 24px;">
        <h2>Welcome to FarmLand Administration</h2>

        <p>Hello ${firstName},</p>

        <p>
          You have been invited to join the FarmLand administration team.
        </p>

        <p>
          <strong>Assigned role:</strong> ${adminRole}
        </p>

        <p>
          Accept your invitation using the link below:
        </p>

        <p>
          <a
            href="${invitationUrl}"
            style="display: inline-block; padding: 12px 24px; background: #15803d; color: white; text-decoration: none; border-radius: 6px;"
          >
            Accept Invitation
          </a>
        </p>

        <p>This invitation expires at ${expiry}.</p>

        <p>
          If you weren't expecting this invitation, you can safely ignore
          this email.
        </p>

        <p>FarmLand Administration Team</p>
      </div>
    `,

    text: `
Hello ${input.firstName},

You have been invited to join FarmLand Administration.

Assigned role: ${input.adminRole}

Accept your invitation:
${input.invitationUrl}

This invitation expires at ${expiry}.

If you weren't expecting this invitation, ignore this email.

FarmLand Administration Team
    `.trim(),
  };
}

export async function createAdminInvitation(
  input: CreateAdminInvitationInput,
): Promise<CreateAdminInvitationResult> {
  const email = input.email.trim().toLowerCase();

  // Only an active SUPER_ADMIN can create invitations.
  const inviter = await User.findOne({
    _id: input.invitedBy,
    role: UserRole.ADMIN,
    adminRole: AdminRole.SUPER_ADMIN,
    status: UserStatus.ACTIVE,
  }).select("_id");

  if (!inviter) {
    throw new Error("Only an active SUPER_ADMIN can invite administrators");
  }

  // SUPER_ADMIN cannot be assigned through ordinary invitations.
  if (input.adminRole === AdminRole.SUPER_ADMIN) {
    throw new Error("SUPER_ADMIN cannot be assigned through invitations");
  }

  // Do not silently convert existing FarmLand accounts.
  const existingUser = await User.exists({ email });

  if (existingUser) {
    throw new Error("An account with this email already exists");
  }

  // Prevent multiple active invitations for the same email.
  const existingInvitation = await AdminInvitation.findOne({
    email,
    acceptedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).select("_id");

  if (existingInvitation) {
    throw new Error("An active invitation already exists for this email");
  }

  const generatedToken = generateAdminInvitationToken();

  const invitation = await AdminInvitation.create({
    email,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    adminRole: input.adminRole,
    tokenHash: generatedToken.tokenHash,
    invitedBy: inviter._id,
    expiresAt: generatedToken.expiresAt,
  } satisfies Partial<IAdminInvitation>);

  const invitationUrl = new URL("/admin/invitations/accept", env.FRONTEND_URL);

  invitationUrl.searchParams.set("token", generatedToken.token);

  const emailContent = getInvitationEmail({
    firstName: input.firstName.trim(),
    adminRole: input.adminRole,
    invitationUrl: invitationUrl.toString(),
    expiresAt: generatedToken.expiresAt,
  });

  try {
    await sendEmail({
      to: email,
      ...emailContent,
    });
  } catch {
    // Prevent an invitation from remaining usable if delivery fails.
    await AdminInvitation.updateOne(
      {
        _id: invitation._id,
        acceptedAt: null,
        revokedAt: null,
      },
      {
        $set: { revokedAt: new Date() },
      },
    );

    throw new Error("Failed to send administrator invitation email");
  }
  // Record successful administrator invitation.
  // Audit failure must not interrupt invitation creation.
  try {
    await createAuditLog({
      actor: {
        userId: inviter._id,
        role: UserRole.ADMIN,
      },
      action: AuditAction.ADMIN_INVITED,
      target: {
        resourceType: "ADMIN_INVITATION",
        resourceId: invitation._id,
      },
      status: AuditStatus.SUCCESS,
      newValue: {
        adminRole: input.adminRole,
      },
      metadata: {
        reason: "ADMIN_INVITATION_CREATED",
      },
    });
  } catch (auditError) {
    console.error("Admin invitation audit logging failed:", auditError);
  }
  return {
    invitationId: invitation._id.toString(),
    email,
    adminRole: input.adminRole,
    expiresAt: generatedToken.expiresAt,
  };
}
