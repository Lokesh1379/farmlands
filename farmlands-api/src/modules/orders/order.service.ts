import { randomBytes } from "node:crypto";
import mongoose, { Types } from "mongoose";

import Order from "./order.model.js";
import {
  OrderStatus,
  OrderCancellationReason,
  NegotiationAction,
  type CreateOrderInput,
  type RejectOrderInput,
  type FarmerNegotiationActionInput,
  type IOrder,
  BuyerNegotiationActionInput,
} from "./order.types.js";
import ProductListing from "../marketplace/product-listing.model.js";
import {
  ProductListingStatus,
  ProductPricingType,
  ProductBuyerType,
} from "../marketplace/product-listing.types.js";
import User from "../users/user.model.js";
import { UserRole, UserStatus } from "../users/user.types.js";
import UserProfile from "../user-profiles/user-profile.model.js";

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface OrderServiceContext {
  userId: Types.ObjectId;
}
export interface FarmerOrderQuery {
  page: number;
  limit: number;
  status?: OrderStatus;
}
export class OrderServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "OrderServiceError";
  }
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function generateOrderNumber(): string {
  const date = new Date();
  const datePart = date.toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = randomBytes(4).toString("hex").toUpperCase();

  return `FL-${datePart}-${randomPart}`;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function calculateBulkPrice(
  quantity: number,
  tiers: { minimumQuantity: number; pricePerUnit: number }[],
): number {
  const qualifyingTier = [...tiers]
    .filter((tier) => tier.minimumQuantity <= quantity)
    .sort((a, b) => b.minimumQuantity - a.minimumQuantity)[0];

  if (!qualifyingTier) {
    throw new OrderServiceError(
      "Order quantity does not qualify for any bulk pricing tier",
      "BULK_PRICING_NOT_AVAILABLE",
    );
  }

  return qualifyingTier.pricePerUnit;
}

// --------------------------------------------------
// Buyer Validation
// --------------------------------------------------

async function getValidatedBuyer(
  userId: Types.ObjectId,
  session: mongoose.ClientSession,
) {
  const buyer = await User.findOne({
    _id: userId,
    status: UserStatus.ACTIVE,
    role: {
      $in: [UserRole.CUSTOMER, UserRole.FACTORY],
    },
  })
    .select("_id role status")
    .session(session)
    .lean();

  if (!buyer) {
    throw new OrderServiceError(
      "Only active customers and factories can place orders",
      "BUYER_ACCESS_REQUIRED",
    );
  }

  return buyer;
}

// --------------------------------------------------
// Create Order
// --------------------------------------------------

export async function createOrder(
  input: CreateOrderInput,
  context: OrderServiceContext,
): Promise<IOrder> {
  const session = await mongoose.startSession();

  try {
    let createdOrder: IOrder | null = null;

    await session.withTransaction(async () => {
      // --------------------------------------------
      // 1. Validate buyer
      // --------------------------------------------

      const buyer = await getValidatedBuyer(context.userId, session);

      const buyerRole = buyer.role as UserRole.CUSTOMER | UserRole.FACTORY;

      // --------------------------------------------
      // 2. Fetch active product listing
      // --------------------------------------------

      const listing = await ProductListing.findOne({
        _id: new Types.ObjectId(input.productListingId),
        status: ProductListingStatus.ACTIVE,
        $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }],
      }).session(session);

      if (!listing) {
        throw new OrderServiceError(
          "Product listing not found or unavailable",
          "PRODUCT_NOT_FOUND",
        );
      }

      // --------------------------------------------
      // 3. Validate buyer type
      // --------------------------------------------

      const buyerAllowed =
        listing.buyerType === ProductBuyerType.BOTH ||
        listing.buyerType === buyerRole;

      if (!buyerAllowed) {
        throw new OrderServiceError(
          "This product is not available for your buyer account type",
          "BUYER_TYPE_NOT_ALLOWED",
        );
      }

      // --------------------------------------------
      // 4. Validate quantity
      // --------------------------------------------

      if (input.quantity < listing.minimumOrderQuantity) {
        throw new OrderServiceError(
          `Minimum order quantity is ${listing.minimumOrderQuantity} ${listing.saleUnit}`,
          "MINIMUM_ORDER_QUANTITY_NOT_MET",
        );
      }

      if (input.quantity > listing.availableQuantity) {
        throw new OrderServiceError(
          "Insufficient product quantity available",
          "INSUFFICIENT_PRODUCT_STOCK",
        );
      }

      // --------------------------------------------
      // 5. Calculate pricing
      // --------------------------------------------

      let pricePerUnit: number;
      let isNegotiable = false;
      let initialStatus: OrderStatus;

      switch (listing.pricingType) {
        case ProductPricingType.FIXED: {
          if (input.offerPricePerUnit !== undefined) {
            throw new OrderServiceError(
              "Offer price is not allowed for fixed-price products",
              "OFFER_PRICE_NOT_ALLOWED",
            );
          }

          pricePerUnit = listing.pricePerUnit;
          initialStatus = OrderStatus.PENDING_FARMER_CONFIRMATION;
          break;
        }

        case ProductPricingType.BULK: {
          if (input.offerPricePerUnit !== undefined) {
            throw new OrderServiceError(
              "Offer price is not allowed for bulk-priced products",
              "OFFER_PRICE_NOT_ALLOWED",
            );
          }

          pricePerUnit = calculateBulkPrice(
            input.quantity,
            listing.bulkPricing,
          );

          initialStatus = OrderStatus.PENDING_FARMER_CONFIRMATION;
          break;
        }

        case ProductPricingType.NEGOTIABLE: {
          if (input.offerPricePerUnit === undefined) {
            throw new OrderServiceError(
              "Offer price is required for negotiable products",
              "OFFER_PRICE_REQUIRED",
            );
          }

          pricePerUnit = roundCurrency(input.offerPricePerUnit);
          isNegotiable = true;
          initialStatus = OrderStatus.OFFER_PENDING;
          break;
        }

        default:
          throw new OrderServiceError(
            "Unsupported product pricing type",
            "INVALID_PRICING_TYPE",
          );
      }

      const subtotal = roundCurrency(input.quantity * pricePerUnit);

      // --------------------------------------------
      // 6. Reserve stock for fixed and bulk orders
      // --------------------------------------------

      if (!isNegotiable) {
        const reservation = await ProductListing.updateOne(
          {
            _id: listing._id,
            status: ProductListingStatus.ACTIVE,
            $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }],
            buyerType: {
              $in: [buyerRole, ProductBuyerType.BOTH],
            },
            availableQuantity: {
              $gte: input.quantity,
            },
          },
          {
            $inc: {
              availableQuantity: -input.quantity,
              reservedQuantity: input.quantity,
            },
          },
          { session },
        );

        if (reservation.modifiedCount !== 1) {
          throw new OrderServiceError(
            "Product stock is no longer available. Please refresh and try again.",
            "INSUFFICIENT_PRODUCT_STOCK",
          );
        }
      }

      // --------------------------------------------
      // 7. Create order item snapshot
      // --------------------------------------------

      const orderItem = {
        productListingId: listing._id,
        productTitle: listing.title,
        category: listing.category,
        cropName: listing.cropName,
        variety: listing.variety,
        grade: listing.grade,
        quantity: input.quantity,
        unit: listing.saleUnit,
        pricePerUnit,
        subtotal,
      };

      // --------------------------------------------
      // 8. Negotiation history
      // --------------------------------------------

      const negotiationHistory = isNegotiable
        ? [
            {
              actorId: buyer._id,
              actorRole: buyerRole,
              action: NegotiationAction.BUYER_OFFER,
              pricePerUnit,
              createdAt: new Date(),
            },
          ]
        : [];

      // --------------------------------------------
      // 9. Create order
      // --------------------------------------------

      const orderData = {
        orderNumber: generateOrderNumber(),

        buyerId: buyer._id,
        buyerRole,

        farmerId: listing.farmerId,

        items: [orderItem],

        deliveryAddress: input.deliveryAddress,

        subtotal,
        deliveryCharge: 0,
        totalAmount: subtotal,

        status: initialStatus,

        isNegotiable,
        negotiationHistory,

        buyerNote: input.buyerNote ?? null,
      };

      const [order] = await Order.create([orderData], { session });

      createdOrder = order.toObject() as IOrder;
    });

    if (!createdOrder) {
      throw new OrderServiceError(
        "Unable to create order",
        "ORDER_CREATION_FAILED",
      );
    }

    return createdOrder;
  } catch (error) {
    if (error instanceof OrderServiceError) {
      throw error;
    }

    if (error instanceof mongoose.Error && error.name === "ValidationError") {
      throw new OrderServiceError(
        "Invalid order details",
        "ORDER_VALIDATION_FAILED",
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Get Farmer Incoming Orders
// --------------------------------------------------

export async function getFarmerOrders(
  context: OrderServiceContext,
  query: FarmerOrderQuery,
) {
  const session = await mongoose.startSession();

  try {
    const farmer = await User.findOne({
      _id: context.userId,
      role: UserRole.FARMER,
      status: UserStatus.ACTIVE,
    })
      .select("_id")
      .session(session)
      .lean();

    if (!farmer) {
      throw new OrderServiceError(
        "Only active farmers can access incoming orders",
        "FARMER_ACCESS_REQUIRED",
      );
    }

    const filter = {
      farmerId: farmer._id,
      ...(query.status ? { status: query.status } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),

      Order.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / query.limit);

    return {
      orders,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1,
      },
    };
  } catch (error) {
    if (error instanceof OrderServiceError) {
      throw error;
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

// --------------------------------------------------
// Get Farmer Order Details
// --------------------------------------------------

export async function getFarmerOrderById(
  orderId: Types.ObjectId,
  context: OrderServiceContext,
) {
  // 1. Validate active farmer
  const farmer = await User.findOne({
    _id: context.userId,
    role: UserRole.FARMER,
    status: UserStatus.ACTIVE,
  })
    .select("_id")
    .lean();

  if (!farmer) {
    throw new OrderServiceError(
      "Only active farmers can access incoming orders",
      "FARMER_ACCESS_REQUIRED",
    );
  }

  // 2. Fetch order belonging to this farmer only
  const order = await Order.findOne({
    _id: orderId,
    farmerId: farmer._id,
  }).lean();

  if (!order) {
    throw new OrderServiceError("Order not found", "ORDER_NOT_FOUND");
  }

  // 3. Fetch buyer's public account details
  const [buyer, buyerProfile] = await Promise.all([
    User.findOne({
      _id: order.buyerId,
      status: UserStatus.ACTIVE,
    })
      .select("_id firstName lastName avatarUrl role")
      .lean(),

    UserProfile.findOne({
      userId: order.buyerId,
    })
      .select("displayName avatarUrl preferredLanguage")
      .lean(),
  ]);

  const fallbackName = buyer
    ? [buyer.firstName, buyer.lastName].filter(Boolean).join(" ")
    : null;

  // 4. Return order and safe buyer information
  return {
    order,
    buyer: {
      displayName: buyerProfile?.displayName || fallbackName || "Buyer",
      avatarUrl: buyerProfile?.avatarUrl || buyer?.avatarUrl || null,
      preferredLanguage: buyerProfile?.preferredLanguage || "en",
      role: buyer?.role ?? null,
    },
  };
}

// --------------------------------------------------
// Accept Farmer Order
// --------------------------------------------------

export async function acceptFarmerOrder(
  orderId: Types.ObjectId,
  context: OrderServiceContext,
): Promise<IOrder> {
  const session = await mongoose.startSession();

  try {
    let acceptedOrder: IOrder | null = null;

    await session.withTransaction(async () => {
      // 1. Validate active farmer
      const farmer = await User.findOne({
        _id: context.userId,
        role: UserRole.FARMER,
        status: UserStatus.ACTIVE,
      })
        .select("_id")
        .session(session)
        .lean();

      if (!farmer) {
        throw new OrderServiceError(
          "Only active farmers can accept orders",
          "FARMER_ACCESS_REQUIRED",
        );
      }

      // 2. Find order belonging to this farmer
      const order = await Order.findOne({
        _id: orderId,
        farmerId: farmer._id,
      }).session(session);

      if (!order) {
        throw new OrderServiceError("Order not found", "ORDER_NOT_FOUND");
      }

      // 3. Negotiable orders must use negotiation workflow
      if (order.isNegotiable) {
        throw new OrderServiceError(
          "Negotiable orders must be accepted through the negotiation workflow",
          "NEGOTIATION_REQUIRED",
        );
      }

      // 4. Validate order status
      if (order.status !== OrderStatus.PENDING_FARMER_CONFIRMATION) {
        throw new OrderServiceError(
          "Only pending farmer-confirmation orders can be accepted",
          "ORDER_NOT_ACCEPTABLE",
        );
      }

      // 5. Update order atomically
      const updatedOrder = await Order.findOneAndUpdate(
        {
          _id: orderId,
          farmerId: farmer._id,
          status: OrderStatus.PENDING_FARMER_CONFIRMATION,
          isNegotiable: false,
        },
        {
          $set: {
            status: OrderStatus.CONFIRMED,
            confirmedAt: new Date(),
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        },
      );

      if (!updatedOrder) {
        throw new OrderServiceError(
          "Order could not be accepted. Please refresh and try again.",
          "ORDER_ACCEPTANCE_FAILED",
        );
      }

      acceptedOrder = updatedOrder.toObject() as IOrder;
    });

    if (!acceptedOrder) {
      throw new OrderServiceError(
        "Unable to accept order",
        "ORDER_ACCEPTANCE_FAILED",
      );
    }

    return acceptedOrder;
  } finally {
    await session.endSession();
  }
}
// --------------------------------------------------
// Reject Farmer Order
// --------------------------------------------------

export async function rejectFarmerOrder(
  orderId: Types.ObjectId,
  input: RejectOrderInput,
  context: OrderServiceContext,
): Promise<IOrder> {
  const session = await mongoose.startSession();

  try {
    let rejectedOrder: IOrder | null = null;

    await session.withTransaction(async () => {
      // 1. Validate active farmer
      const farmer = await User.findOne({
        _id: context.userId,
        role: UserRole.FARMER,
        status: UserStatus.ACTIVE,
      })
        .select("_id")
        .session(session)
        .lean();

      if (!farmer) {
        throw new OrderServiceError(
          "Only active farmers can reject orders",
          "FARMER_ACCESS_REQUIRED",
        );
      }

      // 2. Find order belonging to this farmer
      const order = await Order.findOne({
        _id: orderId,
        farmerId: farmer._id,
      }).session(session);

      if (!order) {
        throw new OrderServiceError("Order not found", "ORDER_NOT_FOUND");
      }

      // 3. Negotiable offers use their own rejection workflow
      if (order.isNegotiable) {
        throw new OrderServiceError(
          "Negotiable offers must be rejected through the negotiation workflow",
          "NEGOTIATION_REQUIRED",
        );
      }

      // 4. Only pending orders can be rejected
      if (order.status !== OrderStatus.PENDING_FARMER_CONFIRMATION) {
        throw new OrderServiceError(
          "Only pending farmer-confirmation orders can be rejected",
          "ORDER_NOT_REJECTABLE",
        );
      }

      // 5. This version supports one product per order
      if (order.items.length !== 1) {
        throw new OrderServiceError(
          "This order contains an unsupported number of items",
          "INVALID_ORDER_ITEMS",
        );
      }

      const orderItem = order.items[0];

      // 6. Release listing reservation
      const stockRelease = await ProductListing.updateOne(
        {
          _id: orderItem.productListingId,
          reservedQuantity: {
            $gte: orderItem.quantity,
          },
        },
        {
          $inc: {
            availableQuantity: orderItem.quantity,
            reservedQuantity: -orderItem.quantity,
          },
        },
        { session },
      );

      if (stockRelease.modifiedCount !== 1) {
        throw new OrderServiceError(
          "Unable to release reserved product quantity",
          "STOCK_RELEASE_FAILED",
        );
      }

      // 7. Update order status
      const updatedOrder = await Order.findOneAndUpdate(
        {
          _id: orderId,
          farmerId: farmer._id,
          status: OrderStatus.PENDING_FARMER_CONFIRMATION,
          isNegotiable: false,
        },
        {
          $set: {
            status: OrderStatus.REJECTED,
            cancellationReason: input.cancellationReason,
            cancellationNote: input.cancellationNote ?? null,
            cancelledAt: new Date(),
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
          session,
        },
      );

      if (!updatedOrder) {
        throw new OrderServiceError(
          "Order could not be rejected. Please refresh and try again.",
          "ORDER_REJECTION_FAILED",
        );
      }

      rejectedOrder = updatedOrder.toObject() as IOrder;
    });

    if (!rejectedOrder) {
      throw new OrderServiceError(
        "Unable to reject order",
        "ORDER_REJECTION_FAILED",
      );
    }

    return rejectedOrder;
  } finally {
    await session.endSession();
  }
}
// --------------------------------------------------
// Get Buyer's Orders
// --------------------------------------------------

export async function getBuyerOrders(
  context: OrderServiceContext,
  query: FarmerOrderQuery,
) {
  // 1. Validate active buyer
  const buyer = await User.findOne({
    _id: context.userId,
    role: {
      $in: [UserRole.CUSTOMER, UserRole.FACTORY],
    },
    status: UserStatus.ACTIVE,
  })
    .select("_id")
    .lean();

  if (!buyer) {
    throw new OrderServiceError(
      "Only active customers and factories can access their orders",
      "BUYER_ACCESS_REQUIRED",
    );
  }

  // 2. Build buyer-scoped filter
  const filter = {
    buyerId: buyer._id,
    ...(query.status ? { status: query.status } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  // 3. Fetch orders and total count
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),

    Order.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / query.limit);

  return {
    orders,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
  };
}

export async function handleFarmerNegotiation(
  orderId: string,
  input: FarmerNegotiationActionInput,
  context: OrderServiceContext,
) {
  const session = await mongoose.startSession();

  let result: IOrder | null = null;

  try {
    await session.withTransaction(async () => {
      // Validate farmer account
      const farmer = await User.findOne({
        _id: context.userId,
        role: UserRole.FARMER,
        status: UserStatus.ACTIVE,
      })
        .select("_id")
        .session(session);

      if (!farmer) {
        throw new OrderServiceError(
          "Only active farmers can respond to negotiations.",
          "FARMER_ACCESS_REQUIRED",
        );
      }

      // Find order belonging to this farmer
      const order = await Order.findOne({
        _id: orderId,
        farmerId: farmer._id,
      }).session(session);

      if (!order) {
        throw new OrderServiceError("Order not found.", "ORDER_NOT_FOUND");
      }

      if (!order.isNegotiable) {
        throw new OrderServiceError(
          "This order does not support negotiation.",
          "NEGOTIATION_NOT_SUPPORTED",
        );
      }

      if (order.status !== OrderStatus.OFFER_PENDING) {
        throw new OrderServiceError(
          "This negotiation is not awaiting a farmer response.",
          "INVALID_NEGOTIATION_STATUS",
        );
      }

      const history = order.negotiationHistory;
      const latestAction = history[history.length - 1];

      // Farmer can only respond to the buyer's latest offer.
      if (
        !latestAction ||
        ![
          NegotiationAction.BUYER_OFFER,
          NegotiationAction.BUYER_COUNTER,
        ].includes(latestAction.action)
      ) {
        throw new OrderServiceError(
          "There is no pending buyer offer to respond to.",
          "INVALID_NEGOTIATION_TURN",
        );
      }

      const now = new Date();

      // REJECT OFFER
      if (input.action === "REJECT") {
        order.negotiationHistory.push({
          actorId: farmer._id,
          actorRole: UserRole.FARMER,
          action: NegotiationAction.FARMER_REJECTED,
          pricePerUnit: latestAction.pricePerUnit,
          note: input.note,
          createdAt: now,
        });

        order.status = OrderStatus.REJECTED;
        order.cancellationReason = OrderCancellationReason.FARMER_REJECTED;
        order.cancellationNote = input.note;
        order.cancelledAt = now;

        await order.save({ session });

        result = order.toObject() as IOrder;
        return;
      }

      // COUNTER OFFER
      if (input.action === "COUNTER") {
        if (input.counterPricePerUnit === undefined) {
          throw new OrderServiceError(
            "Counter-offer price is required.",
            "COUNTER_PRICE_REQUIRED",
          );
        }

        order.negotiationHistory.push({
          actorId: farmer._id,
          actorRole: UserRole.FARMER,
          action: NegotiationAction.FARMER_COUNTER,
          pricePerUnit: input.counterPricePerUnit,
          note: input.note,
          createdAt: now,
        });

        order.status = OrderStatus.COUNTER_OFFERED;

        await order.save({ session });

        result = order.toObject() as IOrder;
        return;
      }

      // ACCEPT BUYER OFFER
      if (input.action === "ACCEPT") {
        const agreedPrice = latestAction.pricePerUnit;

        if (!Number.isFinite(agreedPrice) || agreedPrice <= 0) {
          throw new OrderServiceError(
            "The buyer's offer price is invalid.",
            "INVALID_OFFER_PRICE",
          );
        }

        if (order.items.length !== 1) {
          throw new OrderServiceError(
            "Negotiated orders must contain exactly one product.",
            "INVALID_NEGOTIATION_ITEMS",
          );
        }

        const item = order.items[0];

        // Reserve the stock only after agreement.
        const listingUpdate = await ProductListing.updateOne(
          {
            _id: item.productListingId,
            farmerId: farmer._id,
            status: ProductListingStatus.ACTIVE,
            $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }],
            availableQuantity: { $gte: item.quantity },
          },
          {
            $inc: {
              availableQuantity: -item.quantity,
              reservedQuantity: item.quantity,
            },
          },
          { session },
        );

        if (listingUpdate.modifiedCount !== 1) {
          throw new OrderServiceError(
            "The requested product quantity is no longer available.",
            "INSUFFICIENT_STOCK",
          );
        }

        const subtotal =
          Math.round((item.quantity * agreedPrice + Number.EPSILON) * 100) /
          100;

        item.pricePerUnit = agreedPrice;
        item.subtotal = subtotal;

        order.subtotal = subtotal;
        order.totalAmount =
          Math.round((subtotal + order.deliveryCharge + Number.EPSILON) * 100) /
          100;

        order.negotiationHistory.push({
          actorId: farmer._id,
          actorRole: UserRole.FARMER,
          action: NegotiationAction.FARMER_ACCEPTED,
          pricePerUnit: agreedPrice,
          note: input.note,
          createdAt: now,
        });

        order.status = OrderStatus.CONFIRMED;
        order.confirmedAt = now;
        await order.save({ session });

        result = order.toObject() as IOrder;
      }
    });

    if (!result) {
      throw new OrderServiceError(
        "Unable to process the negotiation.",
        "NEGOTIATION_FAILED",
      );
    }

    return result;
  } finally {
    await session.endSession();
  }
}

export async function handleBuyerNegotiation(
  orderId: string,
  input: BuyerNegotiationActionInput,
  context: OrderServiceContext,
) {
  const session = await mongoose.startSession();

  let result: IOrder | null = null;

  try {
    await session.withTransaction(async () => {
      // Validate buyer account
      const buyer = await User.findOne({
        _id: context.userId,
        role: { $in: [UserRole.CUSTOMER, UserRole.FACTORY] },
        status: UserStatus.ACTIVE,
      })
        .select("_id role")
        .session(session);

      if (!buyer) {
        throw new OrderServiceError(
          "Only active customers and factories can respond to negotiations.",
          "BUYER_ACCESS_REQUIRED",
        );
      }

      // Find order belonging to this buyer
      const order = await Order.findOne({
        _id: orderId,
        buyerId: buyer._id,
      }).session(session);

      if (!order) {
        throw new OrderServiceError("Order not found.", "ORDER_NOT_FOUND");
      }

      if (!order.isNegotiable) {
        throw new OrderServiceError(
          "This order does not support negotiation.",
          "NEGOTIATION_NOT_SUPPORTED",
        );
      }

      if (order.status !== OrderStatus.COUNTER_OFFERED) {
        throw new OrderServiceError(
          "This negotiation is not awaiting a buyer response.",
          "INVALID_NEGOTIATION_STATUS",
        );
      }

      const history = order.negotiationHistory;
      const latestAction = history[history.length - 1];

      if (
        !latestAction ||
        latestAction.action !== NegotiationAction.FARMER_COUNTER
      ) {
        throw new OrderServiceError(
          "There is no pending farmer counter-offer.",
          "INVALID_NEGOTIATION_TURN",
        );
      }

      const now = new Date();

      // BUYER REJECTS FARMER COUNTER
      if (input.action === "REJECT") {
        order.negotiationHistory.push({
          actorId: buyer._id,
          actorRole: buyer.role as "CUSTOMER" | "FACTORY",
          action: NegotiationAction.BUYER_REJECTED,
          pricePerUnit: latestAction.pricePerUnit,
          note: input.note,
          createdAt: now,
        });

        order.status = OrderStatus.REJECTED;
        order.cancellationReason = OrderCancellationReason.BUYER_REQUEST;
        order.cancellationNote = input.note;
        order.cancelledAt = now;

        await order.save({ session });

        result = order.toObject() as IOrder;
        return;
      }

      // BUYER SENDS COUNTER-OFFER
      if (input.action === "COUNTER") {
        if (input.counterPricePerUnit === undefined) {
          throw new OrderServiceError(
            "Counter-offer price is required.",
            "COUNTER_PRICE_REQUIRED",
          );
        }

        order.negotiationHistory.push({
          actorId: buyer._id,
          actorRole: buyer.role as "CUSTOMER" | "FACTORY",
          action: NegotiationAction.BUYER_COUNTER,
          pricePerUnit: input.counterPricePerUnit,
          note: input.note,
          createdAt: now,
        });

        order.status = OrderStatus.OFFER_PENDING;

        await order.save({ session });

        result = order.toObject() as IOrder;
        return;
      }

      // BUYER ACCEPTS FARMER COUNTER-OFFER
      if (input.action === "ACCEPT") {
        const agreedPrice = latestAction.pricePerUnit;

        if (!Number.isFinite(agreedPrice) || agreedPrice <= 0) {
          throw new OrderServiceError(
            "The farmer's counter-offer price is invalid.",
            "INVALID_OFFER_PRICE",
          );
        }

        if (order.items.length !== 1) {
          throw new OrderServiceError(
            "Negotiated orders must contain exactly one product.",
            "INVALID_NEGOTIATION_ITEMS",
          );
        }

        const item = order.items[0];

        // Reserve stock only after both parties agree.
        const listingUpdate = await ProductListing.updateOne(
          {
            _id: item.productListingId,
            farmerId: order.farmerId,
            status: ProductListingStatus.ACTIVE,
            $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }],
            availableQuantity: { $gte: item.quantity },
          },
          {
            $inc: {
              availableQuantity: -item.quantity,
              reservedQuantity: item.quantity,
            },
          },
          { session },
        );

        if (listingUpdate.modifiedCount !== 1) {
          throw new OrderServiceError(
            "The requested product quantity is no longer available.",
            "INSUFFICIENT_STOCK",
          );
        }

        const subtotal =
          Math.round((item.quantity * agreedPrice + Number.EPSILON) * 100) /
          100;

        item.pricePerUnit = agreedPrice;
        item.subtotal = subtotal;

        order.subtotal = subtotal;
        order.totalAmount =
          Math.round((subtotal + order.deliveryCharge + Number.EPSILON) * 100) /
          100;

        order.negotiationHistory.push({
          actorId: buyer._id,
          actorRole: buyer.role as "CUSTOMER" | "FACTORY",
          action: NegotiationAction.BUYER_ACCEPTED,
          pricePerUnit: agreedPrice,
          note: input.note,
          createdAt: now,
        });

        order.status = OrderStatus.CONFIRMED;
        order.confirmedAt = now;

        await order.save({ session });

        result = order.toObject() as IOrder;
      }
    });

    if (!result) {
      throw new OrderServiceError(
        "Unable to process the negotiation.",
        "NEGOTIATION_FAILED",
      );
    }

    return result;
  } finally {
    await session.endSession();
  }
}
