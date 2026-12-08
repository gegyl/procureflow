import {
  FileText,
  Clock3,
  Package,
  CheckCheck,
  ArrowUpRight,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import type { ListDTO, Status } from "../../../shared/contracts";
import { RequestsTable } from "../components/RequestsTable";
export function Overview({
  counts,
  list,
  filter,
  open,
  onGuide,
}: {
  counts: Record<Status, number>;
  list: ListDTO | null;
  filter: (s: string) => void;
  open: (id: string) => void;
  onGuide: () => void;
}) {
  return (
    <>
      <div className="stat-grid">
        {(
          [
            {
              status: "DRAFT",
              label: "In draft",
              hint: "Ideas taking shape",
              icon: FileText,
            },
            {
              status: "SUBMITTED",
              label: "Awaiting approval",
              hint: "Ready for a decision",
              icon: Clock3,
            },
            {
              status: "APPROVED",
              label: "Ready to receive",
              hint: "Approved and on the way",
              icon: Package,
            },
            {
              status: "RECEIVED",
              label: "Completed",
              hint: "Received and recorded",
              icon: CheckCheck,
            },
          ] as const
        ).map((card) => (
          <button
            className={`stat-card stat-${card.status.toLowerCase()}`}
            key={card.status}
            onClick={() => filter(card.status)}
          >
            <div>
              <span>{card.label}</span>
              <card.icon size={18} />
            </div>
            <strong>{counts[card.status]}</strong>
            <small>
              {card.hint}
              <ArrowUpRight size={14} />
            </small>
          </button>
        ))}
      </div>
      <div className="flow-banner">
        <div className="flow-icon">
          <Sparkles size={22} />
        </div>
        <div>
          <strong>A clear path from request to receipt.</strong>
          <p>
            Try a purchase as Alice, approve it as Bob, then come back to
            confirm delivery.
          </p>
        </div>
        <button className="text-button" onClick={() => onGuide()}>
          See how it works
          <ArrowRight size={16} />
        </button>
      </div>
      <section className="panel requests-panel">
        <div className="panel-heading">
          <div>
            <h2>
              Recent requests
              <span className="count-badge">{list?.total ?? 0}</span>
            </h2>
            <p>The latest activity across your visible requests.</p>
          </div>
          <button className="text-button" onClick={() => filter("")}>
            View all
            <ArrowRight size={16} />
          </button>
        </div>
        <RequestsTable
          requests={list?.requests.slice(0, 5) ?? []}
          open={open}
        />
      </section>
      <div className="overview-footer">
        <span>
          <ShieldCheck size={15} />
          Every change is recorded in the activity history.
        </span>
        <span>Fictional company · USD</span>
      </div>
    </>
  );
}
