import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowRight,
  Package,
  ShieldCheck,
  Check,
  FileText,
  X,
  Plus,
  LockKeyhole,
} from "lucide-react";
import type { RequestDTO, Role } from "../../../shared/contracts";
import { money, date, number } from "../format";
import { StatusBadge } from "../components/StatusBadge";
export function RequestDetail({
  detail,
  role,
  busy,
  nav,
  open,
  setModal,
  action,
}: {
  detail: RequestDTO;
  role: Role;
  busy: boolean;
  nav: (path: string) => void;
  open: (id: string) => void;
  setModal: (m: "submit" | "receive" | "reject") => void;
  action: (
    a: "submit" | "approve" | "reject" | "receive" | "copy",
  ) => Promise<void>;
}) {
  return (
    <>
      <button className="back-link" onClick={() => nav("/requests")}>
        <ArrowLeft size={15} />
        Back to requests
      </button>
      <div className="detail-layout">
        <div className="detail-main">
          <section className="panel detail-card">
            <div className="detail-meta">
              <span className="request-number">{number(detail.number)}</span>
              <StatusBadge status={detail.status} />
              <span className="version-label">VERSION {detail.version}</span>
            </div>
            <h2 className="detail-title">{detail.title}</h2>
            <p className="detail-purpose">
              {detail.purpose || "No purpose added yet."}
            </p>
            <div className="detail-facts">
              <div>
                <span>Requested by</span>
                <strong>{detail.requester.name}</strong>
              </div>
              <div>
                <span>Supplier</span>
                <strong>{detail.supplier || "Not specified"}</strong>
              </div>
              <div>
                <span>Created</span>
                <strong>{date(detail.createdAt)}</strong>
              </div>
            </div>
            {detail.copiedFromId && (
              <p className="copied-note">
                <ArrowDownLeft size={14} />
                Copied from a previous request
                <button
                  className="text-button"
                  onClick={() => open(detail.copiedFromId!)}
                >
                  View original
                </button>
              </p>
            )}
            <div className="detail-items">
              <h3>Line items</h3>
              {detail.items.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Qty</th>
                      <th>Unit price</th>
                      <th className="amount-column">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.items.map((i, index) => (
                      <tr key={index}>
                        <td>{i.name}</td>
                        <td>{i.quantity}</td>
                        <td>{money(i.unitPriceCents)}</td>
                        <td className="amount-column numeric">
                          {money(i.quantity * i.unitPriceCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted">No items added yet.</p>
              )}
            </div>
            <div className="detail-total">
              <span>
                Total amount <small>USD</small>
              </span>
              <strong>{money(detail.totalCents)}</strong>
            </div>
          </section>
          <section className="panel activity-card">
            <h2>Activity</h2>
            <p className="muted">
              A record of every change. Times in{" "}
              {Intl.DateTimeFormat().resolvedOptions().timeZone}.
            </p>
            <ol className="activity-list">
              {detail.events.map((e) => (
                <li key={e.id}>
                  <span
                    className={`activity-icon ${e.action === "rejected" ? "negative" : ""}`}
                  >
                    {e.action === "rejected" ? (
                      <X size={14} />
                    ) : e.action === "approved" || e.action === "received" ? (
                      <Check size={14} />
                    ) : (
                      <FileText size={13} />
                    )}
                  </span>
                  <div>
                    <strong>Request {e.action}</strong>
                    <small>
                      {e.actor.name} ·{" "}
                      {new Date(e.createdAt).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </small>
                    {e.note && <blockquote>{e.note}</blockquote>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside className="panel action-panel">
          <span className="eyebrow">NEXT STEP</span>
          <div className="action-icon">
            <Package size={25} />
          </div>
          <h2>
            {detail.status === "DRAFT"
              ? "Make it ready."
              : detail.status === "SUBMITTED"
                ? "A decision is next."
                : detail.status === "APPROVED"
                  ? "On its way."
                  : detail.status === "RECEIVED"
                    ? "All accounted for."
                    : "A chance to rethink."}
          </h2>
          <p>
            {detail.status === "DRAFT"
              ? "Check your details, then send this request for approval."
              : detail.status === "SUBMITTED"
                ? "An approver can review the details and make a decision."
                : detail.status === "APPROVED"
                  ? "Confirm receipt once every item in this request has arrived."
                  : detail.status === "RECEIVED"
                    ? "This purchase is complete. The full history stays here."
                    : "Read the feedback below, then create a new draft to try again."}
          </p>
          <div className="action-buttons">
            {role === "REQUESTER" && detail.status === "DRAFT" && (
              <>
                <button
                  className="button primary full"
                  disabled={busy}
                  onClick={() => setModal("submit")}
                >
                  Submit for approval
                  <ArrowRight size={16} />
                </button>
                <button
                  className="button secondary full"
                  disabled={busy}
                  onClick={() => nav(`/requests/${detail.id}/edit`)}
                >
                  Edit draft
                </button>
              </>
            )}
            {role === "APPROVER" && detail.status === "SUBMITTED" && (
              <>
                <button
                  className="button primary full"
                  disabled={busy}
                  onClick={() => void action("approve")}
                >
                  <Check size={17} />
                  Approve request
                </button>
                <button
                  className="button danger-outline full"
                  disabled={busy}
                  onClick={() => setModal("reject")}
                >
                  <X size={16} />
                  Reject request
                </button>
              </>
            )}
            {role === "REQUESTER" && detail.status === "APPROVED" && (
              <button
                className="button primary full"
                disabled={busy}
                onClick={() => setModal("receive")}
              >
                <Package size={17} />
                Confirm receipt
              </button>
            )}
            {role === "REQUESTER" &&
              ["RECEIVED", "REJECTED"].includes(detail.status) && (
                <button
                  className="button secondary full"
                  disabled={busy}
                  onClick={() => void action("copy")}
                >
                  <Plus size={16} />
                  Copy to new draft
                </button>
              )}
            {role === "VIEWER" && (
              <span className="read-only">
                <LockKeyhole size={15} />
                Read-only access
              </span>
            )}
          </div>
          <div className="action-footnote">
            <ShieldCheck size={14} />
            Changes are saved and recorded.
          </div>
        </aside>
      </div>
    </>
  );
}
