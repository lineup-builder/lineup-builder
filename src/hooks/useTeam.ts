import { useEffect } from "react";
import { create } from "zustand";
import {
  createTeam,
  getUserTeams,
  isPlatformAdmin,
  type TeamRole,
  type TeamWithRole,
} from "@/lib/api/teams";

const CURRENT_TEAM_KEY = "lineup-builder:current-team-id";

function readStoredTeam(): string | null {
  try {
    return localStorage.getItem(CURRENT_TEAM_KEY);
  } catch {
    return null;
  }
}

type TeamsState = {
  teams: TeamWithRole[];
  currentTeamId: string | null;
  isAdmin: boolean;
  loading: boolean;
  loaded: boolean;
  error: Error | null;
  refreshTeams: () => Promise<void>;
  selectTeam: (teamId: string) => void;
  createNewTeam: (name: string, shortName: string | null) => Promise<string>;
};

/** Shared across the app so the switcher and data loaders agree on the team. */
const useTeamsStore = create<TeamsState>()((set, get) => ({
  teams: [],
  currentTeamId: readStoredTeam(),
  isAdmin: false,
  loading: false,
  loaded: false,
  error: null,

  refreshTeams: async () => {
    set({ loading: true, error: null });
    try {
      const [teams, isAdmin] = await Promise.all([getUserTeams(), isPlatformAdmin()]);
      const current = get().currentTeamId;
      const currentTeamId = teams.some((t) => t.id === current) ? current : (teams[0]?.id ?? null);
      set({ teams, isAdmin, currentTeamId, loading: false, loaded: true });
    } catch (err) {
      set({ loading: false, loaded: true, error: err instanceof Error ? err : new Error(String(err)) });
    }
  },

  selectTeam: (teamId) => {
    try {
      localStorage.setItem(CURRENT_TEAM_KEY, teamId);
    } catch {
      // ignore storage failures
    }
    set({ currentTeamId: teamId });
  },

  createNewTeam: async (name, shortName) => {
    const teamId = await createTeam(name, shortName);
    await get().refreshTeams();
    get().selectTeam(teamId);
    return teamId;
  },
}));

/** Forget the previous user's teams and role (sign-out / user switch). */
export function resetTeams() {
  useTeamsStore.setState({
    teams: [],
    currentTeamId: readStoredTeam(),
    isAdmin: false,
    loading: false,
    loaded: false,
    error: null,
  });
}

export function useTeam() {
  const state = useTeamsStore();
  const { loaded, loading, refreshTeams } = state;
  useEffect(() => {
    if (!loaded && !loading) void refreshTeams();
  }, [loaded, loading, refreshTeams]);

  const currentTeam = state.teams.find((t) => t.id === state.currentTeamId) ?? null;
  /** Platform admins act as owners on every team. */
  const role: TeamRole | null = state.isAdmin ? "owner" : (currentTeam?.team_members[0]?.role ?? null);

  return {
    teams: state.teams,
    currentTeam,
    role,
    isAdmin: state.isAdmin,
    canEdit: role === "owner" || role === "coach",
    /** Mirrors private.my_inviter_team_ids(): owners, or coaches if the team allows it. */
    canInvite: role === "owner" || (role === "coach" && (currentTeam?.coaches_can_invite ?? false)),
    loading: state.loading || !loaded,
    error: state.error,
    selectTeam: state.selectTeam,
    createNewTeam: state.createNewTeam,
    refreshTeams,
  };
}
