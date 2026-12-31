import User from "../../users/user.model.js";
import { UserRole, UserStatus } from "../../users/user.types.js";
import { AdminRole } from "../permissions/permission.types.js";

export interface GetAdministratorsInput {
  page?: number;
  limit?: number;
  search?: string;
  adminRole?: AdminRole;
}

export interface AdministratorListItem {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  adminRole: AdminRole | null;
  status: UserStatus;
  isEmailVerified: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
}

export interface GetAdministratorsResult {
  administrators: AdministratorListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getAdministrators(
  input: GetAdministratorsInput = {},
): Promise<GetAdministratorsResult> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(input.limit ?? 10)));

  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {
    role: UserRole.ADMIN,
  };

  if (input.adminRole) {
    filter.adminRole = input.adminRole;
  }

  const search = input.search?.trim();

  if (search) {
    const searchRegex = new RegExp(escapeRegex(search), "i");

    filter.$or = [
      { firstName: searchRegex },
      { lastName: searchRegex },
      { email: searchRegex },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(
        "_id firstName lastName email adminRole status isEmailVerified lastLoginAt createdAt",
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    User.countDocuments(filter),
  ]);

  const administrators: AdministratorListItem[] = users.map((user) => ({
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    adminRole: user.adminRole ?? null,
    status: user.status,
    isEmailVerified: user.isEmailVerified,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  }));

  const totalPages = Math.ceil(total / limit);

  return {
    administrators,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}
