import { useQuery } from "@tanstack/react-query";
export type Row = Record<string, unknown>;
export interface User {
  _id: string;
  firstName: string;
  lastName: string;
  role: string;
  adminRole?: string;
  email: string;
}
export interface Product {
  _id: string;
  title: string;
  pricePerUnit: number;
  saleUnit: string;
  availableQuantity: number;
  minimumOrderQuantity: number;
  description: string;
  category: string;
  grade: string;
  buyerType: string;
  pricingType: string;
  images: { url: string }[];
  bulkPricing: { minimumQuantity: number; pricePerUnit: number }[];
  harvestDate?: string;
}
export type Line = { product: Product; qty: number; offer?: number };
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(n);
export const label = (s: unknown) =>
  String(s ?? "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
export const unit = (p: Product) =>
  p.saleUnit === "KILOGRAM" ? "kg" : p.saleUnit.toLowerCase();
export const photo = (p: Product) => {
  const url = p.images?.[0]?.url;
  return url?.match(/^https:\/\//)
    ? url
    : url?.match(/^http:\/\/127\.0\.0\.1:3000\/photos\/\d+\.jpg$/)
      ? new URL(url).pathname
      : "/photos/3.jpg";
};
export function price({ product: p, qty, offer }: Line) {
  return (
    offer ??
    [...(p.bulkPricing || [])]
      .sort((a, b) => b.minimumQuantity - a.minimumQuantity)
      .find((t) => t.minimumQuantity <= qty)?.pricePerUnit ??
    p.pricePerUnit
  );
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public validation = false,
  ) {
    super(message);
  }
}
export async function call<T = Row>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {
    "Accept-Language":
      typeof document === "undefined"
        ? "en"
        : document.documentElement.lang || "en",
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch("/api/v1/" + path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      headers,
      ...(body !== undefined
        ? {
            body: JSON.stringify(body),
          }
        : {}),
    });
  } catch {
    throw new ApiError("Could not reach FarmLand. Please try again.", 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) {
    const errors = json?.errors ?? json?.error?.details;
    const detail = Array.isArray(errors)
      ? errors.map((x) => x.message).join(" ")
      : Object.values(errors?.fieldErrors ?? errors ?? {})
          .flat()
          .filter((x) => typeof x === "string")
          .join(" ");
    throw new ApiError(
      detail || json?.message || "Could not reach FarmLand. Please try again.",
      res.status,
      typeof json?.code === "string"
        ? json.code
        : typeof json?.error?.code === "string"
          ? json.error.code
          : undefined,
      Boolean(detail),
    );
  }
  return json.data ?? json;
}
export function useData<T = Row>(path: string, enabled = true) {
  return useQuery({
    queryKey: [path],
    queryFn: () => call<T>(path),
    enabled: enabled && !!path,
    retry: false,
  });
}
export function rows(data: Row | undefined): Row[] {
  return data ? (Object.values(data).find(Array.isArray) as Row[]) || [] : [];
}
export const params = (v: Row) =>
  new URLSearchParams(
    Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x !== "" && x != null)
        .map(([k, x]) => [k, String(x)]),
    ),
  ).toString();
