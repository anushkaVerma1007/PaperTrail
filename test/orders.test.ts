import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { app } from "../src/http.ts";
import { list, move, openStore, lookup } from "../src/store.ts";
import { workingDaysAfter, focus, timing, Conflict } from "../src/rules.ts";
import { path } from "../src/model.ts";
const today = "2027-01-11";
const db = () => openStore(":memory:");
const advance = { action: "advance", actor: "Sam", version: 0 };

test("receipt is day zero, including weekends and New Year", () => {
  assert.equal(workingDaysAfter("2027-01-08", 3), "2027-01-13");
  assert.equal(workingDaysAfter("2027-01-02", 10), "2027-01-15");
  assert.equal(workingDaysAfter("2026-12-31", 1), "2027-01-01");
});
test("two working days span a weekend and include today", () => {
  const r = list(db(), today)[2]; // Tuesday 12 January
  for (const [day, status] of [
    ["07", "On track"],
    ["08", "At risk"],
    ["12", "At risk"],
    ["13", "Late"],
  ]) {
    assert.equal(timing(r, "2027-01-" + day).status, status);
  }
});
test("all 12 references are distinct, including the possible duplicate pair", () => {
  const rows = list(db(), today);
  assert.equal(rows.length, 12);
  assert.equal(rows[6].duplicate, "PT-1008");
  assert.equal(rows[7].duplicate, "PT-1007");
  assert.deepEqual(
    rows.map((r) => r.due.slice(5)),
    [
      "01-07",
      "01-11",
      "01-12",
      "01-18",
      "12-30",
      "01-15",
      "01-13",
      "01-13",
      "01-06",
      "01-08",
      "01-22",
      "01-08",
    ],
  );
  assert.deepEqual(
    rows.map((r) => r.status),
    [
      "Late",
      "At risk",
      "At risk",
      "On track",
      "Delivered",
      "On track",
      "At risk",
      "At risk",
      "Late",
      "Late",
      "On track",
      "Late",
    ],
  );
});
test("morning ranking includes held work and uses customer dates without changing SLA", () => {
  const rows = list(db(), today);
  assert.deepEqual(
    focus(rows.reverse()).map((r) => r.reference.slice(3)),
    [
      "1009",
      "1001",
      "1012",
      "1010",
      "1002",
      "1003",
      "1007",
      "1008",
      "1011",
      "1006",
    ],
  );
  assert.equal(focus(rows)[8].status, "On track");
  assert.equal(focus([]).length, 0);
  const forty = Array.from({ length: 40 }, (_, i) => ({
    ...rows[0],
    reference: "PT-" + (2040 - i),
  }));
  assert.deepEqual(
    focus(forty).map((r) => r.reference),
    Array.from({ length: 10 }, (_, i) => "PT-" + (2001 + i)),
  );
});
test("hold and resume at every nonfinal step, then deliver exactly once", () => {
  const d = db();
  const read = () => list(d, today)[2];
  let version = 0;
  for (const step of path.slice(0, -1)) {
    assert.equal(read().stage, step);
    move(
      d,
      "PT-1003",
      { ...advance, action: "hold", reason: "  Verify  ", version: version++ },
      today,
    );
    assert.equal(read().heldFrom, step);
    assert.throws(
      () => move(d, "PT-1003", { ...advance, version }, today),
      Conflict,
    );
    move(
      d,
      "PT-1003",
      { ...advance, action: "resume", version: version++ },
      today,
    );
    assert.equal(read().stage, step);
    assert.equal(read().holdReason, null);
    assert.equal(read().history[1].reason, "Verify");
    move(d, "PT-1003", { ...advance, version: version++ }, today);
  }
  assert.equal(read().stage, "DELIVERED");
  assert.equal(read().history.length, 12);
  assert.equal(read().history[0].actor, "Sam");
  assert.ok(Date.parse(read().history[0].at));
  assert.throws(
    () => move(d, "PT-1003", { ...advance, version }, today),
    Conflict,
  );
});
test("legacy hold can resume without inventing a reason", () => {
  const d = db();
  move(d, "PT-1009", { ...advance, action: "resume" }, today);
  assert.equal(list(d, today)[8].stage, "DOCS_CHECKED");
  assert.equal(list(d, today)[8].history[0].reason, null);
  move(d, "PT-1004", { ...advance, action: "resume" }, today);
  assert.equal(list(d, today)[3].history[0].reason, "Passport scan unreadable");
});
test("a failed history insert rolls back the order", () => {
  const d = db();
  d.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON changes BEGIN SELECT RAISE(ABORT, 'failed audit'); END",
  );
  assert.throws(() => move(d, "PT-1001", advance, today), /failed audit/);
  assert.equal(list(d, today)[0].version, 0);
  assert.equal(list(d, today)[0].stage, "SUBMITTED");
});
test("reopening a file preserves edits and history without duplicating seeds", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "papertrail-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, "test.sqlite");
  const d = openStore(file);
  move(d, "PT-1001", advance, today);
  d.close();
  const second = openStore(file);
  const rows = list(second, today);
  second.close();
  assert.equal(rows.length, 12);
  assert.equal(rows[0].stage, "ISSUED");
  assert.equal(rows[0].history.length, 1);
});
test("direct requests reject skips, empty fields, stale versions and forbidden actions", async (t) => {
  const d = db();
  const server = app(d, today, "ops").listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await once(server, "listening");
  const post = async (n: number, body: object) =>
    (
      await fetch(
        "http://127.0.0.1:" +
          (server.address() as AddressInfo).port +
          "/api/orders/PT-" +
          n +
          "/move",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...advance, ...body }),
        },
      )
    ).status;
  for (const invalid of [
    { actor: "  " },
    { stage: "DELIVERED" },
    { action: "skip" },
    { action: "hold" },
    { action: "hold", reason: "   " },
    { version: -1 },
  ]) {
    assert.equal(await post(1001, invalid), 400);
  }
  assert.equal(await post(1001, { action: "resume" }), 409);
  assert.equal(await post(1004, { action: "hold", reason: "again" }), 409);
  assert.equal(await post(1005, { action: "hold", reason: "late" }), 409);
  assert.equal(await post(9999, {}), 404);
  const results = await Promise.all([post(1001, {}), post(1001, {})]);
  assert.deepEqual(results.sort(), [200, 409]);
  assert.equal(list(d, today)[0].history.length, 1);
});
test("tracking normalizes both inputs and returns only allowed fields", async (t) => {
  const d = db();
  assert.equal(
    lookup(d, " pt-1003 ", " mei.tanaka@EXAMPLE.com ")?.stage,
    "RECEIVED",
  );
  const server = app(d, today, "customer").listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
  });
  await once(server, "listening");
  const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const track = (reference: string, email: string) =>
    fetch(url + "/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference, email }),
    });
  const miss = await track("PT-1004", "wrong@example.com");
  assert.equal(miss.status, 404);
  assert.equal(
    await miss.text(),
    await (await track("PT-9999", "lucas.pereira@example.com")).text(),
  );
  assert.deepEqual(
    await (await track("PT-1004", "lucas.pereira@example.com")).json(),
    {
      reference: "PT-1004",
      service: "POLICE_CERT",
      stage: "ON_HOLD",
      heldFrom: "RECEIVED",
      stageSince: "2027-01-06",
    },
  );
  assert.equal((await fetch(url + "/api/orders")).status, 404);
  assert.equal(
    (await fetch(url + "/api/orders/PT-1001/move", { method: "POST" })).status,
    404,
  );
});
