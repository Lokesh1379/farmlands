"use client";
import { useEffect, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { Dialog } from "radix-ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShoppingBasket,
  Heart,
  Menu,
  X,
  ArrowUpRight,
  LogOut,
  CheckCircle2,
  UserRound,
  Store as Shop,
  ChevronDown,
  Leaf,
} from "lucide-react";
import { useUI } from "@/lib/ui";
import { LocaleProvider } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LocalizedSite } from "@/components/localized-site";
import "@/components/language-switcher.css";
import { call, ApiError, useData, type User } from "@/lib/api";
import { Auth, isAuth } from "./auth";
import { Market, Details, Basket } from "./market";
import { Workspace, Editor, RecordPanel } from "./workspace";
import { Community } from "./community";
function Logo() {
  return (
    <Link className="logo" href="/" aria-label="FarmLand home">
      <svg
        width="42"
        height="42"
        viewBox="0 0 46 46"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="23" cy="23" r="22" fill="#145936" />
        <path
          d="M6 23Q24 22 35 36M9 29Q19 29 28 39M14 35L20 38M23 25Q31 20 40 21M30 29Q35 26 40 27"
          stroke="#ddf1ab"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <path
          d="M22 21Q11 21 11 11Q23 11 22 21M23 20Q22 7 35 7Q34 19 23 20"
          fill="#e3f7aa"
        />
      </svg>
      FarmLand
    </Link>
  );
}
function Shell() {
  const path = usePathname(),
    router = useRouter(),
    client = useQueryClient(),
    { open, panel, basket, likes } = useUI();
  const [menu, toggle] = useState(false);
  const health = useData<{ mode?: string; services: { database: string } }>(
    "health",
  );
  const session = useData<{ user: User }>("auth/me"),
    user = session.data?.user;
  const name = panel?.name || "",
    data = panel?.data;
  useEffect(() => {
    useUI.setState({ user });
  }, [user]);
  useEffect(() => {
    toggle(false);
    const action = (
      {
        "/verify-email": "Verify email",
        "/reset-password": "Reset password",
        "/admin/invitations/accept": "Accept invitation",
        "/login": "Sign in",
        "/register": "Create account",
      } as Record<string, string>
    )[path];
    open(action, {
      token: new URLSearchParams(location.search).get("token") || undefined,
    });
  }, [path, open]);
  useEffect(() => {
    const saved = sessionStorage.getItem("market");
    if (saved)
      try {
        const { basket, likes } = JSON.parse(saved);
        if (Array.isArray(basket) && Array.isArray(likes))
          useUI.setState({ basket, likes });
      } catch {}
    return useUI.subscribe((s) =>
      sessionStorage.setItem(
        "market",
        JSON.stringify({ basket: s.basket, likes: s.likes }),
      ),
    );
  }, []);
  async function logout(all = false) {
    try {
      await call(all ? "auth/logout-all" : "auth/logout", "POST");
      client.clear();
      useUI.setState({ user: undefined, basket: [], likes: [] });
      open();
      router.push("/");
      location.assign("/");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const workspace = path.startsWith("/workspace"),
    community = path === "/community",
    saved = path === "/saved";
  const group = decodeURIComponent(path.split("/")[2] || "");
  const nav = [
    ["Marketplace", "/"],
    ["Community", "/community"],
    [user ? "Workspace" : "Sell on FarmLand", "/workspace"],
  ];
  return (
    <>
      <header>
        <div className="wrap head">
          <Logo />
          <nav className={menu ? "shown" : ""}>
            {nav.map(([t, h]) => (
              <Link
                key={h}
                onClick={() => toggle(false)}
                className={
                  (h === "/workspace" ? workspace : path === h) ? "active" : ""
                }
                href={h}
              >
                {t}
              </Link>
            ))}
          </nav>
          <div className="icons">
            <Link className="icon" href="/saved" aria-label="Saved produce">
              <Heart />
              {likes.length > 0 && <sup>{likes.length}</sup>}
            </Link>
            <button
              className="icon"
              aria-label="Open basket"
              onClick={() => open("Basket")}
            >
              <ShoppingBasket />
              {basket.length > 0 && <sup>{basket.length}</sup>}
            </button>
            <LanguageSwitcher />
            <i />
            {user ? (
              <button className="account" onClick={() => open("My account")}>
                <UserRound />
                <span className="accountName">{user.firstName}</span>
                <ChevronDown />
              </button>
            ) : (
              <button
                className="primary signin"
                onClick={() => open("Sign in")}
              >
                <span>Sign in</span>
                <ArrowUpRight />
              </button>
            )}
            <button
              className="mobile"
              aria-label="Menu"
              aria-expanded={menu}
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {health.error ? (
          <p role="alert" className="paper">
            Fastify or its database is unavailable. Check the API terminal.{" "}
            <button className="text" onClick={() => client.invalidateQueries()}>
              Retry
            </button>
          </p>
        ) : null}
        {health.data?.mode === "demo" && (
          <p className="paper">
            Demo database · Changes are temporary. Use npm run dev from the
            project root to connect to your configured database.
          </p>
        )}
        {workspace || community ? (
          session.isPending ? (
            <div className="skeleton">Checking account…</div>
          ) : user ? (
            community ? (
              <Community user={user} />
            ) : (
              <Workspace key={group} user={user} group={group} />
            )
          ) : (
            <div className="welcome">
              <div className="eyebrow">
                <Leaf />
                FarmLand
              </div>
              <h1>
                {workspace
                  ? "Grow your business"
                  : "Connect with the community"}
              </h1>
              <p>
                {workspace
                  ? "Register as a farmer to manage land, track crops and list your harvest. Already have an account? Sign in to open your workspace."
                  : "Sign in to explore procurement, donations, farm visits and consultations."}
              </p>
              <div className="tools">
                <button className="primary" onClick={() => open("Sign in")}>
                  Sign in
                </button>
                <button
                  className="outline"
                  onClick={() =>
                    open("Create account", {
                      role: workspace ? "FARMER" : "CUSTOMER",
                    })
                  }
                >
                  Create account
                </button>
              </div>
            </div>
          )
        ) : (
          <Market key={path} saved={saved} />
        )}
      </main>
      <footer className="wrap">
        <Logo />
        <p role="status">
          {health.isPending
            ? "Checking API…"
            : health.error
              ? "API unavailable"
              : health.data?.mode === "demo"
                ? "Demo database"
                : health.data?.services?.database === "connected"
                  ? "Fastify · Database connected"
                  : "Check API configuration"}
        </p>
        <Link href="/community">Community</Link>
        <Link href="/workspace">Workspace</Link>
      </footer>
      <Dialog.Root
        open={!!panel}
        onOpenChange={(v) => {
          if (!v) open();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="dialog" aria-describedby={undefined}>
            <div className="bar">
              <Dialog.Title>{name}</Dialog.Title>
              <Dialog.Close aria-label="Close">
                <X />
              </Dialog.Close>
            </div>
            <div key={name}>
              {data?.editor ? (
                <Editor />
              ) : data?.logout ? (
                <button className="primary" onClick={() => logout(true)}>
                  End all sessions
                </button>
              ) : isAuth(name) ? (
                <Auth />
              ) : name === "Produce details" ? (
                <Details />
              ) : ["Basket", "Delivery address"].includes(name) ? (
                <Basket />
              ) : name === "Order sent" ? (
                <div className="stack">
                  <CheckCircle2 />
                  <p>
                    Your order is with the farmer. Track their response in
                    Orders.
                  </p>
                  <Link
                    className="primary"
                    href="/workspace/Orders"
                    onClick={() => open()}
                  >
                    View orders
                  </Link>
                </div>
              ) : name === "My account" ? (
                <div className="stack">
                  <p>{user?.email}</p>
                  {["Workspace", "Profile", "Sessions"].map((t) => (
                    <Link
                      key={t}
                      className="outline"
                      onClick={() => open()}
                      href={
                        t === "Workspace" ? "/workspace" : "/workspace/" + t
                      }
                    >
                      {t}
                    </Link>
                  ))}
                  <button className="text" onClick={() => logout()}>
                    <LogOut />
                    Sign out
                  </button>
                </div>
              ) : data ? (
                <RecordPanel />
              ) : null}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Toaster richColors position="bottom-center" />
    </>
  );
}
export default function Store() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15000, retry: false },
          mutations: { retry: false },
        },
      }),
  );
  return (
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <LocalizedSite>
          <Shell />
        </LocalizedSite>
      </QueryClientProvider>
    </LocaleProvider>
  );
}
