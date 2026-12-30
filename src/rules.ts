import { z } from "zod";
import { next, targets, type Order, type Row } from "./model.ts";

export function workingDaysAfter(date: string, count: number) {
  const day = new Date(date + "T00:00:00Z");
  while (count > 0) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) count--;
  }
  return day.toISOString().slice(0, 10);
}

export function timing(order: Order, today: string) {
  const due = workingDaysAfter(order.receivedOn, targets[order.service]);
  const status: Row["status"] =
    order.stage === "DELIVERED"
      ? "Delivered"
      : due < today
        ? "Late"
        : due <= workingDaysAfter(today, 2)
          ? "At risk"
          : "On track";
  const priorityDate =
    order.neededBy && order.neededBy < due ? order.neededBy : due;
  return { due, status, priorityDate };
}

// Break deadline ties by time in the current stage, then by reference.
export function focus(rows: Row[]) {
  return rows
    .filter((r) => r.stage !== "DELIVERED")
    .sort(
      (a, b) =>
        a.priorityDate.localeCompare(b.priorityDate) ||
        a.stageSince.localeCompare(b.stageSince) ||
        a.reference.localeCompare(b.reference),
    )
    .slice(0, 10);
}
export class Conflict extends Error {}
const base = z.object({
  actor: z.string().trim().min(1).max(80),
  version: z.number().int().nonnegative(),
});
export const command = z.discriminatedUnion("action", [
  base.extend({ action: z.literal("advance") }).strict(),
  base
    .extend({
      action: z.literal("hold"),
      reason: z.string().trim().min(1).max(400),
    })
    .strict(),
  base.extend({ action: z.literal("resume") }).strict(),
]);

export function transition(order: Order, input: z.infer<typeof command>) {
  if (order.version !== input.version)
    throw new Conflict("This order changed. Refresh before trying again.");
  if (order.stage === "DELIVERED")
    throw new Conflict("Delivered orders are final.");
  if (input.action === "resume") {
    if (order.stage !== "ON_HOLD" || !order.heldFrom)
      throw new Conflict("No saved stage to resume.");
    return { stage: order.heldFrom, heldFrom: null, holdReason: null };
  }
  if (order.stage === "ON_HOLD") throw new Conflict("Resume this order first.");
  if (input.action === "hold") {
    return {
      stage: "ON_HOLD" as const,
      heldFrom: order.stage,
      holdReason: input.reason,
    };
  }
  const stage = next(order.stage);
  if (!stage) throw new Conflict("There is no next stage.");
  return { stage, heldFrom: null, holdReason: null };
}
