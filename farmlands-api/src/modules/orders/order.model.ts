import mongoose, { Schema, Types } from "mongoose";

import {
  OrderStatus,
  OrderCancellationReason,
  type IOrder,
  type OrderItem,
  type OrderDeliveryAddress,
  NegotiationAction,
} from "./order.types.js";

// --------------------------------------------------
// Order Item Schema
// --------------------------------------------------

const orderItemSchema = new Schema<OrderItem>(
  {
    productListingId: {
      type: Schema.Types.ObjectId,
      ref: "ProductListing",
      required: true,
      immutable: true,
    },

    productTitle: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
    },

    category: {
      type: String,
      required: true,
      immutable: true,
    },

    cropName: {
      type: String,
      required: true,
      immutable: true,
    },

    variety: {
      type: String,
      default: null,
      immutable: true,
    },

    grade: {
      type: String,
      required: true,
      immutable: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.001,
      immutable: true,
    },

    unit: {
      type: String,
      required: true,
      immutable: true,
    },

    pricePerUnit: {
      type: Number,
      required: true,
      min: 0,
      immutable: true,
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
      immutable: true,
    },
  },
  { _id: false },
);

// --------------------------------------------------
// Delivery Address Schema
// --------------------------------------------------

const orderDeliveryAddressSchema = new Schema<OrderDeliveryAddress>(
  {
    recipientName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    addressLine1: { type: String, required: true, trim: true },
    addressLine2: { type: String, default: null, trim: true },
    village: { type: String, default: null, trim: true },
    city: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    landmark: { type: String, default: null, trim: true },
  },
  { _id: false },
);
// --------------------------------------------------
// Negotiation History Schema
// --------------------------------------------------

const negotiationHistorySchema = new Schema(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    actorRole: {
      type: String,
      enum: ["CUSTOMER", "FACTORY", "FARMER"],
      required: true,
    },

    action: {
      type: String,
      enum: Object.values(NegotiationAction),
      required: true,
    },

    pricePerUnit: {
      type: Number,
      required: true,
      min: 0,
    },

    note: {
      type: String,
      default: null,
      maxlength: 1000,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
);
// --------------------------------------------------
// Order Schema
// --------------------------------------------------

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
    },

    buyerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    buyerRole: {
      type: String,
      enum: ["CUSTOMER", "FACTORY"],
      required: true,
      immutable: true,
    },

    farmerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    isNegotiable: {
      type: Boolean,
      default: false,
      required: true,
    },

    negotiationHistory: {
      type: [negotiationHistorySchema],
      default: [],
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: OrderItem[]) => items.length > 0,
        message: "An order must contain at least one item",
      },
    },

    deliveryAddress: {
      type: orderDeliveryAddressSchema,
      required: true,
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    deliveryCharge: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.PENDING_FARMER_CONFIRMATION,
      required: true,
    },

    buyerNote: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },

    farmerNote: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },

    cancellationReason: {
      type: String,
      enum: Object.values(OrderCancellationReason),
      default: null,
    },

    cancellationNote: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },

    confirmedAt: { type: Date, default: null },
    shippedAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: "orders",
  },
);

// --------------------------------------------------
// Indexes
// --------------------------------------------------

orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ farmerId: 1, createdAt: -1 });
orderSchema.index({ buyerId: 1, status: 1 });
orderSchema.index({ farmerId: 1, status: 1 });
orderSchema.index({ "items.productListingId": 1 });
orderSchema.index({ status: 1, createdAt: 1 });

// --------------------------------------------------
// Model
// --------------------------------------------------

const Order =
  mongoose.models.Order || mongoose.model<IOrder>("Order", orderSchema);

export default Order;
