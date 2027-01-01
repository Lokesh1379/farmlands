import { LANGUAGES, useLocale, useTranslate, type Locale } from "@/lib/i18n";
import { Overview } from "./overview";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, ArrowUpRight, LogOut, ChevronRight, MapPin } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import {
  Form,
  f,
  num,
  choice,
  State,
  type Field,
  type Option,
} from "@/components/forms";
import { useUI } from "@/lib/ui";
import {
  useData,
  call,
  label,
  money,
  rows,
  type Row,
  type User,
} from "@/lib/api";
export const resources: Record<string, string> = {
  Farms: "me/farms",
  Crops: "me/crops",
  Inventory: "me/inventory",
  Listings: "me/product-listings",
  Orders: "me/orders",
  "Low stock": "me/inventory/alerts/low-stock",
  "Stock summary": "me/inventory/dashboard-summary",
  "Farmer profile": "me/farmer-profile",
  Profile: "users/me/profile",
  Sessions: "auth/sessions",
  Administrators: "admin/administrators",
  "Audit log": "admin/audit-logs",
};
const createNames: Record<string, string> = {
  Farms: "Add farm",
  Crops: "Add crop",
  Inventory: "Add inventory",
  Listings: "Create listing",
  Administrators: "Invite administrator",
};
export function tabs(user: User) {
  return [
    "Overview",
    ...(user.role === "FARMER"
      ? [
          "Farms",
          "Crops",
          "Inventory",
          "Listings",
          "Orders",
          "Low stock",
          "Stock summary",
          "Farmer profile",
        ]
      : ["CUSTOMER", "FACTORY"].includes(user.role)
        ? ["Orders"]
        : user.role === "ADMIN"
          ? [
              ...(user.adminRole === "SUPER_ADMIN" ? ["Administrators"] : []),
              "Audit log",
            ]
          : []),
    "Profile",
    "Sessions",
  ];
}
const address = [
  "village",
  "city",
  "district",
  "state",
  "postalCode",
  "country",
];
const areas = choice("areaUnit", ["ACRE", "HECTARE", "GUNTHA", "CENT"]);
const adminRole = choice("adminRole", [
  "OPERATIONS_ADMIN",
  "FINANCE_ADMIN",
  "SUPPORT_ADMIN",
  "CONTENT_MODERATOR",
  "EXPERT_MANAGER",
]);
const date = (key: string): Field => f(key, undefined, "date", true);
const units = [
  "KILOGRAM",
  "GRAM",
  "QUINTAL",
  "TONNE",
  "LITRE",
  "PIECE",
  "BAG",
  "CRATE",
];
const roles = choice("buyerType", ["BOTH", "CUSTOMER", "FACTORY"]);
const itemId = (r: Row) => String(r._id || r.id);
function options(records: Row[], key: string): Option[] {
  return records.map((r) => [itemId(r), String(r[key])]);
}
function fieldsFor(
  group: string,
  create: boolean,
  farms: Row[],
  crops: Row[],
  items: Row[],
): Field[] {
  const farm = choice(
    "farmId",
    options(
      farms.filter((r) => r.status === "ACTIVE"),
      "farmName",
    ),
    "Farm",
  );
  switch (group) {
    case "Farms":
      return [
        f("farmName"),
        choice("ownershipType", [
          "OWNED",
          "LEASED",
          "SHARED",
          "CONTRACTED",
          "OTHER",
        ]),
        num("totalArea", undefined, 0.001),
        areas,
        ...address.map((k) =>
          f(
            k,
            undefined,
            "text",
            ["postalCode", "city", "country"].includes(k),
          ),
        ),
      ];
    case "Crops":
      return [
        ...(create ? [farm] : []),
        f("cropName"),
        choice("category", [
          "CEREALS",
          "PULSES",
          "OILSEEDS",
          "VEGETABLES",
          "FRUITS",
          "SPICES",
          "FLOWERS",
          "FIBER_CROPS",
          "PLANTATION_CROPS",
          "MEDICINAL_PLANTS",
          "OTHER",
        ]),
        choice("season", ["RABI", "KHARIF", "ZAID", "YEAR_ROUND"]),
        num("cultivatedArea", undefined, 0.001),
        areas,
        date("sowingDate"),
        date("expectedHarvestDate"),
        ...(!create ? [date("actualHarvestDate")] : []),
      ];
    case "Inventory":
      return [
        f("itemName"),
        ...(create
          ? [
              choice("category", [
                "HARVESTED_PRODUCE",
                "SEEDS",
                "FERTILIZERS",
                "EQUIPMENT",
                "MACHINERY",
                "PESTICIDES",
                "CROP_PROTECTION",
                "IRRIGATION_SUPPLIES",
                "OTHER",
              ]),
              { ...farm, optional: true },
              {
                ...choice(
                  "cropId",
                  options(
                    crops.filter((c) => c.status === "HARVESTED"),
                    "cropName",
                  ),
                  "Harvested crop",
                ),
                optional: true,
              },
              num("quantity", undefined, 0.001),
              choice("unit", [
                ...units,
                "PACKET",
                "BOX",
                "BOTTLE",
                "UNIT",
                "MILLILITRE",
              ]),
            ]
          : []),
        num("lowStockThreshold", undefined, 0, 0),
        f("supplierName", undefined, "text", true),
      ];
    case "Listings":
      return [
        ...(create
          ? [
              choice(
                "inventoryId",
                options(
                  items.filter(
                    (r) =>
                      r.category === "HARVESTED_PRODUCE" &&
                      r.status === "ACTIVE",
                  ),
                  "itemName",
                ),
                "Produce inventory",
              ),
              num("listingQuantity", undefined, 0.001),
              choice("saleUnit", units),
              choice("pricingType", ["FIXED", "NEGOTIABLE", "BULK"]),
              f(
                "tiers",
                "Bulk tiers (quantity=price, separated by commas)",
                "text",
                true,
              ),
            ]
          : []),
        f("title"),
        f("description", undefined, "textarea", true),
        num("pricePerUnit", "Price per unit (₹)", 0.01),
        num("minimumOrderQuantity", undefined, 0.001, 1),
        roles,
        date("expiryDate"),
        f("image", "Photo URL", "url", true),
      ];
    case "Profile":
      return [
        f("firstName"),
        f("lastName"),
        f("displayName"),
        choice(
          "preferredLanguage",
          LANGUAGES.map(({ code, nativeName }) => [code, nativeName]),
        ),
        ...address.map((k) => f(k, undefined, "text", true)),
      ];
    case "Farmer profile":
      return [
        num("farmingExperienceYears"),
        choice("primaryFarmingType", [
          "FIELD_CROPS",
          "HORTICULTURE",
          "DAIRY",
          "POULTRY",
          "LIVESTOCK",
          "FISHERIES",
          "MIXED",
          "OTHER",
        ]),
        choice("primaryOccupation", ["FARMING", "FARMING_AND_OTHER", "OTHER"]),
      ];
    case "Administrators":
      return create
        ? [
            f("firstName"),
            f("lastName"),
            f("email", "Email", "email"),
            adminRole,
          ]
        : [adminRole];
    default:
      return [];
  }
}
const enumFields = new Set([
  "status",
  "role",
  "adminRole",
  "category",
  "season",
  "areaUnit",
  "ownershipType",
  "unit",
  "saleUnit",
  "pricingType",
  "buyerType",
  "grade",
  "transactionType",
  "primaryFarmingType",
  "primaryOccupation",
  "cancellationReason",
  "action",
  "kind",
]);
function format(
  key: string,
  v: unknown,
  tr: ReturnType<typeof useTranslate>,
  locale: Locale,
): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "object")
    return (
      Object.entries(v)
        .filter(([k, val]) => !k.endsWith("Id") && k !== "_id" && val != null)
        .map(
          ([k, x]) =>
            (isNaN(Number(k)) ? tr(label(k)) + " · " : "") +
            format(k, x, tr, locale),
        )
        .join("   /   ") || "—"
    );
  if (typeof v === "number" && /amount|cost|price|subtotal/i.test(key))
    return money(v);
  if (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v))
    return new Date(v).toLocaleDateString(locale + "-IN", {
      dateStyle: "medium",
    });
  if (typeof v === "boolean") return tr(v ? "Yes" : "No");
  if (key === "preferredLanguage")
    return LANGUAGES.find((l) => l.code === v)?.nativeName ?? String(v);
  return enumFields.has(key) ? tr(label(v)) : String(v);
}
function RecordView({ record }: { record: Row }) {
  const tr = useTranslate();
  const { locale } = useLocale();
  return (
    <dl>
      {Object.entries(record)
        .filter(
          ([k, v]) =>
            !k.endsWith("Id") &&
            !["_id", "id", "__v", "images"].includes(k) &&
            v != null,
        )
        .map(([k, v]) => (
          <div key={k}>
            <dt>{tr(label(k))}</dt>
            <dd>{format(k, v, tr, locale)}</dd>
          </div>
        ))}
    </dl>
  );
}
export function Editor() {
  const tr = useTranslate();
  const { setLocale } = useLocale();
  const { panel, open } = useUI(),
    client = useQueryClient(),
    d = panel!.data!,
    group = String(d.group),
    record = (d.record || {}) as Row;
  const create = !!d.create,
    custom = !!d.path;
  const farms = useData(
    "me/farms",
    create && ["Crops", "Inventory"].includes(group),
  );
  const crops = useData("me/crops", create && group === "Inventory");
  const items = useData("me/inventory", create && group === "Listings");
  const fields = custom
    ? (d.fields as Field[])
    : fieldsFor(
        group,
        create,
        rows(farms.data),
        rows(crops.data),
        rows(items.data),
      );
  const initial: Row = { ...record, ...((record.address as Row) || {}) };
  for (const k of Object.keys(initial))
    if (k.endsWith("Date") && initial[k])
      initial[k] = String(initial[k]).slice(0, 10);
  const missing = fields.find((x) => x.options?.length === 0 && !x.optional);
  return (
    <>
      {missing && (
        <p>
          {tr("First add an available {item} in your workspace.", {
            item: tr(missing.title || label(missing.key)),
          })}
        </p>
      )}
      {group === "Inventory" && create && (
        <p>
          {tr(
            "For harvested produce, select both the farm and its harvested crop. Leave crop blank for supplies.",
          )}
        </p>
      )}
      {d.note ? <p>{tr(String(d.note))}</p> : null}
      <Form
        fields={fields}
        initial={initial}
        submit={String(d.submit || "Save changes")}
        save={async (body) => {
          let path =
            resources[group] +
            (create || group.includes("profile") || group === "Profile"
              ? ""
              : "/" + itemId(record));
          if (!custom && group === "Administrators")
            path = create ? "admin/invitations" : path + "/role";
          if (!custom && ["Farms", "Profile"].includes(group)) {
            const a: Row = {};
            for (const k of address) {
              if (body[k]) a[k] = body[k];
              delete body[k];
            }
            if (Object.keys(a).length) body.address = a;
          }
          if (body.image) {
            if (!String(body.image).startsWith("https://"))
              throw Error(tr("Choose an HTTPS photo"));
            body.images = [{ url: body.image, displayOrder: 0 }];
            delete body.image;
          }
          if (body.tiers) {
            body.bulkPricing = String(body.tiers)
              .split(",")
              .map((t) => {
                const [minimumQuantity, pricePerUnit] = t
                  .split("=")
                  .map(Number);
                return { minimumQuantity, pricePerUnit };
              });
            delete body.tiers;
          }
          if (body.longitude !== undefined) {
            body.coordinates = [body.longitude, body.latitude];
            delete body.longitude;
            delete body.latitude;
          }
          const payload = { ...body, ...((d.body as Row) || {}) };
          await call(
            String(d.path || path),
            String(d.method || (create ? "POST" : "PATCH")),
            Object.keys(payload).length ? payload : undefined,
          );
          if (
            group === "Profile" &&
            LANGUAGES.some(
              (language) => language.code === body.preferredLanguage,
            )
          )
            setLocale(body.preferredLanguage as Locale);
          await client.invalidateQueries();
          open();
          toast.success(tr("Changes saved"));
        }}
      />
    </>
  );
}
export function RecordPanel() {
  const { panel, user } = useUI(),
    d = panel!.data!,
    q = useData(String(d.path || ""), !!d.path);
  if (d.path && !q.data) return <State query={q} />;
  const record = (
    q.data
      ? ((q.data.order ||
          q.data.inventory ||
          q.data.farm ||
          q.data.crop ||
          q.data.listing ||
          q.data) as Row)
      : d.record
  ) as Row;
  return (
    <>
      <RecordView record={record} />
      {user && d.group ? (
        <Actions group={String(d.group)} r={d.record as Row} user={user} />
      ) : null}
    </>
  );
}
function Actions({ group: g, r, user }: { group: string; r: Row; user: User }) {
  const tr = useTranslate();
  const { open } = useUI(),
    base = resources[g] + "/" + itemId(r),
    s = String(r.status);
  function action(
    title: string,
    path: string,
    fields: Field[] = [],
    body: Row = {},
    method = "PATCH",
  ) {
    return (
      <button
        onClick={() =>
          open(title, {
            editor: true,
            path,
            fields,
            body,
            method,
            submit: title,
            note: "Please confirm this action.",
          })
        }
      >
        {tr(title)}
      </button>
    );
  }
  const transitions: Record<string, string[]> = {
    PLANNED: ["SOWN", "CANCELLED"],
    SOWN: ["GROWING", "HARVESTED", "CANCELLED"],
    GROWING: ["HARVESTED", "CANCELLED"],
  };
  const canEdit =
    [
      "Farms",
      "Crops",
      "Inventory",
      "Listings",
      "Profile",
      "Farmer profile",
      "Administrators",
    ].includes(g) &&
    !["ARCHIVED", "INACTIVE", "CANCELLED", "HARVESTED"].includes(s) &&
    r.adminRole !== "SUPER_ADMIN";
  return (
    <div className="links">
      {canEdit && (
        <button
          onClick={() =>
            open("Edit " + g.toLowerCase(), {
              editor: true,
              group: g,
              record: r,
            })
          }
        >
          {tr("Edit")}
        </button>
      )}
      {g === "Farms" &&
        s === "ACTIVE" &&
        action("Deactivate", base + "/deactivate")}
      {g === "Crops" &&
        transitions[s] &&
        action("Update status", base + "/status", [
          choice("status", transitions[s]),
        ])}
      {g === "Inventory" && (
        <>
          {s === "ACTIVE" &&
            action(
              "Record movement",
              base + "/movements",
              [
                choice("transactionType", [
                  "PURCHASE",
                  "HARVEST",
                  "SALE",
                  "CONSUMPTION",
                  "WASTAGE",
                  "TRANSFER_IN",
                  "TRANSFER_OUT",
                ]),
                num("quantity", undefined, 0.001),
              ],
              {},
              "POST",
            )}
          <button
            onClick={() =>
              open("Transactions", { path: base + "/transactions" })
            }
          >
            {tr("Transactions")}
          </button>
          {s === "ACTIVE" && action("Archive", base + "/archive")}
        </>
      )}
      {g === "Listings" && s !== "ARCHIVED" && (
        <>
          {s === "ACTIVE"
            ? action("Pause", base + "/pause")
            : action("Activate", base + "/activate")}
          {action("Archive", base + "/archive")}
        </>
      )}
      {g === "Orders" &&
        user.role === "FARMER" &&
        s === "PENDING_FARMER_CONFIRMATION" && (
          <>
            {action("Accept order", base + "/accept")}
            {action("Reject order", base + "/reject", [
              choice("cancellationReason", [
                "FARMER_REJECTED",
                "PRODUCT_UNAVAILABLE",
                "DELIVERY_ISSUE",
                "OTHER",
              ]),
            ])}
          </>
        )}
      {g === "Orders" &&
        s ===
          (user.role === "FARMER" ? "OFFER_PENDING" : "COUNTER_OFFERED") && (
          <>
            {action("Accept offer", base + "/negotiate", [], {
              action: "ACCEPT",
            })}
            {action(
              "Counter",
              base + "/negotiate",
              [num("counterPricePerUnit", "Counter price", 0.01)],
              { action: "COUNTER" },
            )}
            {action("Decline offer", base + "/negotiate", [], {
              action: "REJECT",
            })}
          </>
        )}
      {g === "Profile" && (
        <>
          {action("Set location", "users/me/profile/location", [
            { ...num("latitude", undefined, -90), max: 90 },
            { ...num("longitude", undefined, -180), max: 180 },
          ])}
          {action(
            "Remove location",
            "users/me/profile/location",
            [],
            {},
            "DELETE",
          )}
          <button onClick={() => open("Change password")}>
            {tr("Change password")}
          </button>
          <button onClick={() => open("Verify mobile")}>
            {tr("Verify mobile")}
          </button>
          {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && (
            <button onClick={() => open("Link Google")}>
              {tr("Link Google")}
            </button>
          )}
        </>
      )}
      {g === "Sessions" &&
        (r.isCurrent ? (
          <span>{tr("Current session")}</span>
        ) : (
          action("Revoke session", base, [], {}, "DELETE")
        ))}
    </div>
  );
}
export function Workspace({ group, user }: { group: string; user: User }) {
  const tr = useTranslate();
  const { locale } = useLocale();
  const list = tabs(user),
    g = list.includes(group) ? group : list[0];
  const [page, setPage] = useState(1),
    paged = ["Listings", "Orders", "Audit log", "Administrators"].includes(g);
  const q = useData(
    g === "Overview" ? "" : resources[g] + (paged ? "?page=" + page : ""),
  );
  const records = rows(q.data),
    single = (q.data?.profile || q.data?.summary) as Row | undefined,
    { open } = useUI();
  const pagination = q.data?.pagination as Row | undefined;
  return (
    <div className="workspace">
      <aside>
        <div className="identity">
          <span>{user.firstName[0]}</span>
          <div>
            {user.firstName}
            <small>{tr(label(user.role))}</small>
          </div>
        </div>
        {list.map((t) => (
          <Link
            aria-current={t === g ? "page" : undefined}
            key={t}
            href={"/workspace/" + encodeURIComponent(t)}
          >
            {tr(t)}
            <ChevronRight />
          </Link>
        ))}
        <Link href="/community">
          {tr("Community")}
          <ArrowUpRight />
        </Link>
      </aside>
      <section>
        {g === "Overview" ? (
          <Overview user={user} />
        ) : (
          <>
            <div className="bar">
              <h2>{tr(g)}</h2>
              {createNames[g] && (
                <button
                  className="primary"
                  onClick={() =>
                    open(createNames[g], {
                      editor: true,
                      group: g,
                      create: true,
                      submit: createNames[g],
                    })
                  }
                >
                  <Plus />
                  {tr(createNames[g])}
                </button>
              )}
              {g === "Sessions" && (
                <button
                  className="outline"
                  onClick={() => open("Sign out everywhere", { logout: true })}
                >
                  {tr("Sign out everywhere")}
                </button>
              )}
            </div>
            <State query={q} />
            {single && (
              <div className="paper">
                <RecordView record={single} />
                <Actions group={g} r={single} user={user} />
              </div>
            )}
            {q.data && !single && !records.length && (
              <div className="empty">
                {tr("No records to show yet.")}
                {g === "Orders" && (
                  <Link href="/">{tr("Explore the market")}</Link>
                )}
              </div>
            )}
            {records.map((r, i) => {
              const name =
                r.farmName ||
                (g === "Crops" && r.cropName) ||
                r.itemName ||
                r.title ||
                r.orderNumber ||
                r.action ||
                r.email ||
                r.deviceName ||
                g;
              const title = String(name);
              const path =
                [
                  "Farms",
                  "Crops",
                  "Inventory",
                  "Listings",
                  "Audit log",
                ].includes(g) ||
                (g === "Orders" && user.role === "FARMER")
                  ? resources[g] + "/" + itemId(r)
                  : undefined;
              const info =
                r.quantity != null
                  ? r.quantity + " " + tr(label(r.unit))
                  : r.availableQuantity != null
                    ? r.availableQuantity + " " + tr(label(r.saleUnit))
                    : r.totalAmount != null
                      ? money(Number(r.totalAmount))
                      : r.totalArea
                        ? r.totalArea + " " + tr(label(r.areaUnit))
                        : r.adminRole
                          ? tr(label(r.adminRole))
                          : format("createdAt", r.createdAt, tr, locale);
              return (
                <article className="record" key={i}>
                  <button
                    className="recordTitle"
                    onClick={() =>
                      open("Record details", { record: r, path, group: g })
                    }
                  >
                    <b>{title}</b>
                    <span>{String(info)}</span>
                    <small>{tr(label(r.status))}</small>
                    <ChevronRight />
                  </button>
                  <Actions group={g} r={r} user={user} />
                </article>
              );
            })}
            {pagination && Number(pagination.totalPages) > 1 && (
              <div className="links">
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                  {tr("Previous")}
                </button>
                {page}
                <button
                  disabled={page >= Number(pagination.totalPages)}
                  onClick={() => setPage(page + 1)}
                >
                  {tr("Next")}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
