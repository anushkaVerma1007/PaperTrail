import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, PauseCircle, ArrowRight } from "lucide-react";
import { path, services, stages, type Tracking } from "../src/model.ts";
import { Brand, date, request } from "./shared.tsx";

document.title = "Track your order · PaperTrail";
const messages = {
  RECEIVED: "We have your order. Our team will check your documents next.",
  DOCS_CHECKED:
    "We’ve checked your documents. Next, we’ll send them for processing.",
  SUBMITTED:
    "Your request has been sent for processing. We’re waiting for it to be issued.",
  ISSUED: "Your document is ready. Delivery is the next step.",
  DELIVERED:
    "Your document has been delivered. Thank you for using PaperTrail.",
  ON_HOLD:
    "Your order is paused. Please check your email for any requests from our team. If you need help, contact support with your reference.",
};

function Portal() {
  const [result, setResult] = useState<Tracking>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function lookup(form: HTMLFormElement) {
    setError("");
    setBusy(true);
    try {
      setResult(
        await request<Tracking>(
          "/api/track",
          Object.fromEntries(new FormData(form)),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const position = result
    ? path.findIndex((s) => s === (result.heldFrom ?? result.stage))
    : -1;
  return (
    <>
      <header>
        <nav>
          <Brand />
        </nav>
      </header>
      <main className="portal">
        <section className="panel">
          {!result ? (
            <>
              <h1>Track your order</h1>
              <p>
                Enter the reference from your confirmation and the email you
                used to place the order.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void lookup(e.currentTarget);
                }}
              >
                <label>
                  Order reference
                  <input
                    name="reference"
                    placeholder="PT-1234"
                    required
                    maxLength={80}
                  />
                </label>
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                    maxLength={254}
                  />
                </label>
                {error && <p role="alert">{error}</p>}
                <button className="primary" disabled={busy}>
                  Track order <ArrowRight size={17} />
                </button>
              </form>
            </>
          ) : (
            <>
              <small>
                {result.reference} · {services[result.service]}
              </small>
              <h1>
                {result.stage === "ON_HOLD"
                  ? "Order on hold"
                  : stages[result.stage]}
              </h1>
              <p>{messages[result.stage]}</p>
              <small>Last updated {date(result.stageSince, true)}</small>
              <ol>
                {path.map((stage, i) => (
                  <li
                    key={stage}
                    aria-current={i === position ? "step" : undefined}
                    className={i <= position ? "done" : ""}
                  >
                    <i>
                      {i === position && result.heldFrom ? (
                        <PauseCircle size={20} />
                      ) : i <= position ? (
                        <Check size={16} />
                      ) : (
                        i + 1
                      )}
                    </i>
                    {stages[stage]}
                    {i === position && result.heldFrom && " (paused)"}
                  </li>
                ))}
              </ol>
              <button
                className="secondary"
                onClick={() => setResult(undefined)}
              >
                Track another order
              </button>
            </>
          )}
        </section>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Portal />);
