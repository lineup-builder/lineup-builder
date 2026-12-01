import { useEffect, type ReactNode } from "react";
import { useTeam } from "@/hooks/useTeam";
import { useTeamStore } from "@/store/useTeamStore";

/** Loads the selected team's data (athletes, routines, meets, lineups). */
export function TeamProvider({ children }: { children: ReactNode }) {
  const { currentTeam } = useTeam();
  const teamId = currentTeam?.id ?? null;

  useEffect(() => {
    if (teamId) void useTeamStore.getState().loadTeam(teamId);
  }, [teamId]);

  return <>{children}</>;
}
