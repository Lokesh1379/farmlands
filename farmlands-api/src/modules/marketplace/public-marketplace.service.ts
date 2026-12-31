import ProductListing from "./product-listing.model.js";
import {
  ProductListingStatus,
  ProductGrade,
  ProductBuyerType,
} from "./product-listing.types.js";
import Farm from "../farms/farm.model.js";
import { Types } from "mongoose";

export type ProductSortBy =
  | "NEWEST"
  | "OLDEST"
  | "PRICE_LOW_TO_HIGH"
  | "PRICE_HIGH_TO_LOW";

export interface PublicProductQuery {
  page: number;
  limit: number;
  search?: string;
  category?: string;
  grade?: ProductGrade;
  buyerType?: ProductBuyerType;
  minPrice?: number;
  maxPrice?: number;
  sortBy: ProductSortBy;
  state?: string;
  district?: string;
  city?: string;
  village?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getPublicProducts(query: PublicProductQuery) {
  const {
    page,
    limit,
    search,
    category,
    grade,
    buyerType,
    minPrice,
    maxPrice,
    sortBy,
    state,
    district,
    city,
    village,
    lat,
    lng,
    radiusKm,
  } = query;
  const baseFilter = {
    status: ProductListingStatus.ACTIVE,
    $and: [{ $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }] }],
    availableQuantity: { $gt: 0 },
  };
  const buyerTypeFilter = buyerType
    ? {
        buyerType: {
          $in:
            buyerType === ProductBuyerType.CUSTOMER
              ? [ProductBuyerType.CUSTOMER, ProductBuyerType.BOTH]
              : buyerType === ProductBuyerType.FACTORY
                ? [ProductBuyerType.FACTORY, ProductBuyerType.BOTH]
                : [ProductBuyerType.BOTH],
        },
      }
    : {};
  const searchFilter = search?.trim()
    ? {
        $or: [
          {
            title: {
              $regex: escapeRegex(search.trim()),
              $options: "i",
            },
          },
          {
            cropName: {
              $regex: escapeRegex(search.trim()),
              $options: "i",
            },
          },
          {
            variety: {
              $regex: escapeRegex(search.trim()),
              $options: "i",
            },
          },
        ],
      }
    : {};

  const categoryFilter = category?.trim()
    ? { category: category.trim().toUpperCase() }
    : {};
  const gradeFilter = grade ? { grade } : {};
  const priceFilter =
    minPrice !== undefined || maxPrice !== undefined
      ? {
          pricePerUnit: {
            ...(minPrice !== undefined ? { $gte: minPrice } : {}),
            ...(maxPrice !== undefined ? { $lte: maxPrice } : {}),
          },
        }
      : {};

  const sortOptions: Record<ProductSortBy, Record<string, 1 | -1>> = {
    NEWEST: { createdAt: -1, _id: -1 },
    OLDEST: { createdAt: 1, _id: 1 },
    PRICE_LOW_TO_HIGH: { pricePerUnit: 1, _id: 1 },
    PRICE_HIGH_TO_LOW: { pricePerUnit: -1, _id: -1 },
  };
  const farmAddressFilter = {
    ...(state?.trim()
      ? {
          "address.state": {
            $regex: `^${escapeRegex(state.trim())}$`,
            $options: "i",
          },
        }
      : {}),

    ...(district?.trim()
      ? {
          "address.district": {
            $regex: `^${escapeRegex(district.trim())}$`,
            $options: "i",
          },
        }
      : {}),

    ...(city?.trim()
      ? {
          "address.city": {
            $regex: `^${escapeRegex(city.trim())}$`,
            $options: "i",
          },
        }
      : {}),

    ...(village?.trim()
      ? {
          "address.village": {
            $regex: `^${escapeRegex(village.trim())}$`,
            $options: "i",
          },
        }
      : {}),
  };

  const hasAddressFilter =
    Boolean(state?.trim()) ||
    Boolean(district?.trim()) ||
    Boolean(city?.trim()) ||
    Boolean(village?.trim());

  const hasNearbyFilter =
    lat !== undefined && lng !== undefined && radiusKm !== undefined;

  let matchingFarmIds: Types.ObjectId[] | undefined;

  if (hasNearbyFilter) {
    const nearbyFarms = await Farm.aggregate<{
      _id: Types.ObjectId;
    }>([
      {
        $geoNear: {
          near: {
            type: "Point",
            coordinates: [lng, lat],
          },
          distanceField: "distance",
          maxDistance: radiusKm * 1000,
          spherical: true,
          query: farmAddressFilter,
        },
      },
      {
        $project: {
          _id: 1,
        },
      },
    ]);

    matchingFarmIds = nearbyFarms.map(
      (farm) => new Types.ObjectId(String(farm._id)),
    );
  } else if (hasAddressFilter) {
    const farmIds = await Farm.distinct("_id", farmAddressFilter);

    matchingFarmIds = farmIds.map((id) => new Types.ObjectId(String(id)));
  }

  const locationFilter =
    matchingFarmIds !== undefined ? { farmId: { $in: matchingFarmIds } } : {};
  const finalFilter = {
    ...baseFilter,
    ...searchFilter,
    ...categoryFilter,
    ...gradeFilter,
    ...buyerTypeFilter,
    ...priceFilter,
    ...locationFilter,
  };

  const skip = (page - 1) * limit;

  const [products, total] = await Promise.all([
    ProductListing.find(finalFilter)
      .select({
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
      })
      .sort(sortOptions[sortBy])
      .skip(skip)
      .limit(limit)
      .lean(),

    ProductListing.countDocuments(finalFilter),
  ]);

  return {
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
}
