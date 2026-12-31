import type { FastifyPluginAsync } from "fastify";
import mongoose, { Schema } from "mongoose";
import { z } from "zod";
import { requireAuth } from "../auth/auth.middleware.js";
import {
  RoleVerification,
  isRoleVerified,
} from "../verification/verification.service.js";
import { AdminRole } from "../auth/permissions/permission.types.js";
import { UserRole } from "../users/user.types.js";
import { VerificationStatus } from "../verification/verification.types.js";

const kinds = ["PROCUREMENT", "DONATION", "VISIT", "CONSULTATION"] as const;
const creators = {
  PROCUREMENT: "FACTORY",
  DONATION: "FARMER",
  VISIT: "FARMER",
  CONSULTATION: "EXPERT",
};
const viewers: Record<string, string[]> = {
  PROCUREMENT: ["FARMER"],
  DONATION: ["ORGANIZATION"],
  VISIT: ["CUSTOMER", "EXPERT", "ORGANIZATION", "FACTORY", "FARMER"],
  CONSULTATION: ["CUSTOMER", "FARMER", "FACTORY", "ORGANIZATION"],
};
const postSchema = new Schema(
  {
    kind: { type: String, enum: kinds, required: true },
    title: String,
    description: String,
    location: String,
    owner: String,
    ownerName: String,
    remaining: Number,
    price: Number,
    until: Date,
    closed: { type: Boolean, default: false },
  },
  { timestamps: true },
);
postSchema.index({ kind: 1, closed: 1, createdAt: -1 });
const Post = mongoose.model("CommunityPost", postSchema);
const bookingSchema = new Schema(
  {
    post: Schema.Types.ObjectId,
    title: String,
    kind: String,
    owner: String,
    applicant: String,
    applicantName: String,
    quantity: Number,
    price: Number,
    status: { type: String, default: "REQUESTED" },
    messages: [{ author: String, text: String, sentAt: Date }],
  },
  { timestamps: true },
);
bookingSchema.index({ owner: 1, updatedAt: -1 });
bookingSchema.index({ applicant: 1, updatedAt: -1 });
const Booking = mongoose.model("CommunityBooking", bookingSchema);
const payload = z.strictObject({
  kind: z.enum(kinds),
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(5).max(1000),
  location: z.string().trim().min(2).max(100),
  remaining: z.number().int().positive().max(1000000),
  price: z.number().nonnegative().max(10000000),
  until: z.iso.date(),
});
const validId = (value: string) => mongoose.isObjectIdOrHexString(value);
const routes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth);
  app.get("/verification", async (req) => {
    const u = req.user!;
    const records = await RoleVerification.find(
      u.adminRole === AdminRole.SUPER_ADMIN ? {} : { userId: u._id },
    )
      .sort({ _id: -1 })
      .limit(100)
      .lean();
    return { data: { records } };
  });
  app.post("/verification", async (req, reply) => {
    const u = req.user!;
    if (u.role === UserRole.ADMIN)
      return reply
        .code(403)
        .send({ message: "Administrative roles cannot request approval" });
    const existing = await RoleVerification.findOne({
      userId: u._id,
      role: u.role,
    });
    if (
      existing &&
      existing.status !== VerificationStatus.REJECTED &&
      existing.status !== VerificationStatus.EXPIRED &&
      (!existing.expiresAt || existing.expiresAt > new Date())
    )
      return reply.code(409).send({ message: "A request already exists" });
    if (existing)
      await RoleVerification.updateOne(
        { _id: existing._id, status: existing.status },
        {
          status: VerificationStatus.PENDING,
          verifiedAt: null,
          expiresAt: null,
        },
      );
    else
      await RoleVerification.create({
        userId: u._id,
        role: u.role,
        status: VerificationStatus.PENDING,
      });
    return { success: true };
  });
  app.patch<{ Params: { id: string } }>(
    "/verification/:id",
    async (req, reply) => {
      if (req.user!.adminRole !== AdminRole.SUPER_ADMIN)
        return reply.code(403).send({ message: "Administrator required" });
      const result = z
        .strictObject({ status: z.enum(["APPROVED", "REJECTED"]) })
        .safeParse(req.body);
      if (!result.success || !validId(req.params.id))
        return reply.code(400).send({ message: "Invalid decision" });
      const { status } = result.data;
      const changed = await RoleVerification.updateOne(
        {
          _id: req.params.id,
          status: VerificationStatus.PENDING,
          userId: { $ne: req.user!._id },
        },
        {
          status: status as VerificationStatus,
          verifiedAt: status === "APPROVED" ? new Date() : null,
        },
      );
      if (!changed.modifiedCount)
        return reply.code(409).send({ message: "Request unavailable" });
      return { success: true };
    },
  );
  app.get("/posts", async () => ({
    data: {
      posts: await Post.find({
        closed: false,
        until: { $gt: new Date() },
        remaining: { $gt: 0 },
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    },
  }));
  app.post("/posts", async (req, reply) => {
    const u = req.user!,
      v = payload.safeParse(req.body);
    if (!v.success)
      return reply
        .code(400)
        .send({
          message:
            "Check the title, location, quantity, price and closing date",
        });
    const item = v.data,
      until = new Date(item.until + "T23:59:59.999+05:30");
    if (until <= new Date())
      return reply.code(400).send({ message: "Choose a future closing date" });
    if (
      creators[item.kind] !== u.role ||
      (u.role === UserRole.EXPERT && !(await isRoleVerified(u._id, u.role)))
    )
      return reply
        .code(403)
        .send({
          message: "This role needs approval or cannot publish this category",
        });
    const post = await Post.create({
      ...item,
      until,
      price: item.kind === "DONATION" ? 0 : item.price,
      owner: u._id,
      ownerName: u.firstName + " " + u.lastName,
    });
    return { data: { post } };
  });
  app.delete<{ Params: { id: string } }>("/posts/:id", async (req, reply) => {
    if (!validId(req.params.id))
      return reply.code(400).send({ message: "Invalid post" });
    const result = await Post.updateOne(
      { _id: req.params.id, owner: req.user!._id, closed: false },
      { closed: true },
    );
    if (!result.modifiedCount)
      return reply.code(404).send({ message: "Post unavailable" });
    return { success: true };
  });
  app.get("/requests", async (req) => {
    const id = req.user!._id;
    return {
      data: {
        requests: await Booking.find({
          $or: [{ owner: id }, { applicant: id }],
        })
          .sort({ updatedAt: -1 })
          .limit(100)
          .lean(),
      },
    };
  });
  app.post<{ Params: { id: string } }>(
    "/posts/:id/request",
    async (req, reply) => {
      const u = req.user!,
        v = z
          .strictObject({ quantity: z.number().int().positive().max(1000000) })
          .safeParse(req.body);
      if (!v.success || !validId(req.params.id))
        return reply.code(400).send({ message: "Choose a whole quantity" });
      const quantity = v.data.quantity;
      const booking = await mongoose.connection.transaction(async (session) => {
        const post = await Post.findOneAndUpdate(
          {
            _id: req.params.id,
            owner: { $ne: u._id },
            kind: { $in: kinds.filter((k) => viewers[k].includes(u.role)) },
            closed: false,
            until: { $gt: new Date() },
            remaining: { $gte: quantity },
          },
          { $inc: { remaining: -quantity } },
          { session },
        );
        if (!post) return null;
        const [entry] = await Booking.create(
          [
            {
              post: post._id,
              title: post.title,
              kind: post.kind,
              owner: post.owner,
              applicant: u._id,
              applicantName: u.firstName + " " + u.lastName,
              price: post.price,
              quantity,
            },
          ],
          { session },
        );
        return entry;
      });
      if (!booking)
        return reply
          .code(409)
          .send({ message: "Check your role and the remaining quantity" });
      return { data: { booking } };
    },
  );
  app.patch<{ Params: { id: string } }>("/requests/:id", async (req, reply) => {
    const u = req.user!,
      v = z
        .strictObject({
          status: z.enum(["CONFIRMED", "DECLINED", "CANCELLED", "COMPLETED"]),
        })
        .safeParse(req.body);
    if (!v.success || !validId(req.params.id))
      return reply.code(400).send({ message: "Invalid decision" });
    const status = v.data.status;
    const result = await mongoose.connection.transaction(async (session) => {
      const entry = await Booking.findOneAndUpdate(
        {
          _id: req.params.id,
          ...(status === "CANCELLED" ? { applicant: u._id } : { owner: u._id }),
          status: status === "COMPLETED" ? "CONFIRMED" : "REQUESTED",
        },
        { status },
        { session },
      );
      if (entry && ["DECLINED", "CANCELLED"].includes(status))
        await Post.updateOne(
          { _id: entry.post },
          { $inc: { remaining: entry.quantity } },
          { session },
        );
      return entry;
    });
    if (!result)
      return reply
        .code(409)
        .send({ message: "Request changed or unavailable" });
    return { success: true };
  });
  app.post<{ Params: { id: string } }>(
    "/requests/:id/messages",
    async (req, reply) => {
      const u = req.user!,
        v = z
          .strictObject({ text: z.string().trim().min(1).max(1000) })
          .safeParse(req.body);
      if (!v.success || !validId(req.params.id))
        return reply
          .code(400)
          .send({ message: "Enter a message up to 1000 characters" });
      const result = await Booking.updateOne(
        {
          _id: req.params.id,
          $or: [{ owner: u._id }, { applicant: u._id }],
          "messages.199": { $exists: false },
        },
        {
          $push: {
            messages: { author: u._id, text: v.data.text, sentAt: new Date() },
          },
        },
      );
      if (!result.modifiedCount)
        return reply
          .code(409)
          .send({ message: "Conversation unavailable or full" });
      return { success: true };
    },
  );
};
export default routes;
