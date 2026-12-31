import { Types } from "mongoose";

import ProductListing from "./product-listing.model.js";
import Farm from "../farms/farm.model.js";
import User from "../users/user.model.js";
import FarmerProfile from "../farmers/farmer-profile.model.js";

import { ProductListingStatus } from "./product-listing.types.js";
import { FarmStatus } from "../farms/farm.types.js";
import { UserRole, UserStatus } from "../users/user.types.js";
import UserProfile from "../user-profiles/user-profile.model.js";

export class ProductDetailsServiceError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ProductDetailsServiceError";
  }
}

export async function getPublicProductDetails(productId: Types.ObjectId) {
  const product = await ProductListing.findOne({
    _id: productId,
    status: ProductListingStatus.ACTIVE,
    $and: [{ $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }] }],
    availableQuantity: { $gt: 0 },
  })
    .select({
      farmerId: 1,
      farmId: 1,
      title: 1,
      description: 1,
      category: 1,
      cropName: 1,
      variety: 1,
      grade: 1,
      availableQuantity: 1,
      saleUnit: 1,
      pricingType: 1,
      pricePerUnit: 1,
      minimumOrderQuantity: 1,
      bulkPricing: 1,
      buyerType: 1,
      harvestDate: 1,
      expiryDate: 1,
      images: 1,
      createdAt: 1,
      updatedAt: 1,
    })
    .lean();

  if (!product) {
    throw new ProductDetailsServiceError(
      "Product not found or unavailable",
      "PRODUCT_NOT_FOUND",
    );
  }

  const [farm, farmer] = await Promise.all([
    Farm.findOne({
      _id: product.farmId,
      farmerId: product.farmerId,
      status: FarmStatus.ACTIVE,
    })
      .select({
        farmName: 1,
        ownershipType: 1,
        address: 1,
      })
      .lean(),

    User.findOne({
      _id: product.farmerId,
      role: UserRole.FARMER,
      status: UserStatus.ACTIVE,
    })
      .select({
        firstName: 1,
        lastName: 1,
        avatarUrl: 1,
      })
      .lean(),
  ]);

  if (!farm || !farmer) {
    throw new ProductDetailsServiceError(
      "Product is currently unavailable",
      "PRODUCT_NOT_FOUND",
    );
  }

  const [userProfile, farmerProfile] = await Promise.all([
    UserProfile.findOne({
      userId: product.farmerId,
    })
      .select({
        displayName: 1,
        avatarUrl: 1,
        preferredLanguage: 1,
      })
      .lean(),

    FarmerProfile.findOne({
      userId: product.farmerId,
    })
      .select({
        farmingExperienceYears: 1,
        primaryFarmingType: 1,
        farmingPractices: 1,
        verificationStatus: 1,
      })
      .lean(),
  ]);

  const fallbackName = [farmer.firstName, farmer.lastName]
    .filter(Boolean)
    .join(" ");

  return {
    product: {
      _id: product._id,
      title: product.title,
      description: product.description,
      category: product.category,
      cropName: product.cropName,
      variety: product.variety,
      grade: product.grade,
      availableQuantity: product.availableQuantity,
      saleUnit: product.saleUnit,
      pricingType: product.pricingType,
      pricePerUnit: product.pricePerUnit,
      minimumOrderQuantity: product.minimumOrderQuantity,
      bulkPricing: product.bulkPricing,
      buyerType: product.buyerType,
      harvestDate: product.harvestDate,
      expiryDate: product.expiryDate,
      images: product.images,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    },

    farm: {
      farmName: farm.farmName,
      ownershipType: farm.ownershipType,
      address: { district: farm.address.district, state: farm.address.state, country: farm.address.country },
    },

    farmer: {
      displayName: userProfile?.displayName || fallbackName,
      avatarUrl: userProfile?.avatarUrl || farmer.avatarUrl || null,
      preferredLanguage: userProfile?.preferredLanguage || "en",
      farmingExperienceYears: farmerProfile?.farmingExperienceYears ?? null,
      primaryFarmingType: farmerProfile?.primaryFarmingType ?? null,
      farmingPractices: farmerProfile?.farmingPractices ?? [],
      verificationStatus: farmerProfile?.verificationStatus ?? null,
    },
  };
}
