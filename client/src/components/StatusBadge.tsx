import type { Status } from "../../../shared/contracts";
import { labels } from "../format";
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`status ${status.toLowerCase()}`}>
      <i />
      {labels[status]}
    </span>
  );
}
