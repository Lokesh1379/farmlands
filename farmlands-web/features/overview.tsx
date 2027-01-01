import { useErrorMessage } from "@/lib/localized-error";
import { useTranslate } from "@/lib/i18n";
import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  ClipboardList,
  Leaf,
  MessagesSquare,
} from "lucide-react";
import { call, rows, label, type Row, type User } from "@/lib/api";
type Metric = [string, string, string];
const inbox: Metric = ["Requests", "community/requests", "/community?tab=4"];
const network: Metric = ["Open posts", "community/posts", "/community"];
const orders: Metric = ["Orders", "me/orders", "/workspace/Orders"];
const profile: Metric = [
  "Active sessions",
  "auth/sessions",
  "/workspace/Sessions",
];
const dashboards: Record<string, [string, Metric[]]> = {
  FARMER: [
    "Farm overview",
    [
      ["Farms", "me/farms", "/workspace/Farms"],
      ["Crops", "me/crops", "/workspace/Crops"],
      ["Listings", "me/product-listings", "/workspace/Listings"],
      orders,
    ],
  ],
  CUSTOMER: ["Buying overview", [orders, inbox, network, profile]],
  FACTORY: ["Procurement overview", [inbox, network, orders, profile]],
  EXPERT: [
    "Consultation overview",
    [
      inbox,
      network,
      ["Verification", "community/verification", "/community?tab=5"],
      profile,
    ],
  ],
  ORGANIZATION: ["Donation overview", [inbox, network, profile]],
  ADMIN: [
    "Administration",
    [
      ["Audit entries", "admin/audit-logs", "/workspace/Audit%20log"],
      ["Verification", "community/verification", "/community?tab=5"],
      profile,
    ],
  ],
};
export function Overview({ user }: { user: User }) {
  const tr = useTranslate();
  const describeError = useErrorMessage();
  const [title, metrics] = dashboards[user.role];
  const queries = useQueries({
    queries: metrics.map(([, path]) => ({
      queryKey: [path],
      queryFn: () => call(path),
    })),
  });
  const entries = rows(queries[0].data);
  const icons = [Leaf, ChartNoAxesCombined, ClipboardList, MessagesSquare];
  return (
    <>
      <div className="welcomeDash">
        <div className="eyebrow">{tr(title)}</div>
        <h2>
          {tr("Welcome, ")}
          {user.firstName}
        </h2>
        <Link
          className="lime"
          href={
            user.role === "FARMER"
              ? "/workspace/Inventory"
              : user.role === "CUSTOMER"
                ? "/"
                : "/community"
          }
        >
          {user.role === "FARMER"
            ? tr("Manage inventory")
            : user.role === "CUSTOMER"
              ? tr("Browse produce")
              : tr("Open community")}
          <ArrowUpRight />
        </Link>
      </div>
      <div className="metrics">
        {metrics.map(([title, , href], i) => {
          const q = queries[i],
            Icon = icons[i];
          return (
            <Link key={title} href={href}>
              <Icon />
              <span>{tr(title)}</span>
              <b>
                {q.isPending
                  ? "…"
                  : q.error
                    ? tr("Unavailable")
                    : String(
                        (q.data?.pagination as Row)?.total ??
                          rows(q.data).length,
                      )}
              </b>
            </Link>
          );
        })}
      </div>
      <div className="bar">
        <h3>{tr(metrics[0][0])}</h3>
        <Link className="text" href={metrics[0][2]}>
          {tr("View all ")}
          <ArrowUpRight />
        </Link>
      </div>
      {queries[0].error ? (
        <p role="alert">{describeError(queries[0].error)}</p>
      ) : !entries.length ? (
        <p className="empty">{tr("No records to show yet.")}</p>
      ) : (
        entries.slice(0, 5).map((r, i) => (
          <Link href={metrics[0][2]} className="paper recordTitle" key={i}>
            <b>
              {String(
                r.farmName || r.orderNumber || r.title || label(r.action),
              )}
            </b>
            <span>
              {r.totalArea
                ? String(r.totalArea) + " " + tr(label(r.areaUnit))
                : new Date(String(r.createdAt)).toLocaleDateString("en-IN")}
            </span>
            <small>{tr(label(r.status))}</small>
          </Link>
        ))
      )}
    </>
  );
}
