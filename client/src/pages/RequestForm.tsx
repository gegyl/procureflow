import { useState } from "react";
import {
  LoaderCircle,
  FileText,
  Trash2,
  Plus,
  LockKeyhole,
} from "lucide-react";
import {
  draftSchema,
  type DraftInput,
  type RequestDTO,
} from "../../../shared/contracts";
import { money } from "../format";
export function RequestForm({
  request,
  onSave,
  busy,
}: {
  request?: RequestDTO;
  onSave: (data: DraftInput) => void;
  busy: boolean;
}) {
  const [title, setTitle] = useState(request?.title ?? "");
  const [purpose, setPurpose] = useState(request?.purpose ?? "");
  const [supplier, setSupplier] = useState(request?.supplier ?? "");
  const [items, setItems] = useState(
    (request?.items.length
      ? request.items.map((i) => ({
          name: i.name,
          quantity: String(i.quantity),
          unitPrice: (i.unitPriceCents / 100).toFixed(2),
        }))
      : [{ name: "", quantity: "1", unitPrice: "" }]
    ).map((i) => ({ ...i, key: crypto.randomUUID() })),
  );
  const [error, setError] = useState("");
  function change(key: string, field: string, value: string) {
    setItems((previous) =>
      previous.map((i) => (i.key === key ? { ...i, [field]: value } : i)),
    );
  }
  const total = items.reduce(
    (s, i) => s + Math.round(Number(i.unitPrice) * 100) * Number(i.quantity),
    0,
  );
  function save(e: React.FormEvent) {
    e.preventDefault();
    const data = {
      title,
      purpose,
      supplier,
      items: items
        .filter((i) => i.name || i.unitPrice)
        .map(({ name, quantity, unitPrice }) => ({
          name,
          quantity: Number(quantity),
          unitPrice,
        })),
    };
    const result = draftSchema.safeParse(data);
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    if (total > 99999999) {
      setError("The total must not exceed $999,999.99.");
      return;
    }
    setError("");
    onSave(data);
  }
  return (
    <form onSubmit={save} className="form-layout">
      <div className="form-main">
        <section className="panel form-panel">
          <div className="section-heading">
            <div className="step-number">01</div>
            <div>
              <h2>Request details</h2>
              <p>Give your approver the context they need.</p>
            </div>
          </div>
          <label>
            Request title
            <input
              autoFocus
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Monitors for the product team"
            />
          </label>
          <label>
            Business purpose
            <textarea
              maxLength={1000}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="What do you need, and why?"
              rows={3}
            />
          </label>
          <label>
            Supplier
            <input
              maxLength={120}
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="Supplier or vendor name"
            />
          </label>
        </section>
        <section className="panel form-panel">
          <div className="section-heading">
            <div className="step-number">02</div>
            <div>
              <h2>Line items</h2>
              <p>Prices in USD. No taxes or shipping included.</p>
            </div>
          </div>
          {items.map((item, index) => (
            <div className="item-form-row" key={item.key}>
              <label className="item-name">
                Item name
                <input
                  value={item.name}
                  maxLength={120}
                  placeholder="What are you purchasing?"
                  onChange={(e) => change(item.key, "name", e.target.value)}
                />
              </label>
              <label>
                Quantity
                <input
                  type="number"
                  min="1"
                  max="999"
                  step="1"
                  value={item.quantity}
                  onChange={(e) => change(item.key, "quantity", e.target.value)}
                />
              </label>
              <label>
                Unit price (USD)
                <input
                  inputMode="decimal"
                  value={item.unitPrice}
                  placeholder="0.00"
                  onChange={(e) =>
                    change(item.key, "unitPrice", e.target.value)
                  }
                />
              </label>
              <button
                type="button"
                className="icon-button remove-item"
                aria-label={`Remove item ${index + 1}`}
                onClick={() =>
                  setItems(items.filter((i) => i.key !== item.key))
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="button secondary small"
            disabled={items.length >= 20}
            onClick={() =>
              setItems([
                ...items,
                {
                  key: crypto.randomUUID(),
                  name: "",
                  quantity: "1",
                  unitPrice: "",
                },
              ])
            }
          >
            <Plus size={16} />
            Add line item
          </button>
        </section>
      </div>
      <aside className="panel summary-panel">
        <span className="eyebrow">REQUEST SUMMARY</span>
        <h2>Ready when you are.</h2>
        <p>
          Save a draft now. Review and submit it when the details are complete.
        </p>
        <div className="summary-total">
          <span>Estimated total</span>
          <strong>{money(Number.isFinite(total) ? total : 0)}</strong>
          <small>USD · {items.filter((i) => i.name).length} line items</small>
        </div>
        {error && (
          <p role="alert" className="inline-error">
            {error}
          </p>
        )}
        <button className="button primary full" type="submit" disabled={busy}>
          {busy ? (
            <LoaderCircle className="spin" size={17} />
          ) : (
            <FileText size={17} />
          )}
          Save draft
        </button>
        <p className="micro">
          <LockKeyhole size={13} />
          Only you can see a draft.
        </p>
      </aside>
    </form>
  );
}
