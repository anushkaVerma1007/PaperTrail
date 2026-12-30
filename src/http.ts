import { createServer, type IncomingMessage } from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { list, lookup, move, Missing } from "./store.ts";
import { Conflict, focus } from "./rules.ts";

class BadInput extends Error {}
async function json(req: IncomingMessage) {
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    throw new BadInput();
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 8192) throw new BadInput();
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString()) as unknown;
  } catch {
    throw new BadInput();
  }
}

const credentials = z.strictObject({
  reference: z.string().trim().min(1).max(80),
  email: z.string().trim().min(1).max(254),
});
export function app(
  db: DatabaseSync,
  today: string,
  mode: "ops" | "customer",
  trackingUrl = "",
) {
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    try {
      const url = req.url ?? "";
      if (req.method === "GET") {
        const assets: Record<string, [string, string]> = {
          "/": ["index.html", "text/html; charset=utf-8"],
          "/app.js": [mode + ".js", "text/javascript"],
          "/app.css": [mode + ".css", "text/css"],
          "/inter.woff2": ["inter.woff2", "font/woff2"],
        };
        if (Object.hasOwn(assets, url)) {
          const [file, mime] = assets[url];
          const content = readFileSync("dist/" + file);
          res.writeHead(200, { "Content-Type": mime });
          res.end(content);
          return;
        }
      }
      if (
        mode === "customer" &&
        req.method === "POST" &&
        url === "/api/track"
      ) {
        const { reference, email } = credentials.parse(await json(req));
        const order = lookup(db, reference, email);
        if (!order) throw new Missing();
        return send(200, order);
      }
      if (mode === "ops") {
        if (req.method === "GET" && url === "/api/orders") {
          const rows = list(db, today);
          return send(200, {
            today,
            rows,
            focus: focus(rows).map((o) => o.reference),
            trackingUrl,
          });
        }
        const match = /^\/api\/orders\/(PT-\d+)\/move$/.exec(url);
        if (req.method === "POST" && match) {
          move(db, match[1], await json(req), today);
          return send(200, { ok: true });
        }
      }
      return send(404, { error: "Route unavailable." });
    } catch (e) {
      if (e instanceof Missing)
        return send(404, {
          error: "No matching order. Check your reference and email.",
        });
      if (e instanceof Conflict) return send(409, { error: e.message });
      if (e instanceof BadInput || e instanceof z.ZodError)
        return send(400, { error: "Check the required fields and action." });
      console.error(e);
      send(500, { error: "Request failed. Please try again." });
    }
  });
}
