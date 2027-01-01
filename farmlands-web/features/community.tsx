import { useTranslate, useLocale } from "@/lib/i18n";
import { useState } from "react";
import { ArrowUpRight, Plus } from "lucide-react";
import { choice, f, num, State, type Field } from "@/components/forms";
import { useUI } from "@/lib/ui";
import { useData, rows, label, money, type Row, type User } from "@/lib/api";
const kinds = ["PROCUREMENT", "DONATION", "VISIT", "CONSULTATION"];
const owners = ["FACTORY", "FARMER", "FARMER", "EXPERT"];
const names = [
  "Bulk procurement",
  "Donations",
  "Farm visits",
  "Consultations",
  "Requests & messages",
  "Verification",
];
const units = ["kg", "kg", "visitors", "sessions"];
export function Community({ user }: { user: User }) {
  const tr = useTranslate();
  const { locale } = useLocale();
  const [index, set] = useState(
    [4, 5].includes(Number(new URLSearchParams(location.search).get("tab")))
      ? Number(new URLSearchParams(location.search).get("tab"))
      : user.role === "ORGANIZATION"
        ? 1
        : user.role === "EXPERT"
          ? 3
          : 0,
  );
  const mode =
      index === 4 ? "requests" : index === 5 ? "verification" : "posts",
    kind = kinds[index],
    unit = units[index],
    posts = mode === "posts";
  const q = useData("community/" + mode),
    list = rows(q.data).filter((r) => !posts || r.kind === kind);
  const open = useUI((s) => s.open);
  const canApply =
    index === 0
      ? user.role === "FARMER"
      : index === 1
        ? user.role === "ORGANIZATION"
        : user.role !== "ADMIN" && (index === 2 || user.role !== "EXPERT");
  function act(
    title: string,
    path: string,
    method = "POST",
    fields: Field[] = [],
    body: Row = {},
    note = "",
  ) {
    return (
      <button
        onClick={() =>
          open(title, {
            editor: true,
            path: "community/" + path,
            method,
            fields,
            body,
            submit: title,
            note,
          })
        }
      >
        {tr(title)}
      </button>
    );
  }
  return (
    <section className="community">
      <div className="banner">
        <div className="eyebrow">{tr("FarmLand network")}</div>
        <h1>{tr("Community")}</h1>
        <p>{tr("Connect with growers, buyers and agricultural experts.")}</p>
      </div>
      <div className="categories">
        {names.map((n, i) => (
          <button key={n} aria-pressed={i === index} onClick={() => set(i)}>
            {tr(n)}
          </button>
        ))}
      </div>
      <div className="bar">
        <h2>{tr(names[index])}</h2>
        <div className="links">
          {owners[index] === user.role &&
            act(
              "Publish",
              mode,
              "POST",
              [
                f("title"),
                f("description", "Details", "textarea"),
                f("location"),
                num("remaining", "Capacity (" + unit + ")", 1),
                ...(index === 1 ? [] : [num("price", "Price per unit (₹)")]),
                f("until", "Closing date", "date"),
              ],
              { kind, ...(index === 1 ? { price: 0 } : {}) },
              index === 3
                ? "Expert verification is required before publishing."
                : "",
            )}
          {index === 5 && user.role !== "ADMIN" && act("Request review", mode)}
          <button onClick={() => q.refetch()}>{tr("Refresh")}</button>
        </div>
      </div>
      <State query={q} />
      {q.data && !list.length && (
        <div className="empty">
          {tr(
            [
              "No open bulk demands",
              "No available donations",
              "No upcoming visits",
              "No open consultations",
              "No requests yet",
              "No verification requests",
            ][index],
          )}
        </div>
      )}
      {list.map((r) => {
        const id = String(r._id),
          own = r.owner === user._id,
          route = mode + "/" + id;
        return (
          <article className="paper stack" key={id}>
            <b>{r.title ? String(r.title) : tr(label(r.role))}</b>
            {posts ? (
              <>
                <p>{String(r.description)}</p>
                <span>
                  {String(r.location)} · {String(r.ownerName)} ·{" "}
                  {Number(r.remaining)} {unit} · {money(Number(r.price))}
                  {tr(" per unit")}
                </span>
                <small>
                  {tr("Closes")}{" "}
                  {new Date(String(r.until)).toLocaleDateString(
                    locale + "-IN",
                    {
                      timeZone: "Asia/Kolkata",
                    },
                  )}
                </small>
                <div className="links">
                  {own
                    ? act("Close post", route, "DELETE")
                    : canApply &&
                      act(
                        index === 0 ? "Apply" : "Reserve",
                        route + "/request",
                        "POST",
                        [
                          {
                            ...num("quantity", "Quantity (" + unit + ")", 1, 1),
                            max: Number(r.remaining),
                          },
                        ],
                        {},
                        "This is a request for confirmation. No money will be collected.",
                      )}
                </div>
              </>
            ) : index === 5 ? (
              <>
                <p>
                  {String(r.userId)} · {tr(label(r.status))}
                </p>
                {user.adminRole === "SUPER_ADMIN" && r.status === "PENDING" && (
                  <div className="links">
                    {act("Approve", route, "PATCH", [], { status: "APPROVED" })}
                    {act("Reject", route, "PATCH", [], { status: "REJECTED" })}
                  </div>
                )}
              </>
            ) : (
              <>
                <p>
                  {String(r.applicantName)} · {Number(r.quantity)}
                  {tr(" units ·")} {money(Number(r.price) * Number(r.quantity))}{" "}
                  · {tr(label(r.status))}
                </p>
                {(r.messages as Row[]).map((m, i) => (
                  <p key={i}>
                    {m.author === user._id ? tr("You") : tr("Partner")} ·{" "}
                    {String(m.text)}
                  </p>
                ))}
                <div className="links">
                  {r.status === "REQUESTED" &&
                    (own ? (
                      <>
                        {act("Confirm", route, "PATCH", [], {
                          status: "CONFIRMED",
                        })}
                        {act("Decline", route, "PATCH", [], {
                          status: "DECLINED",
                        })}
                      </>
                    ) : (
                      act("Cancel request", route, "PATCH", [], {
                        status: "CANCELLED",
                      })
                    ))}
                  {own &&
                    r.status === "CONFIRMED" &&
                    act("Mark complete", route, "PATCH", [], {
                      status: "COMPLETED",
                    })}
                  {act("Message", route + "/messages", "POST", [
                    f("text", "Message", "textarea"),
                  ])}
                </div>
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}
