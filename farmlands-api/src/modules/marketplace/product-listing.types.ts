import type { Types } from "mongoose";
import { z } from "zod";

// --------------------------------------------------
// Product listing status
// --------------------------------------------------

export const ProductListingStatus = {
  DRAFT: "DRAFT",
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
  SOLD_OUT: "SOLD_OUT",
  ARCHIVED: "ARCHIVED",
} as const;

export type ProductListingStatus =
  (typeof ProductListingStatus)[keyof typeof ProductListingStatus];

// --------------------------------------------------
// Pricing strategy
// --------------------------------------------------

export const ProductPricingType = {
  FIXED: "FIXED",
  NEGOTIABLE: "NEGOTIABLE",
  BULK: "BULK",
} as const;

export type ProductPricingType =
  (typeof ProductPricingType)[keyof typeof ProductPricingType];

// --------------------------------------------------
// Produce quality grade
// --------------------------------------------------

export const ProductGrade = {
  PREMIUM: "PREMIUM",
  GRADE_A: "GRADE_A",
  GRADE_B: "GRADE_B",
  GRADE_C: "GRADE_C",
  STANDARD: "STANDARD",
  UNGRADED: "UNGRADED",
} as const;

export type ProductGrade = (typeof ProductGrade)[keyof typeof ProductGrade];

// --------------------------------------------------
// Product sale unit
// --------------------------------------------------

export const ProductSaleUnit = {
  KILOGRAM: "KILOGRAM",
  QUINTAL: "QUINTAL",
  TONNE: "TONNE",
  GRAM: "GRAM",
  LITRE: "LITRE",
  PIECE: "PIECE",
  DOZEN: "DOZEN",
  BUNCH: "BUNCH",
  CRATE: "CRATE",
  BAG: "BAG",
} as const;

export type ProductSaleUnit =
  (typeof ProductSaleUnit)[keyof typeof ProductSaleUnit];

// --------------------------------------------------
// Buyer audience
// --------------------------------------------------

export const ProductBuyerType = {
  CUSTOMER: "CUSTOMER",
  FACTORY: "FACTORY",
  BOTH: "BOTH",
} as const;

export type ProductBuyerType =
  (typeof ProductBuyerType)[keyof typeof ProductBuyerType];

// --------------------------------------------------
// Product image
// --------------------------------------------------

export interface IProductImage {
  url: string;
  publicId: string | null;
  alt: string | null;
  displayOrder: number;
}

// --------------------------------------------------
// Bulk pricing tier
// --------------------------------------------------

export interface IBulkPricingTier {
  minimumQuantity: number;
  pricePerUnit: number;
}

// --------------------------------------------------
// Product listing document
// --------------------------------------------------

export interface IProductListing {
  farmerId: Types.ObjectId;
  farmId: Types.ObjectId;
  cropId: Types.ObjectId;
  inventoryId: Types.ObjectId;

  title: string;
  description: string | null;

  category: string;
  cropName: string;
  variety: string | null;

  grade: ProductGrade;

  availableQuantity: number;
  reservedQuantity: number;
  soldQuantity: number;

  saleUnit: ProductSaleUnit;

  pricingType: ProductPricingType;
  pricePerUnit: number;
  minimumOrderQuantity: number;

  bulkPricing: IBulkPricingTier[];

  buyerType: ProductBuyerType;

  harvestDate: Date | null;
  expiryDate: Date | null;

  images: IProductImage[];

  status: ProductListingStatus;

  createdAt: Date;
  updatedAt: Date;
}

// --------------------------------------------------
// Validation helpers
// --------------------------------------------------

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID");

// Date validation: YYYY-MM-DD + real calendar date
const optionalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Invalid calendar date")
  .nullable()
  .optional();

// --------------------------------------------------
// Image validation
// --------------------------------------------------

const productImageSchema = z
  .object({
    url: z.string().url().max(2048),

    publicId: z.string().trim().max(255).nullable().optional(),

    alt: z.string().trim().max(150).nullable().optional(),

    displayOrder: z.number().int().min(0).max(20),
  })
  .strict();

// --------------------------------------------------
// Bulk pricing validation
// --------------------------------------------------

const bulkPricingSchema = z
  .object({
    minimumQuantity: z.number().positive().max(100000000),

    pricePerUnit: z.number().positive().max(100000000),
  })
  .strict();

// --------------------------------------------------
// Shared listing fields
// --------------------------------------------------

const productListingFields = {
  title: z.string().trim().min(3).max(150),

  description: z.string().trim().max(3000).nullable().optional(),

  grade: z.nativeEnum(ProductGrade).default(ProductGrade.UNGRADED),

  saleUnit: z.nativeEnum(ProductSaleUnit),

  pricingType: z.nativeEnum(ProductPricingType),

  pricePerUnit: z.number().positive().max(100000000),

  minimumOrderQuantity: z.number().positive().max(100000000),

  bulkPricing: z.array(bulkPricingSchema).max(20).default([]),

  buyerType: z.nativeEnum(ProductBuyerType).default(ProductBuyerType.BOTH),

  harvestDate: optionalDateSchema,

  expiryDate: optionalDateSchema,

  images: z.array(productImageSchema).max(10).default([]),
};

// --------------------------------------------------
// Shared cross-field validation
// --------------------------------------------------

function validatePricing(
  data: {
    pricingType: ProductPricingType;
    bulkPricing: IBulkPricingTier[];
    minimumOrderQuantity: number;
    expiryDate?: string | null;
    harvestDate?: string | null;
  },
  ctx: z.RefinementCtx,
  listingQuantity?: number,
) {
  if (
    data.pricingType === ProductPricingType.BULK &&
    data.bulkPricing.length === 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Bulk pricing tiers are required for bulk pricing",
      path: ["bulkPricing"],
    });
  }

  if (
    data.pricingType !== ProductPricingType.BULK &&
    data.bulkPricing.length > 0
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Bulk pricing tiers are only allowed for bulk pricing",
      path: ["bulkPricing"],
    });
  }

  const tierQuantities = data.bulkPricing.map((tier) => tier.minimumQuantity);

  if (new Set(tierQuantities).size !== tierQuantities.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Bulk pricing quantities must be unique",
      path: ["bulkPricing"],
    });
  }

  if (
    data.harvestDate &&
    data.expiryDate &&
    data.expiryDate < data.harvestDate
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Expiry date cannot be before harvest date",
      path: ["expiryDate"],
    });
  }

  if (listingQuantity !== undefined) {
    if (listingQuantity < data.minimumOrderQuantity) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Listing quantity cannot be less than minimum order quantity",
        path: ["listingQuantity"],
      });
    }

    for (const tier of data.bulkPricing) {
      if (tier.minimumQuantity > listingQuantity) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Bulk pricing quantity cannot exceed listing quantity",
          path: ["bulkPricing"],
        });
      }
    }
  }
}

// --------------------------------------------------
// Create product listing
// --------------------------------------------------

export const createProductListingSchema = z
  .object({
    inventoryId: objectIdSchema,

    title: productListingFields.title,

    description: productListingFields.description,

    grade: productListingFields.grade,

    saleUnit: productListingFields.saleUnit,

    pricingType: productListingFields.pricingType,

    pricePerUnit: productListingFields.pricePerUnit,

    minimumOrderQuantity: productListingFields.minimumOrderQuantity,

    bulkPricing: productListingFields.bulkPricing,

    buyerType: productListingFields.buyerType,

    harvestDate: productListingFields.harvestDate,

    expiryDate: productListingFields.expiryDate,

    images: productListingFields.images,

    listingQuantity: z.number().positive().max(100000000),
  })
  .strict()
  .superRefine((data, ctx) => {
    validatePricing(data, ctx, data.listingQuantity);
  });

// --------------------------------------------------
// Update product listing
// --------------------------------------------------

export const updateProductListingSchema = z
  .object({
    title: productListingFields.title.optional(),

    description: productListingFields.description,

    grade: z.nativeEnum(ProductGrade).optional(),

    saleUnit: z.nativeEnum(ProductSaleUnit).optional(),

    pricingType: z.nativeEnum(ProductPricingType).optional(),

    pricePerUnit: z.number().positive().max(100000000).optional(),

    minimumOrderQuantity: z.number().positive().max(100000000).optional(),

    bulkPricing: z.array(bulkPricingSchema).max(20).optional(),

    buyerType: z.nativeEnum(ProductBuyerType).optional(),

    harvestDate: productListingFields.harvestDate,

    expiryDate: productListingFields.expiryDate,

    images: z.array(productImageSchema).max(10).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one listing field must be provided",
  });

// --------------------------------------------------
// Inferred input types
// --------------------------------------------------

export type CreateProductListingInput = z.infer<
  typeof createProductListingSchema
>;

export type UpdateProductListingInput = z.infer<
  typeof updateProductListingSchema
>;
