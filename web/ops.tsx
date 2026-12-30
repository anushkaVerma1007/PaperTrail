import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  ChevronDown,
  Clock3,
  Inbox,
  FileCheck2,
  Send,
  PackageCheck,
  CircleCheck,
  PauseCircle,
  Search,
  Sunrise,
  X,
  AlertCircle,
  TriangleAlert,
  List,
  UserRound,
  History,
  RefreshCw,
  Copy,
  Layers3,
} from "lucide-react";
import { next, services, stages, type Row, type Stage } from "../src/model.ts";
import { Brand, date, request } from "./shared.tsx";

document.title = "Operations · PaperTrail";
type Data = {
  today: string;
  rows: Row[];
  focus: string[];
  trackingUrl: string;
};
const icons = {
  RECEIVED: Inbox,
  DOCS_CHECKED: FileCheck2,
  SUBMITTED: Send,
  ISSUED: PackageCheck,
  DELIVERED: CircleCheck,
  ON_HOLD: PauseCircle,
};
const metrics = [
  { title: "Open orders", icon: Layers3, filter: "Open", color: "blue" },
  { title: "Late", icon: AlertCircle, filter: "Late", color: "red" },
  { title: "At risk", icon: Clock3, filter: "At risk", color: "amber" },
  { title: "On hold", icon: PauseCircle, filter: "ON_HOLD", color: "purple" },
];
function matches(r: Row, f: string) {
  if (f === "Open") return r.stage !== "DELIVERED";
  return !f || f === r.stage || f === r.status;
}
function StageLabel({ stage }: { stage: Stage }) {
  const Icon = icons[stage];
  return (
    <span className={"stage " + stage}>
      <Icon size={16} />
      {stages[stage]}
    </span>
  );
}
function Status({ row }: { row: Row }) {
  return (
    <span className={"pill " + row.status.replace(" ", "")}>{row.status}</span>
  );
}
function actionFor(r: Row) {
  if (r.stage === "ON_HOLD")
    return r.holdReason ? "Follow up on hold" : "Find missing hold reason";
  if (r.duplicate) return "Check possible duplicate";
  return {
    RECEIVED: "Check documents",
    DOCS_CHECKED: "Submit documents",
    SUBMITTED: "Check with issuer",
    ISSUED: "Confirm delivery",
    DELIVERED: "",
  }[r.stage];
}

function Workspace() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [focus, setFocus] = useState(false);
  const [stage, setStage] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [selected, select] = useState("");
  const [actor, setActor] = useState(sessionStorage.getItem("actor") || "");
  async function load() {
    try {
      setData(await request<Data>("/api/orders"));
      setError("");
    } catch {
      setError("Could not load orders. Check the server and refresh.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  function reset() {
    setStage("");
    setStatus("");
    setQ("");
  }
  function switchTab(value: boolean) {
    reset();
    setFocus(value);
  }
  if (!data)
    return (
      <main>
        {error || "Loading orders…"}{" "}
        {error && <button onClick={load}>Retry</button>}
      </main>
    );
  const { rows, today } = data;
  const current = rows.find((r) => r.reference === selected);
  const source = focus
    ? data.focus.map((ref) => rows.find((r) => r.reference === ref)!)
    : rows;
  const shown = source.filter(
    (r) =>
      matches(r, stage) &&
      matches(r, status) &&
      [r.reference, r.customerName, r.email, services[r.service]]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <header>
        <nav>
          <Brand />
          <button
            className={!focus ? "active" : ""}
            onClick={() => switchTab(false)}
          >
            <List size={17} />
            Orders
          </button>
          <button
            className={focus ? "active" : ""}
            onClick={() => switchTab(true)}
          >
            <Sunrise size={18} />
            Morning 10
          </button>
          <a href={data.trackingUrl} target="_blank" rel="noreferrer">
            Customer portal <ArrowUpRight size={15} />
          </a>
        </nav>
      </header>
      <main>
        <div className="heading">
          <h1>{focus ? "Morning 10" : "Orders"}</h1>
          <span>
            <CalendarDays size={16} />
            {new Date(today + "T00:00Z").toLocaleDateString("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </span>
        </div>
        {focus ? (
          <p className="intro">
            Open orders ranked by the earlier of the service due date and the
            customer’s requested date. Longer waits break ties.
          </p>
        ) : (
          <div className="metrics">
            {metrics.map(({ title, icon: Icon, filter, color }) => {
              const active =
                filter === "ON_HOLD" ? stage === filter : status === filter;
              return (
                <button
                  key={title}
                  aria-pressed={active}
                  className={"metric " + color}
                  onClick={() => {
                    reset();
                    if (!active)
                      filter === "ON_HOLD"
                        ? setStage(filter)
                        : setStatus(filter);
                  }}
                >
                  <span>
                    {title}
                    <b>{rows.filter((r) => matches(r, filter)).length}</b>
                  </span>
                  <i>
                    <Icon size={21} />
                  </i>
                </button>
              );
            })}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <section className="panel">
          <div className="tools">
            <label className="search">
              <Search size={17} />
              <input
                type="search"
                value={q}
                placeholder="Search orders…"
                aria-label="Search orders"
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <label className="select">
              <select
                value={stage}
                aria-label="Stage"
                onChange={(e) => setStage(e.target.value)}
              >
                <option value="">All stages</option>
                {Object.entries(stages).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} />
            </label>
            <label className="select">
              <select
                value={status}
                aria-label="Status"
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                {["Open", "Late", "At risk", "On track", "Delivered"].map(
                  (v) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
              <ChevronDown size={15} />
            </label>
            {(q || stage || status) && (
              <button className="link" onClick={reset}>
                Clear
              </button>
            )}
            <small>
              {shown.length} {shown.length === 1 ? "order" : "orders"}
            </small>
            <button aria-label="Refresh orders" onClick={load}>
              <RefreshCw size={15} />
            </button>
          </div>
          <div className="scroll">
            <table className={focus ? "ranked" : ""}>
              <thead>
                <tr>
                  {focus && <th>#</th>}
                  <th>Reference</th>
                  <th>Customer</th>
                  <th>{focus ? "Next action" : "Service"}</th>
                  <th>Stage</th>
                  <th>{focus ? "Priority date" : "Due date"}</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.reference} onClick={() => select(r.reference)}>
                    {focus && <td>{data.focus.indexOf(r.reference) + 1}</td>}
                    <td>
                      <button className="ref">{r.reference}</button>
                    </td>
                    <td>
                      <span className="person">
                        <i
                          className={
                            "avatar tone" + (Number(r.reference.slice(3)) % 6)
                          }
                        >
                          {r.customerName
                            .split(" ")
                            .map((s) => s[0])
                            .join("")}
                        </i>
                        {r.customerName}
                        {r.duplicate && (
                          <span title={"Possible duplicate of " + r.duplicate}>
                            <Copy size={14} />
                          </span>
                        )}
                      </span>
                    </td>
                    <td>{focus ? actionFor(r) : services[r.service]}</td>
                    <td>
                      <StageLabel stage={r.stage} />
                    </td>
                    <td>
                      {date(focus ? r.priorityDate : r.due, true)}
                      {focus && (
                        <small className="sub">
                          {r.priorityDate < r.due
                            ? "Customer request"
                            : "Service target"}
                        </small>
                      )}
                    </td>
                    <td>
                      <Status row={r} />
                    </td>
                    <td>
                      <ChevronRight size={17} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!shown.length && (
            <div className="empty">
              No matching orders.{" "}
              <button className="link" onClick={reset}>
                Clear filters
              </button>
            </div>
          )}
        </section>
      </main>
      {current && (
        <Details
          row={current}
          actor={actor}
          setActor={setActor}
          close={() => select("")}
          reload={load}
        />
      )}
    </>
  );
}

type Props = {
  row: Row;
  actor: string;
  setActor: (v: string) => void;
  close: () => void;
  reload: () => Promise<void>;
};
function Details({ row: r, actor, setActor, close, reload }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [hold, setHold] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function save() {
    if (!actor.trim() || (hold && !reason.trim())) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const action = hold
        ? "hold"
        : r.stage === "ON_HOLD"
          ? "resume"
          : "advance";
      await request("/api/orders/" + r.reference + "/move", {
        actor,
        version: r.version,
        action,
        ...(hold ? { reason } : {}),
      });
      sessionStorage.setItem("actor", actor.trim());
      setHold(false);
      setReason("");
      setMessage("Change saved");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      await reload();
      setBusy(false);
    }
  }
  const following = next(r.stage);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
      aria-label="Order details"
    >
      <article>
        <div className="detailTop">
          <h2>{r.reference}</h2>
          <Status row={r} />
          <button aria-label="Close" onClick={close}>
            <X size={21} />
          </button>
        </div>
        <h3>{r.customerName}</h3>
        <small>{r.email}</small>
        <dl>
          {Object.entries({
            Service: services[r.service],
            Received: date(r.receivedOn, true),
            "Due date": date(r.due, true),
            "Needed by": r.neededBy ? date(r.neededBy, true) : "Not specified",
          }).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="state">
          <StageLabel stage={r.stage} />
          <small>Since {date(r.stageSince, true)}</small>
        </div>
        {r.duplicate && (
          <p className="warn">
            <TriangleAlert size={17} />
            Possible duplicate of {r.duplicate}. Verify before processing.
          </p>
        )}
        {r.heldFrom && (
          <p className="warn">
            Paused at {stages[r.heldFrom]}.{" "}
            {r.holdReason ||
              "No reason in imported record. Follow up with the team."}
          </p>
        )}
        {r.stage !== "DELIVERED" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label>
              <UserRound size={15} />
              Your name
              <input
                placeholder="Name for order history"
                required
                maxLength={80}
                value={actor}
                onChange={(e) => setActor(e.target.value)}
              />
            </label>
            {hold && (
              <label>
                Hold reason
                <textarea
                  required
                  maxLength={400}
                  placeholder="Internal reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
            )}
            <div className="buttons">
              <button
                className="primary"
                disabled={busy || !actor.trim() || (hold && !reason.trim())}
              >
                {hold
                  ? "Confirm hold"
                  : r.heldFrom
                    ? "Resume at " + stages[r.heldFrom]
                    : "Move to " + stages[following!]}
                <ArrowRight size={16} />
              </button>
              {!r.heldFrom && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setHold(!hold);
                    setMessage("");
                    setError("");
                  }}
                >
                  {hold ? "Cancel" : "Put on hold"}
                </button>
              )}
            </div>
          </form>
        )}
        {message && (
          <p role="status">
            <Check size={16} />
            {message}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <h4>
          <History size={17} />
          Order history
        </h4>
        {r.history.map((h, i) => (
          <div className="event" key={i}>
            <strong>
              {stages[h.before]} → {stages[h.after]}
            </strong>
            {h.reason && <p>{h.reason}</p>}
            <small>
              {h.actor} ·{" "}
              {new Date(h.at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC
            </small>
          </div>
        ))}
        <div className="event">
          <strong>
            Imported · {stages[r.history.at(-1)?.before ?? r.stage]}
          </strong>
          <small>Original snapshot</small>
        </div>
      </article>
    </dialog>
  );
}
createRoot(document.getElementById("root")!).render(<Workspace />);
