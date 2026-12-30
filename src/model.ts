export const path = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;
export type Step = (typeof path)[number];
export type Stage = Step | "ON_HOLD";
export const stages: Record<Stage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};
export const services = {
  POLICE_CERT: "Police certificate",
  APOSTILLE: "Apostille",
  FINGERPRINT: "Fingerprinting",
};
export const targets = { POLICE_CERT: 10, APOSTILLE: 7, FINGERPRINT: 3 };
export interface Order {
  reference: string;
  customerName: string;
  email: string;
  service: keyof typeof services;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: Exclude<Step, "DELIVERED"> | null;
  holdReason: string | null;
  version: number;
}
export interface Change {
  before: Stage;
  after: Stage;
  actor: string;
  at: string;
  reason: string | null;
}
export interface Row extends Order {
  due: string;
  status: "Late" | "At risk" | "On track" | "Delivered";
  priorityDate: string;
  duplicate: string | null;
  history: Change[];
}
export type Tracking = Pick<
  Order,
  "reference" | "service" | "stage" | "heldFrom" | "stageSince"
>;
export function next(stage: Stage): Step | undefined {
  if (stage === "ON_HOLD") return;
  return path[path.indexOf(stage) + 1];
}
