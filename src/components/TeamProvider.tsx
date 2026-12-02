import { useEffect, type ReactNode } from "react";
import { useTeam } from "@/hooks/useTeam";
import { supabase } from "@/lib/supabase/client";
import { useTeamStore } from "@/store/useTeamStore";

/** Loads the selected team's data and keeps its lineups live across coaches. */
export function TeamProvider({ children }: { children: ReactNode }) {
  const { currentTeam } = useTeam();
  const teamId = currentTeam?.id ?? null;

  useEffect(() => {
    if (!teamId) return;
    void useTeamStore.getState().loadTeam(teamId);

    const refresh = () => void useTeamStore.getState().refreshLineups();
    // Every save bumps lineups.updated_at, so this one table covers slot edits too.
    // Deletes can't be filtered by team (Supabase limitation): react only to our own ids.
    const channel = supabase
      .channel(`lineups-${teamId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "lineups", filter: `team_id=eq.${teamId}` }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "lineups", filter: `team_id=eq.${teamId}` }, refresh)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "lineups" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id && useTeamStore.getState().lineups.some((l) => l.id === id)) refresh();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [teamId]);

  // Send pending lineup saves before the tab is hidden or closed.
  useEffect(() => {
    const flush = () => useTeamStore.getState().flushSaves();
    const onVisibility = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, []);

  return <>{children}</>;
}
