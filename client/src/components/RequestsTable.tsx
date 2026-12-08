import { Search, ShoppingBag, ChevronRight } from "lucide-react";
import type { RequestDTO } from "../../../shared/contracts";
import { money, date, number } from "../format";
import { StatusBadge } from "./StatusBadge";
export function RequestsTable({
  requests,
  open,
}: {
  requests: RequestDTO[];
  open: (id: string) => void;
}) {
  if (!requests.length)
    return (
      <div className="empty">
        <Search size={28} />
        <h3>No requests found</h3>
        <p>Try a different search or status filter.</p>
      </div>
    );
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Request</th>
            <th className="supplier-column">Supplier</th>
            <th>Status</th>
            <th className="amount-column">Amount</th>
            <th className="date-column">Updated</th>
            <th>
              <span className="sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {requests.map((r) => (
            <tr key={r.id}>
              <td>
                <button className="request-link" onClick={() => open(r.id)}>
                  <span className="request-symbol">
                    <ShoppingBag size={18} />
                  </span>
                  <span>
                    <strong>{r.title}</strong>
                    <small>
                      {number(r.number)}{" "}
                      <span className="request-owner">
                        · {r.requester.name}
                      </span>
                    </small>
                  </span>
                </button>
              </td>
              <td className="supplier-column muted">
                {r.supplier || "Not specified"}
              </td>
              <td>
                <StatusBadge status={r.status} />
              </td>
              <td className="amount-column numeric">{money(r.totalCents)}</td>
              <td className="date-column muted">{date(r.updatedAt)}</td>
              <td className="row-chevron">
                <ChevronRight size={16} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
