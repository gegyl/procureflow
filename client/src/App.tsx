import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { api, ApiError, setCsrf } from "./api";
import {
  type DraftInput,
  type ListDTO,
  type RequestDTO,
  type Role,
  type SessionDTO,
} from "../../shared/contracts";
import "./styles.css";
import { labels, roleNames, money } from "./format";
import { Modal } from "./components/Modal";
import { RequestsTable } from "./components/RequestsTable";
import { RequestForm } from "./pages/RequestForm";
import { Landing } from "./pages/Landing";
import { Overview } from "./pages/Overview";
import { RequestDetail } from "./pages/RequestDetail";
export default function App() {
  const [session, setSession] = useState<SessionDTO | null>(null),
    [initializing, setInitializing] = useState(true),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false);
  const [route, setRoute] = useState(location.hash.slice(1) || "/"),
    [list, setList] = useState<ListDTO | null>(null),
    [detail, setDetail] = useState<RequestDTO | null>(null);
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const [modal, setModal] = useState<
      "guide" | "reset" | "submit" | "receive" | "reject" | null
    >(null),
    [reason, setReason] = useState("");
  const viewEpoch = useRef(0);
  const sessionEpoch = useRef(0);
  const loadEpoch = useRef(0);
  const routeRef = useRef(route);
  const viewIdentity = `${route}|${session?.workspaceId}|${session?.actor.id}|${session?.generation}|${search}|${status}|${page}`;
  const identityRef = useRef(viewIdentity);
  if (identityRef.current !== viewIdentity) {
    identityRef.current = viewIdentity;
    viewEpoch.current++;
    loadEpoch.current++;
  }
  const nav = useCallback((path: string) => {
    if (routeRef.current !== path) {
      viewEpoch.current++;
      loadEpoch.current++;
      routeRef.current = path;
      setDetail(null);
      setModal(null);
      setError("");
      location.hash = path;
      setRoute(path);
    }
  }, []);
  const acceptSession = (s: SessionDTO) => {
    sessionEpoch.current++;
    viewEpoch.current++;
    loadEpoch.current++;
    setCsrf(s.csrfToken, s.generation);
    setDetail(null);
    setList(null);
    setSession(s);
  };
  const report = useCallback((e: unknown) => {
    setError(
      e instanceof Error
        ? e.message
        : "Something went wrong. Please try again.",
    );
    if (e instanceof ApiError && e.status === 401) {
      sessionEpoch.current++;
      viewEpoch.current++;
      loadEpoch.current++;
      setSession(null);
      setDetail(null);
      setList(null);
      setCsrf("");
    }
  }, []);
  useEffect(() => {
    const update = () => nav(location.hash.slice(1) || "/");
    window.addEventListener("hashchange", update);
    api<SessionDTO>("/session")
      .then(acceptSession)
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 401)) report(e);
      })
      .finally(() => setInitializing(false));
    return () => window.removeEventListener("hashchange", update);
  }, [report, nav]);
  const isDetail = route.startsWith("/requests/") && route !== "/requests/new";
  const editing = isDetail && route.endsWith("/edit");
  const id = isDetail ? route.split("/")[2] : null;
  const refresh = useCallback(async () => {
    if (!session) return;
    const epoch = ++loadEpoch.current,
      scope = viewEpoch.current;
    const current = () =>
      loadEpoch.current === epoch && viewEpoch.current === scope;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q: route === "/requests" ? search : "",
        page: String(route === "/requests" ? page : 1),
      });
      if (route === "/requests" && status) params.set("status", status);
      const result = await api<ListDTO>(`/requests?${params}`);
      if (!current()) return;
      setList(result);
      if (id) {
        try {
          const request = await api<RequestDTO>(`/requests/${id}`);
          if (current()) setDetail(request);
        } catch (e) {
          if (!current()) return;
          if (e instanceof ApiError && e.status === 404) {
            setDetail(null);
            nav("/");
            setNotice("This request is not visible to your current role.");
          } else throw e;
        }
      }
    } catch (e) {
      if (current()) report(e);
    } finally {
      if (current()) setLoading(false);
    }
  }, [session, route, search, page, status, id, nav, report]);
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), search ? 200 : 0);
    return () => {
      clearTimeout(timer);
      loadEpoch.current++;
    };
  }, [refresh, search]);
  async function run(
    task: (current: () => boolean) => Promise<void>,
    lifetime: "view" | "session" = "view",
  ) {
    // Role switches and resets affect the whole session and must survive a
    // route change. Request mutations remain scoped to their originating view.
    const epoch = lifetime === "session" ? sessionEpoch : viewEpoch;
    const scope = epoch.current;
    const current = () => epoch.current === scope;
    setBusy(true);
    setError("");
    try {
      await task(current);
    } catch (e) {
      if (current()) report(e);
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    await run(async (current) => {
      const started = await api<SessionDTO>("/demo/start", {});
      if (!current()) return;
      acceptSession(started);
      nav("/");
    }, "session");
  }
  async function switchRole(role: Role) {
    await run(async (current) => {
      const changed = await api<SessionDTO>("/demo/actor", { role });
      if (!current()) return;
      acceptSession(changed);
      setNotice(`Now viewing as ${roleNames[role]}.`);
    }, "session");
  }
  async function save(data: DraftInput) {
    await run(async (current) => {
      const r = await api<RequestDTO>(
        editing && detail ? `/requests/${detail.id}` : "/requests",
        editing && detail ? { ...data, expectedVersion: detail.version } : data,
        editing ? "PATCH" : "POST",
      );
      if (!current()) return;
      setDetail(r);
      nav(`/requests/${r.id}`);
      setNotice(
        editing
          ? "Draft updated."
          : "Draft saved. Review it before submitting.",
      );
    });
  }
  async function action(
    action: "submit" | "approve" | "reject" | "receive" | "copy",
  ) {
    if (!detail) return;
    await run(async (current) => {
      const r = await api<RequestDTO>(
        `/requests/${detail.id}/${action}`,
        action === "copy"
          ? {}
          : {
              expectedVersion: detail.version,
              ...(action === "reject" ? { reason } : {}),
            },
      );
      if (!current()) return;
      setDetail(r);
      setModal(null);
      setReason("");
      if (action === "copy") nav(`/requests/${r.id}`);
      setNotice(
        {
          submit: "Request submitted for approval.",
          approve: "Request approved.",
          reject: "Request rejected.",
          receive: "Receipt confirmed.",
          copy: "Draft copied from previous request.",
        }[action],
      );
      if (action !== "copy") await refresh();
    });
  }
  if (initializing)
    return (
      <div className="boot">
        <LoaderCircle className="spin" />
        Loading your workspace…
      </div>
    );
  if (!session) return <Landing busy={busy} error={error} start={start} />;
  const role = session.actor.role;
  const counts = list?.counts ?? {
    DRAFT: 0,
    SUBMITTED: 0,
    APPROVED: 0,
    REJECTED: 0,
    RECEIVED: 0,
  };
  const newPage = route === "/requests/new";
  const listPage = route === "/requests";
  const open = (requestId: string) => {
    setDetail(null);
    nav(`/requests/${requestId}`);
  };
  const filter = (s: string) => {
    setStatus(s);
    setPage(1);
    setSearch("");
    nav("/requests");
  };
  const title = newPage
    ? "New request"
    : isDetail
      ? "Request details"
      : listPage
        ? "All requests"
        : "Overview";
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#/" onClick={() => nav("/")}>
          <span className="brand-mark">
            <Package size={21} />
          </span>
          Procure<span>Flow</span>
        </a>
        <div className="workspace-switch">
          <span className="workspace-avatar">N</span>
          <div>
            <strong>Northstar Studio</strong>
            <small>Demo workspace</small>
          </div>
          <LockKeyhole size={13} />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav aria-label="Main navigation">
          <button
            className={route === "/" ? "active" : ""}
            onClick={() => nav("/")}
          >
            <LayoutDashboard size={18} />
            Overview
          </button>
          <button
            aria-label="All requests"
            className={route.startsWith("/requests") ? "active" : ""}
            onClick={() => {
              setSearch("");
              setStatus("");
              setPage(1);
              nav("/requests");
            }}
          >
            <ClipboardList size={18} />
            All requests
            <span className="nav-count">
              {Object.values(counts).reduce((a, b) => a + b, 0)}
            </span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sandbox-note">
            <ShieldCheck size={20} />
            <strong>A space to explore</strong>
            <p>
              Switch roles and try the full workflow. Your changes stay in your
              sandbox.
            </p>
            <button onClick={() => setModal("guide")}>
              Take a quick tour
              <ArrowUpRight size={14} />
            </button>
          </div>
          <button className="help-button" onClick={() => setModal("guide")}>
            <CircleHelp size={17} />
            Demo guide
            <ArrowUpRight size={14} />
          </button>
          <div className="sidebar-version">
            PROCUREFLOW <span>v0.1</span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <span className="demo-pill">
              <span className="live-dot" />
              LIVE SANDBOX
            </span>
            <div className="role-control">
              <label htmlFor="role-select">View as</label>
              <select
                id="role-select"
                value={role}
                disabled={busy}
                onChange={(e) => void switchRole(e.target.value as Role)}
              >
                {Object.entries(roleNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <span className="user-avatar">
              {session.actor.name
                ?.split(" ")
                .map((n) => n[0])
                .join("")}
            </span>
          </div>
        </header>
        <main className="content" aria-busy={loading}>
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {isDetail
                  ? "PURCHASE WORKFLOW"
                  : newPage
                    ? "LET’S GET THE DETAILS RIGHT"
                    : "PURCHASING, WITHOUT THE GUESSWORK"}
              </div>
              <h1>{route === "/" ? "Your workspace at a glance" : title}</h1>
              <p>
                {role === "VIEWER"
                  ? "Read-only access · Explore requests and their decision history."
                  : newPage
                    ? "Start with the essentials. You can always finish your draft later."
                    : isDetail
                      ? "One request. Every detail and decision."
                      : "Keep purchases moving, from the first idea to the final delivery."}
              </p>
            </div>
            <div className="heading-actions">
              {role === "REQUESTER" && !newPage && (
                <button
                  className="button primary"
                  onClick={() => {
                    setDetail(null);
                    nav("/requests/new");
                  }}
                >
                  <Plus size={17} />
                  New request
                </button>
              )}
              <button
                className="button secondary reset-button"
                disabled={busy}
                onClick={() => setModal("reset")}
              >
                <RotateCcw size={15} />
                Reset demo
              </button>
            </div>
          </div>
          {error && (
            <div className="notice error" role="alert">
              <span>{error}</span>
              <button className="text-button" onClick={() => void refresh()}>
                Refresh
              </button>
              <button
                className="icon-button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                <X size={17} />
              </button>
            </div>
          )}
          {notice && (
            <div className="notice success" role="status">
              <CheckCheck size={18} />
              <span>{notice}</span>
              <button
                className="icon-button"
                aria-label="Dismiss notification"
                onClick={() => setNotice("")}
              >
                <X size={17} />
              </button>
            </div>
          )}
          {route === "/" && (
            <Overview
              counts={counts}
              list={list}
              filter={filter}
              open={open}
              onGuide={() => setModal("guide")}
            />
          )}
          {listPage && (
            <section className="panel requests-panel">
              <div className="list-toolbar">
                <div className="search-input">
                  <Search size={17} />
                  <label className="sr-only" htmlFor="search">
                    Search requests
                  </label>
                  <input
                    id="search"
                    placeholder="Search requests…"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <label className="filter-control">
                  Status
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All statuses</option>
                    {Object.entries(labels).map(([s, label]) => (
                      <option key={s} value={s}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="list-total">{list?.total ?? 0} requests</span>
              </div>
              <RequestsTable requests={list?.requests ?? []} open={open} />
              <div className="pagination">
                <span>
                  Page {page} of{" "}
                  {Math.max(1, Math.ceil((list?.total ?? 0) / 20))}
                </span>
                <div>
                  <button
                    className="button secondary small"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </button>
                  <button
                    className="button secondary small"
                    disabled={page * 20 >= (list?.total ?? 0) || loading}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </section>
          )}
          {(newPage || (editing && detail)) && (
            <RequestForm
              key={editing ? `${detail?.id}-${detail?.version}` : "new"}
              request={editing ? (detail ?? undefined) : undefined}
              busy={busy}
              onSave={(data) => void save(data)}
            />
          )}
          {isDetail &&
            !editing &&
            (detail ? (
              <RequestDetail
                detail={detail}
                role={role}
                busy={busy}
                nav={nav}
                open={open}
                setModal={setModal}
                action={action}
              />
            ) : (
              <div className="loading-panel">
                <LoaderCircle className="spin" size={22} />
                Loading request…
              </div>
            ))}
        </main>
        <footer className="app-footer">
          <span>
            ProcureFlow <span className="footer-dot">·</span> Thoughtful
            purchasing, end to end.
          </span>
          <button onClick={() => setModal("guide")}>
            About this demo
            <ArrowUpRight size={12} />
          </button>
        </footer>
      </div>
      {modal && (
        <Modal
          title={
            {
              guide: "Your three-minute demo",
              reset: "Start fresh?",
              submit: "Submit for approval?",
              receive: "Everything arrived?",
              reject: "Reject this request",
            }[modal]
          }
          onClose={() => {
            setModal(null);
            setReason("");
          }}
        >
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          {modal === "guide" ? (
            <>
              <div className="guide-steps">
                {[
                  [
                    "01",
                    "Request as Alice",
                    "Create a request, add your items and submit it.",
                  ],
                  [
                    "02",
                    "Approve as Bob",
                    "Use “View as” to switch to Approver and make a decision.",
                  ],
                  [
                    "03",
                    "Receive as Alice",
                    "Switch back to Requester and confirm the delivery.",
                  ],
                ].map(([n, t, d]) => (
                  <div key={n}>
                    <span className="step-number">{n}</span>
                    <section>
                      <strong>{t}</strong>
                      <p>{d}</p>
                    </section>
                  </div>
                ))}
              </div>
              <div className="guide-note">
                <ShieldCheck size={18} />
                <p>
                  This is an isolated portfolio demo with fictional data. Role
                  switching simulates team members; it is not an enterprise
                  sign-in system. Your workspace expires after 24 hours.
                </p>
              </div>
              <div className="modal-actions">
                <button
                  className="button primary"
                  onClick={() => setModal(null)}
                >
                  Got it
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : modal === "reset" ? (
            <>
              <p>
                Remove your changes and restore the sample requests. Other
                visitors’ workspaces will stay untouched.
              </p>
              <div className="modal-actions">
                <button
                  className="button secondary"
                  onClick={() => setModal(null)}
                >
                  Keep exploring
                </button>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async (current) => {
                      const reset = await api<SessionDTO>("/demo/reset", {});
                      if (!current()) return;
                      acceptSession(reset);
                      setModal(null);
                      setDetail(null);
                      setSearch("");
                      setStatus("");
                      setPage(1);
                      nav("/");
                      setNotice("Your workspace has been reset.");
                    }, "session")
                  }
                >
                  Reset workspace
                </button>
              </div>
            </>
          ) : modal === "reject" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void action("reject");
              }}
            >
              <p>Leave clear feedback so the requester knows what to change.</p>
              <label>
                Reason for rejection
                <textarea
                  autoFocus
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={4}
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setModal(null)}
                >
                  Cancel
                </button>
                <button
                  className="button danger"
                  disabled={busy || !reason.trim()}
                  type="submit"
                >
                  Confirm rejection
                </button>
              </div>
            </form>
          ) : (
            <>
              <p>
                {modal === "submit"
                  ? `Send ${detail?.title} (${money(detail?.totalCents ?? 0)}) to an approver? You won’t be able to edit it after submitting.`
                  : "Confirm that all items arrived. This completes the request and adds a receipt event to its history."}
              </p>
              <div className="modal-actions">
                <button
                  className="button secondary"
                  onClick={() => setModal(null)}
                >
                  Cancel
                </button>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() =>
                    void action(modal === "submit" ? "submit" : "receive")
                  }
                >
                  {modal === "submit"
                    ? "Confirm submission"
                    : "All items received"}
                  <Check size={16} />
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
