import { z } from "zod";
import { app } from "./http.ts";
import { openStore } from "./store.ts";

const today = z.iso.date().parse(process.env.TODAY ?? "2027-01-11");
const db = openStore(process.env.DB_FILE ?? "papertrail.sqlite");
const host = "127.0.0.1";
const trackingUrl = "http://127.0.0.1:3001";
app(db, today, "customer").listen(3001, host, () =>
  console.log("Customer tracking   " + trackingUrl),
);
app(db, today, "ops", trackingUrl).listen(3000, host, () =>
  console.log("Operations          http://127.0.0.1:3000"),
);
