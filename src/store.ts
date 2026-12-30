import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { command, timing, transition } from "./rules.ts";
import type { Change, Order, Row, Tracking } from "./model.ts";

export function openStore(file: string) {
  const db = new DatabaseSync(file);
  db.exec(`
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS orders(
 reference TEXT PRIMARY KEY, customerName TEXT NOT NULL, email TEXT NOT NULL,
 service TEXT NOT NULL, receivedOn TEXT NOT NULL, stage TEXT NOT NULL,
 stageSince TEXT NOT NULL, neededBy TEXT, heldFrom TEXT, holdReason TEXT,
 version INTEGER NOT NULL DEFAULT 0,
 CHECK ((stage='ON_HOLD' AND heldFrom IN ('RECEIVED','DOCS_CHECKED','SUBMITTED','ISSUED') AND heldFrom IS NOT NULL)
 OR (stage!='ON_HOLD' AND heldFrom IS NULL AND holdReason IS NULL))
 ) STRICT;
 CREATE TABLE IF NOT EXISTS changes(
 id INTEGER PRIMARY KEY, reference TEXT NOT NULL REFERENCES orders(reference),
 before TEXT NOT NULL, after TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL, reason TEXT
 ) STRICT;`);
  const seed = JSON.parse(
    readFileSync(new URL("../orders.json", import.meta.url), "utf8"),
  ) as Order[];
  const insert = db.prepare(`INSERT INTO orders
 (reference,customerName,email,service,receivedOn,stage,stageSince,neededBy,heldFrom,holdReason)
 VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(reference) DO NOTHING`);
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const o of seed)
      insert.run(
        o.reference,
        o.customerName,
        o.email.trim().toLowerCase(),
        o.service,
        o.receivedOn,
        o.stage,
        o.stageSince,
        o.neededBy,
        o.heldFrom,
        o.holdReason,
      );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return db;
}

export function list(db: DatabaseSync, today: string): Row[] {
  const orders = db
    .prepare("SELECT * FROM orders ORDER BY reference")
    .all() as unknown as Order[];
  const history = db.prepare(
    "SELECT before,after,actor,at,reason FROM changes WHERE reference=? ORDER BY id DESC",
  );
  return orders.map((o) => ({
    ...o,
    ...timing(o, today),
    duplicate:
      orders.find(
        (p) =>
          p.reference !== o.reference &&
          p.email === o.email &&
          p.service === o.service &&
          p.receivedOn === o.receivedOn,
      )?.reference ?? null,
    history: history.all(o.reference) as unknown as Change[],
  }));
}

export function lookup(
  db: DatabaseSync,
  reference: string,
  email: string,
): Tracking | undefined {
  return db
    .prepare(
      `SELECT reference,service,stage,heldFrom,stageSince FROM orders
 WHERE reference=? AND email=?`,
    )
    .get(
      reference.trim().toUpperCase(),
      email.trim().toLowerCase(),
    ) as unknown as Tracking | undefined;
}

export class Missing extends Error {}
export function move(
  db: DatabaseSync,
  ref: string,
  body: unknown,
  today: string,
) {
  const input = command.parse(body);
  // Lock before reading. The new state and audit record must commit together.
  db.exec("BEGIN IMMEDIATE");
  try {
    const order = db
      .prepare("SELECT * FROM orders WHERE reference=?")
      .get(ref) as unknown as Order | undefined;
    if (!order) throw new Missing();
    const update = transition(order, input);
    db.prepare(
      `UPDATE orders SET stage=?,stageSince=?,heldFrom=?,holdReason=?,version=version+1
    WHERE reference=?`,
    ).run(update.stage, today, update.heldFrom, update.holdReason, ref);
    db.prepare(
      `INSERT INTO changes(reference,before,after,actor,at,reason)
    VALUES(?,?,?,?,?,?)`,
    ).run(
      ref,
      order.stage,
      update.stage,
      input.actor,
      new Date().toISOString(),
      // An imported hold has no earlier event preserving its reason.
      order.stage === "ON_HOLD" && order.version === 0
        ? order.holdReason
        : update.holdReason,
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
