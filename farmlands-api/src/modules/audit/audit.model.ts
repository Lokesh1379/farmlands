import mongoose, { Schema } from "mongoose";

import { AuditAction, AuditStatus, type IAuditLog } from "./audit.types.js";

const auditLogSchema = new Schema<IAuditLog>(
  {
    actor: {
      userId: {
        type: Schema.Types.ObjectId,
        ref: "User",
        default: null,
        immutable: true,
      },
      role: {
        type: String,
        default: null,
        immutable: true,
      },
    },

    action: {
      type: String,
      enum: Object.values(AuditAction),
      required: true,
      immutable: true,
    },

    target: {
      resourceType: {
        type: String,
        required: true,
        immutable: true,
        trim: true,
      },
      resourceId: {
        type: Schema.Types.ObjectId,
        default: null,
        immutable: true,
      },
    },

    status: {
      type: String,
      enum: Object.values(AuditStatus),
      required: true,
      immutable: true,
    },

    previousValue: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },

    newValue: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },

    metadata: {
      type: Schema.Types.Mixed,
      default: null,
      immutable: true,
    },

    ipAddress: {
      type: String,
      default: null,
      immutable: true,
    },

    userAgent: {
      type: String,
      default: null,
      immutable: true,
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
    collection: "audit_logs",
    versionKey: false,
    strict: true,
  },
);

// Query indexes
auditLogSchema.index({ "actor.userId": 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({
  "target.resourceType": 1,
  "target.resourceId": 1,
  createdAt: -1,
});
auditLogSchema.index({ status: 1, createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);
