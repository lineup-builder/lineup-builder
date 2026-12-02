import type { TeamRole } from "@/lib/api/teams";
import type { EventCode } from "@/lib/suggest/suggestLineup";

export const EVENT_NAMES: Record<EventCode, string> = {
  FX: "Floor Exercise",
  PH: "Pommel Horse",
  SR: "Still Rings",
  VT: "Vault",
  PB: "Parallel Bars",
  HB: "Horizontal Bar",
};

/** NCAA season year: the spring the season ends in (Aug-Dec counts toward next year). */
export function currentSeasonYear(now: Date = new Date()): number {
  return now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear();
}

const CLASS_LABELS = ["Sr.", "Jr.", "So.", "Fr."];

export function classLabel(gradYear: number | null, seasonYear = currentSeasonYear()): string {
  if (gradYear === null) return "";
  const yearsLeft = gradYear - seasonYear;
  if (yearsLeft < 0) return "Alum";
  return CLASS_LABELS[yearsLeft] ?? "";
}

export function fmtScore(value: number | null | undefined, digits = 3): string {
  return value === null || value === undefined ? "—" : Number(value).toFixed(digits);
}

export function lastName(name: string): string {
  if (name.endsWith("Thurlow Lam")) return "Thurlow Lam";
  return name.split(" ").slice(-1)[0];
}

export function fmtDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** DB role "owner" is shown as "Admin": a team can have several, all with full access. */
export const ROLE_LABEL: Record<TeamRole, string> = { owner: "Admin", coach: "Coach", viewer: "Viewer" };
