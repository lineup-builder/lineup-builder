import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { useTeamStore } from "@/store/useTeamStore";
import type { EventCode } from "@/lib/suggest/suggestLineup";

type ProjectionInputProps = {
  athleteId: string;
  event: EventCode;
  value: number | null;
  disabled: boolean;
};

/** Coach projection for an athlete/event; saved on blur or Enter, cleared when emptied. */
export function ProjectionInput({ athleteId, event, value, disabled }: ProjectionInputProps) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setDraft(value === null ? "" : String(value)), [value]);

  const save = () => {
    const trimmed = draft.trim();
    if (trimmed === (value === null ? "" : String(value))) return;
    if (trimmed === "") {
      setError(null);
      void useTeamStore.getState().setProjection(athleteId, event, null);
      return;
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < 0 || n > 20) {
      setError("Enter a score between 0 and 20");
      return;
    }
    setError(null);
    void useTeamStore.getState().setProjection(athleteId, event, n);
  };

  return (
    <div>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Projection
        <Input
          inputMode="decimal"
          className="h-8 w-24 tabular-nums"
          placeholder="e.g. 13.2"
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
      </label>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
