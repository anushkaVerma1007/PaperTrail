import { Layers } from "lucide-react";
import "./style.css";

export function Brand() {
  return (
    <div className="brand">
      <Layers size={29} strokeWidth={2.5} />
      PaperTrail
    </div>
  );
}
export function date(d: string, full = false) {
  return new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: full ? "numeric" : undefined,
    timeZone: "UTC",
  });
}
export async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
