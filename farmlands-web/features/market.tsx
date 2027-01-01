import { useTranslate } from "@/lib/i18n";
import { useState, useEffect } from "react";
import {
  Heart,
  ArrowRight,
  Plus,
  Minus,
  Search,
  SlidersHorizontal,
  MapPin,
  ShoppingBasket,
  ChevronLeft,
  ChevronRight,
  Leaf,
  LayoutGrid,
  Apple,
  Carrot,
  Wheat,
  Trash2,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  call,
  label,
  params,
  useData,
  photo,
  price,
  money,
  unit,
  type Product,
  type Line,
  type Row,
} from "@/lib/api";
import { useUI } from "@/lib/ui";
import { Form, f, num, choice, State } from "@/components/forms";
import Link from "next/link";
const moreCategories = [
  "PULSES",
  "OILSEEDS",
  "FLOWERS",
  "FIBER_CROPS",
  "PLANTATION_CROPS",
  "MEDICINAL_PLANTS",
  "OTHER",
];
const categories = [
  ["", "All produce", LayoutGrid],
  ["VEGETABLES", "Vegetables", Carrot],
  ["FRUITS", "Fruits", Apple],
  ["CEREALS", "Grains", Wheat],
  ["SPICES", "Spices", Leaf],
] as const;
const slides = [
  [
    "Direct from farms",
    "Fresh harvest,",
    "closer to home.",
    "Shop produce",
    "/harvest.png",
  ],
  [
    "For growers",
    "Your farm,",
    "your storefront.",
    "Start selling",
    "/photos/2.jpg",
  ],
  [
    "Beyond the market",
    "Find your",
    "farm community.",
    "Explore community",
    "/photos/17.jpg",
  ],
];
function Hero() {
  const tr = useTranslate();
  const [index, set] = useState(0),
    [tag, title, italic, cta, img] = slides[index];
  const { open, user } = useUI();
  return (
    <section
      className="hero"
      style={{
        backgroundImage:
          "linear-gradient(90deg,rgba(5,35,19,.74),rgba(5,30,16,.36) 44%,transparent 73%),url(" +
          img +
          ")",
      }}
    >
      <div className="heroCopy">
        <div className="eyebrow">
          <Leaf size={17} />
          {tr(tag)}
        </div>
        <h1>
          {tr(title)}
          <br />
          <em>{tr(italic)}</em>
        </h1>
        {index === 1 && !user ? (
          <button
            className="lime"
            onClick={() => open("Create account", { role: "FARMER" })}
          >
            {tr(cta)}
            <ArrowRight />
          </button>
        ) : (
          <Link
            className="lime"
            href={["#produce", "/workspace", "/community"][index]}
          >
            {tr(cta)}
            <ArrowRight />
          </Link>
        )}
      </div>
      <div className="slideButtons">
        {[ChevronLeft, ChevronRight].map((Icon, i) => (
          <button
            aria-label={i ? tr("Next slide") : tr("Previous slide")}
            key={i}
            onClick={() => set((index + (i ? 1 : 2)) % 3)}
          >
            <Icon size={19} />
          </button>
        ))}
      </div>
      <div className="dots">
        {slides.map((s, i) => (
          <button
            key={i}
            className={index === i ? "active" : ""}
            aria-label={tr(s[0])}
            onClick={() => set(i)}
          />
        ))}
      </div>
    </section>
  );
}
function ProductCard({ p }: { p: Product }) {
  const tr = useTranslate();
  const { open, likes, like } = useUI();
  return (
    <article className="product">
      <button
        className="cardMain"
        onClick={() => open("Produce details", { id: p._id })}
      >
        <img src={photo(p)} referrerPolicy="no-referrer" alt="" />
        <span className="meta">
          {tr(label(p.category))} · {p.minimumOrderQuantity} {tr(unit(p))}
          {tr(" minimum")}
        </span>
        <strong>{p.title}</strong>
        <b>
          {money(p.pricePerUnit)} <small>/ {tr(unit(p))}</small>
        </b>
      </button>
      <button
        className="heart"
        aria-label={tr("Save {name}", { name: p.title })}
        aria-pressed={likes.includes(p._id)}
        onClick={() => like(p._id)}
      >
        <Heart fill={likes.includes(p._id) ? "currentColor" : "none"} />
      </button>
      <button
        className="add"
        aria-label={tr("Choose {name}", { name: p.title })}
        onClick={() => open("Produce details", { id: p._id })}
      >
        <Plus />
      </button>
    </article>
  );
}
export function Market({ saved = false }: { saved?: boolean }) {
  const tr = useTranslate();
  const { likes } = useUI();
  const [query, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [category, cat] = useState(""),
    [page, setPage] = useState(1),
    [show, setShow] = useState(false),
    [filters, filter] = useState<Row>({}),
    [sort, setSort] = useState("NEWEST");
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);
  const res = useData<{
    products: Product[];
    pagination: { totalPages: number };
  }>(
    "marketplace/products?" +
      params({
        page,
        limit: saved ? 100 : 12,
        search,
        category,
        sortBy: sort,
        ...filters,
      }),
  );
  const items = res.data?.products.filter(
    (p) => !saved || likes.includes(p._id),
  );
  function clear() {
    cat("");
    setQ("");
    setSearch("");
    filter({});
    setPage(1);
    setSort("NEWEST");
  }
  return (
    <>
      {!saved && <Hero />}
      <section id="produce">
        <div className="bar">
          <h2>{saved ? tr("Saved produce") : tr("Fresh picks")}</h2>
          <div className="tools">
            <label className="search">
              <Search size={18} />
              <input
                aria-label={tr("Search produce")}
                type="search"
                placeholder={tr("Search produce…")}
                value={query}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <button
              className="outline"
              aria-expanded={show}
              onClick={() => setShow(!show)}
            >
              <SlidersHorizontal />
              {tr("Filters")}
              {Object.keys(filters).length > 0 && " •"}
            </button>
          </div>
        </div>
        {show && (
          <div className="filter">
            <Form
              key={JSON.stringify(filters)}
              initial={filters}
              fields={[
                f("district", "District", "text", true),
                f("state", "State", "text", true),
                { ...num("minPrice", "From ₹"), optional: true },
                { ...num("maxPrice", "To ₹"), optional: true },
                {
                  ...choice("grade", ["STANDARD", "PREMIUM", "UNGRADED"]),
                  optional: true,
                },
              ]}
              submit="Apply filters"
              save={async (d) => {
                if (Number(d.minPrice) > Number(d.maxPrice))
                  throw Error(tr("Check the price range"));
                filter(d);
                setPage(1);
                setShow(false);
              }}
            />
            <button className="text" onClick={clear}>
              {tr("Reset all")}
            </button>
          </div>
        )}
        <div className="bar categoryBar">
          <div className="categories px-2">
            {categories.map(([v, t, Icon]) => (
              <button
                key={t}
                aria-pressed={category === v}
                onClick={() => {
                  cat(v);
                  setPage(1);
                }}
              >
                <Icon />
                {tr(t)}
              </button>
            ))}
            <select
              aria-label={tr("More categories")}
              value={moreCategories.includes(category) ? category : ""}
              onChange={(e) => {
                cat(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{tr("More")}</option>
              {moreCategories.map((c) => (
                <option key={c} value={c}>
                  {tr(label(c))}
                </option>
              ))}
            </select>
          </div>
          <select
            aria-label={tr("Sort")}
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="NEWEST">{tr("Newest first")}</option>
            <option value="PRICE_LOW_TO_HIGH">{tr("Price ↑")}</option>
            <option value="PRICE_HIGH_TO_LOW">{tr("Price ↓")}</option>
            <option value="OLDEST">{tr("Oldest first")}</option>
          </select>
        </div>
        <State query={res} />
        <div className="products">
          {items?.map((p) => (
            <ProductCard p={p} key={p._id} />
          ))}
        </div>
        {items?.length === 0 && (
          <div className="empty">
            <Leaf />
            {saved
              ? tr("Save produce using the heart on each item.")
              : tr("No produce matches this selection.")}
            <button className="text" onClick={clear}>
              {tr("Clear filters")}
            </button>
          </div>
        )}
        {(res.data?.pagination.totalPages || 0) > 1 && (
          <div className="links">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>
              {tr("Previous")}
            </button>
            {page}
            <button
              disabled={page === res.data?.pagination.totalPages}
              onClick={() => setPage(page + 1)}
            >
              {tr("Next")}
            </button>
          </div>
        )}
      </section>
    </>
  );
}
export function Details() {
  const tr = useTranslate();
  const { panel, open, line, basket, user } = useUI();
  const res = useData<{
    product: Product;
    farm: { farmName: string; address: { district: string; state: string } };
    farmer: { displayName: string };
  }>("marketplace/products/" + panel!.data!.id);
  const [amount, set] = useState(""),
    [offer, bid] = useState("");
  if (!res.data) return <State query={res} />;
  const { product: p, farm, farmer } = res.data;
  const qty = amount === "" ? p.minimumOrderQuantity : Number(amount);
  const item = { product: p, qty, offer: offer ? Number(offer) : undefined };
  const eligible =
    !user ||
    (["CUSTOMER", "FACTORY"].includes(user.role) &&
      ["BOTH", user.role].includes(p.buyerType));
  return (
    <div className="stack">
      <img
        className="detailImg"
        src={photo(p)}
        alt={p.title}
        referrerPolicy="no-referrer"
      />
      <h2>{p.title}</h2>
      <span>
        <MapPin />
        {farm.farmName} · {farm.address.district}, {farm.address.state}
      </span>
      <p>
        {tr("Grown by ")}
        {farmer.displayName} · {tr(label(p.grade))}
        {tr(" grade")}
      </p>
      {p.description && <p>{p.description}</p>}
      <strong>
        {money(p.pricePerUnit)} / {tr(unit(p))} · {p.availableQuantity}{" "}
        {tr(unit(p))} {tr("available")}
      </strong>
      {p.bulkPricing.map((t) => (
        <p key={t.minimumQuantity}>
          {tr("From ")}
          {t.minimumQuantity} {tr(unit(p))} · {money(t.pricePerUnit)}
          {tr(" each")}
        </p>
      ))}
      {eligible ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            line(item);
            open("Basket");
          }}
        >
          <label>
            {tr("Quantity")} ({tr(unit(p))})
            <input
              required
              type="number"
              min={p.minimumOrderQuantity}
              max={p.availableQuantity}
              step="any"
              defaultValue={qty}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {p.pricingType === "NEGOTIABLE" && (
            <label>
              {tr("Your offer per ")}
              {tr(unit(p))} (₹)
              <input
                required
                type="number"
                step=".01"
                min=".01"
                onChange={(e) => bid(e.target.value)}
              />
            </label>
          )}
          <button className="primary">
            <ShoppingBasket />
            {basket.some((l) => l.product._id === p._id)
              ? tr("Update basket")
              : tr("Add to basket")}{" "}
            · {money(price(item) * qty)}
          </button>
        </form>
      ) : (
        <p>
          {tr("Ordering is available to")}{" "}
          {p.buyerType === "BOTH"
            ? tr("customers and factories")
            : tr(label(p.buyerType)) + " " + tr("accounts")}
          .
        </p>
      )}
    </div>
  );
}
export function Basket() {
  const tr = useTranslate();
  const { basket, line, open, user, panel } = useUI();
  const client = useQueryClient();
  if (!basket.length)
    return (
      <div className="empty">
        <ShoppingBasket />
        {tr("Your basket is empty.")}
        <button className="text" onClick={() => open()}>
          {tr("Continue browsing")}
        </button>
      </div>
    );
  const l = panel?.data?.item as Line | undefined;
  if (l)
    return (
      <>
        <p>
          {l.qty} {tr(unit(l.product))}
          {tr(" of ")}
          {l.product.title} · {money(price(l) * l.qty)}
        </p>
        <p>
          {tr(
            "Request confirmation from the farmer. No payment is taken here.",
          )}
        </p>
        <Form
          submit={l.offer ? "Submit offer" : "Place order"}
          fields={[
            f("recipientName"),
            f("phone", "Phone", "tel"),
            f("addressLine1", "Street address"),
            f("city"),
            f("district"),
            f("state"),
            f("postalCode"),
            { key: "country", value: "India" },
          ]}
          save={async (deliveryAddress) => {
            await call("me/orders", "POST", {
              productListingId: l.product._id,
              quantity: l.qty,
              offerPricePerUnit: l.offer,
              deliveryAddress,
            });
            line({ ...l, qty: 0 });
            client.invalidateQueries();
            open("Order sent");
            toast.success(tr("Sent to farmer"));
          }}
        />
      </>
    );
  return (
    <div className="stack">
      {basket.map((item) => {
        const { product: p, qty } = item;
        return (
          <div key={p._id} className="cartline">
            <img src={photo(p)} alt="" />
            <div>
              <b>{p.title}</b>
              <p>
                {qty} {tr(unit(p))} · {money(price(item) * qty)}
              </p>
              <div className="links">
                <button onClick={() => open("Produce details", { id: p._id })}>
                  {tr("Edit")}
                </button>
                <button
                  aria-label={tr("Remove item")}
                  onClick={() => line({ ...item, qty: 0 })}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            <button
              className="outline"
              onClick={() =>
                !user
                  ? open("Sign in", { next: "Basket" })
                  : !["CUSTOMER", "FACTORY"].includes(user.role)
                    ? toast.error(tr("Use a buyer account"))
                    : open("Delivery address", { item })
              }
            >
              {tr("Checkout")}
            </button>
          </div>
        );
      })}
      <p>
        {tr(
          "Each listing is ordered separately so farmers can confirm independently.",
        )}
      </p>
    </div>
  );
}
