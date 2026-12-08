import {
  Package,
  ArrowRight,
  LoaderCircle,
  ShieldCheck,
  ShoppingBag,
  Check,
  ChevronRight,
} from "lucide-react";
import { StatusBadge } from "../components/StatusBadge";
export function Landing({
  busy,
  error,
  start,
}: {
  busy: boolean;
  error: string;
  start: () => Promise<void>;
}) {
  return (
    <div className="landing">
      <header>
        <a className="brand landing-brand" href="#/">
          <span className="brand-mark">
            <Package size={22} />
          </span>
          Procure<span>Flow</span>
        </a>
        <span className="version-label">PORTFOLIO DEMO · V0.1</span>
      </header>
      <main className="landing-content">
        <div className="landing-copy">
          <span className="eyebrow">
            <span className="live-dot" /> FROM REQUEST TO RECEIPT
          </span>
          <h1>
            Good purchases.
            <br />
            <span>Clear decisions.</span>
          </h1>
          <p>
            A thoughtful workspace for requesting, approving and tracking team
            purchases. Every decision, in one place.
          </p>
          <button
            className="button primary large"
            disabled={busy}
            onClick={() => void start()}
          >
            {busy ? <LoaderCircle className="spin" size={19} /> : null}Start
            demo
            <ArrowRight size={19} />
          </button>
          <div className="landing-note">
            <ShieldCheck size={16} />
            Your own sandbox. Fictional data. No sign-up.
          </div>
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="landing-preview">
          <div className="preview-top">
            <span className="eyebrow">PURCHASE REQUEST</span>
            <StatusBadge status="APPROVED" />
          </div>
          <div className="preview-icon">
            <ShoppingBag size={30} />
          </div>
          <h2>A better desk setup.</h2>
          <p>Ergonomic chairs for the design team</p>
          <div className="preview-amount">
            $567.00 <small>USD</small>
          </div>
          <div className="preview-timeline">
            {[
              ["Request created", "Alice Morgan"],
              ["Reviewed & approved", "Bob Chen"],
              ["Ready to receive", "Everything is on track"],
            ].map(([a, b], i) => (
              <div key={a}>
                <span className={i < 2 ? "done" : ""}>
                  {i < 2 ? <Check size={15} /> : <Package size={15} />}
                </span>
                <section>
                  <strong>{a}</strong>
                  <small>{b}</small>
                </section>
              </div>
            ))}
          </div>
          <div className="preview-bottom">
            <ShieldCheck size={15} />
            Every step accounted for.
          </div>
        </div>
      </main>
      <footer className="landing-footer">
        <span>Built for teams that value clarity.</span>
        <span>
          Request <ChevronRight size={13} /> Approve <ChevronRight size={13} />{" "}
          Receive
        </span>
      </footer>
    </div>
  );
}
