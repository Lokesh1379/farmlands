import { z } from "zod";
import { Types } from "mongoose";
// --------------------------------------------------
// Enums
// --------------------------------------------------

export enum OrderStatus {
  PENDING_FARMER_CONFIRMATION = "PENDING_FARMER_CONFIRMATION",
  CONFIRMED = "CONFIRMED",
  PROCESSING = "PROCESSING",
  READY_FOR_DISPATCH = "READY_FOR_DISPATCH",
  SHIPPED = "SHIPPED",
  DELIVERED = "DELIVERED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  REJECTED = "REJECTED",
  DISPUTED = "DISPUTED",
  OFFER_PENDING = "OFFER_PENDING",
  COUNTER_OFFERED = "COUNTER_OFFERED",
}

export enum OrderCancellationReason {
  BUYER_REQUEST = "BUYER_REQUEST",
  FARMER_REJECTED = "FARMER_REJECTED",
  PRODUCT_UNAVAILABLE = "PRODUCT_UNAVAILABLE",
  DELIVERY_ISSUE = "DELIVERY_ISSUE",
  OTHER = "OTHER",
}
export enum NegotiationAction {
  BUYER_OFFER = "BUYER_OFFER",
  FARMER_COUNTER = "FARMER_COUNTER",
  BUYER_COUNTER = "BUYER_COUNTER",
  FARMER_ACCEPTED = "FARMER_ACCEPTED",
  BUYER_ACCEPTED = "BUYER_ACCEPTED",
  FARMER_REJECTED = "FARMER_REJECTED",
  BUYER_REJECTED = "BUYER_REJECTED",
}

export interface IOrderNegotiationHistory {
  actorId: Types.ObjectId;
  actorRole: "CUSTOMER" | "FACTORY" | "FARMER";
  action: NegotiationAction;
  pricePerUnit: number;
  note?: string | null;
  createdAt: Date;
}
// --------------------------------------------------
// Delivery Address
// --------------------------------------------------

export interface OrderDeliveryAddress {
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string | null;
  village?: string | null;
  city: string;
  district: string;
  state: string;
  postalCode: string;
  country: string;
  landmark?: string | null;
}

// --------------------------------------------------
// Order Item Snapshot
// --------------------------------------------------

export interface OrderItem {
  productListingId: Types.ObjectId;

  productTitle: string;
  category: string;
  cropName: string;
  variety?: string | null;
  grade: string;

  quantity: number;
  unit: string;

  pricePerUnit: number;
  subtotal: number;
}

// --------------------------------------------------
// Order Interface
// --------------------------------------------------

export interface IOrder {
  orderNumber: string;

  buyerId: Types.ObjectId;
  farmerId: Types.ObjectId;
  buyerRole: "CUSTOMER" | "FACTORY";

  items: OrderItem[];

  deliveryAddress: OrderDeliveryAddress;

  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;

  status: OrderStatus;

  buyerNote?: string | null;
  farmerNote?: string | null;

  cancellationReason?: OrderCancellationReason | null;
  cancellationNote?: string | null;

  confirmedAt?: Date | null;
  shippedAt?: Date | null;
  deliveredAt?: Date | null;
  completedAt?: Date | null;
  cancelledAt?: Date | null;

  createdAt: Date;
  updatedAt: Date;
  negotiationHistory: IOrderNegotiationHistory[];
  isNegotiable: boolean;
}

// --------------------------------------------------
// Create Order Validation
// --------------------------------------------------

export const createOrderSchema = z
  .object({
    productListingId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid product ID"),

    quantity: z.number().positive().finite(),
    offerPricePerUnit: z.number().positive().finite().optional(),
    deliveryAddress: z
      .object({
        recipientName: z.string().trim().min(2).max(100),
        phone: z.string().trim().min(7).max(20),
        addressLine1: z.string().trim().min(3).max(200),
        addressLine2: z.string().trim().max(200).optional(),
        village: z.string().trim().max(100).optional(),
        city: z.string().trim().min(2).max(100),
        district: z.string().trim().min(2).max(100),
        state: z.string().trim().min(2).max(100),
        postalCode: z.string().trim().min(3).max(12),
        country: z.string().trim().min(2).max(100),
        landmark: z.string().trim().max(200).optional(),
      })
      .strict(),

    buyerNote: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export const rejectOrderSchema = z
  .object({
    cancellationReason: z
      .nativeEnum(OrderCancellationReason)
      .refine(
        (reason) => reason !== OrderCancellationReason.BUYER_REQUEST,
        "A farmer cannot use BUYER_REQUEST as a rejection reason",
      ),

    cancellationNote: z.string().trim().max(1000).optional(),
  })
  .strict();

export type RejectOrderInput = z.infer<typeof rejectOrderSchema>;

export const farmerNegotiationActionSchema = z
  .object({
    action: z.enum(["ACCEPT", "REJECT", "COUNTER"]),
    counterPricePerUnit: z.number().positive().finite().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === "COUNTER" && data.counterPricePerUnit === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["counterPricePerUnit"],
        message: "Counter-offer price is required.",
      });
    }

    if (data.action !== "COUNTER" && data.counterPricePerUnit !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["counterPricePerUnit"],
        message: "Counter-offer price is only allowed for counter actions.",
      });
    }
  });

export const buyerNegotiationActionSchema = z
  .object({
    action: z.enum(["ACCEPT", "REJECT", "COUNTER"]),
    counterPricePerUnit: z.number().positive().finite().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.action === "COUNTER" && data.counterPricePerUnit === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["counterPricePerUnit"],
        message: "Counter-offer price is required.",
      });
    }

    if (data.action !== "COUNTER" && data.counterPricePerUnit !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["counterPricePerUnit"],
        message: "Counter-offer price is only allowed for counter actions.",
      });
    }
  });

export type FarmerNegotiationActionInput = z.infer<
  typeof farmerNegotiationActionSchema
>;

export type BuyerNegotiationActionInput = z.infer<
  typeof buyerNegotiationActionSchema
>;
