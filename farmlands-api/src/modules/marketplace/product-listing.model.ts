import mongoose, { Schema, type Model } from "mongoose";

import type { IProductListing } from "./product-listing.types.js";

import {
  ProductListingStatus,
  ProductPricingType,
  ProductGrade,
  ProductSaleUnit,
  ProductBuyerType,
} from "./product-listing.types.js";

const productImageSchema = new Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
    },
    publicId: {
      type: String,
      default: null,
      trim: true,
      maxlength: 255,
    },
    alt: {
      type: String,
      default: null,
      trim: true,
      maxlength: 150,
    },
    displayOrder: {
      type: Number,
      required: true,
      min: 0,
      max: 20,
    },
  },
  { _id: false },
);

const bulkPricingTierSchema = new Schema(
  {
    minimumQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
    pricePerUnit: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const productListingSchema = new Schema<IProductListing>(
  {
    farmerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    farmId: {
      type: Schema.Types.ObjectId,
      ref: "Farm",
      required: true,
      immutable: true,
    },

    cropId: {
      type: Schema.Types.ObjectId,
      ref: "Crop",
      required: true,
      immutable: true,
    },

    inventoryId: {
      type: Schema.Types.ObjectId,
      ref: "Inventory",
      required: true,
      immutable: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 150,
    },

    description: {
      type: String,
      default: null,
      trim: true,
      maxlength: 3000,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    cropName: {
      type: String,
      required: true,
      trim: true,
    },

    variety: {
      type: String,
      default: null,
      trim: true,
    },

    grade: {
      type: String,
      enum: Object.values(ProductGrade),
      default: ProductGrade.UNGRADED,
    },

    availableQuantity: {
      type: Number,
      required: true,
      min: 0,
    },

    reservedQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },

    soldQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },

    saleUnit: {
      type: String,
      enum: Object.values(ProductSaleUnit),
      required: true,
    },

    pricingType: {
      type: String,
      enum: Object.values(ProductPricingType),
      required: true,
    },

    pricePerUnit: {
      type: Number,
      required: true,
      min: 0,
    },

    minimumOrderQuantity: {
      type: Number,
      required: true,
      min: 0,
    },

    bulkPricing: {
      type: [bulkPricingTierSchema],
      default: [],
    },

    buyerType: {
      type: String,
      enum: Object.values(ProductBuyerType),
      default: ProductBuyerType.BOTH,
    },

    harvestDate: {
      type: Date,
      default: null,
    },

    expiryDate: {
      type: Date,
      default: null,
    },

    images: {
      type: [productImageSchema],
      default: [],
    },

    status: {
      type: String,
      enum: Object.values(ProductListingStatus),
      default: ProductListingStatus.DRAFT,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "product_listings",
  },
);

// Farmer's listings
productListingSchema.index({
  farmerId: 1,
  status: 1,
  createdAt: -1,
});

// Marketplace browsing
productListingSchema.index({
  status: 1,
  category: 1,
  buyerType: 1,
  createdAt: -1,
});

// Farm-specific listings
productListingSchema.index({
  farmId: 1,
  status: 1,
});

// Crop-specific listings
productListingSchema.index({
  cropId: 1,
  status: 1,
});

// Inventory source lookup
productListingSchema.index({
  inventoryId: 1,
  status: 1,
});

const ProductListing =
  (mongoose.models.ProductListing as Model<IProductListing>) ||
  mongoose.model<IProductListing>("ProductListing", productListingSchema);

export default ProductListing;
