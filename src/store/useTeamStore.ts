import { create } from "zustand";
import { getTeamAthletes, createAthlete, updateAthlete, type DbAthlete } from "@/lib/api/athletes";
import { getTeamRoutines, type RoutineWithMeet } from "@/lib/api/routines";
import { getTeamCompetitions, type Competition } from "@/lib/api/seasons";
import {
  createLineup as apiCreateLineup,
  deleteLineup as apiDeleteLineup,
  getTeamLineups,
  replaceLineupSlots,
  updateLineup,
} from "@/lib/api/lineups";
import {
  deleteProjection,
  getTeamProjections,
  upsertProjection,
  type DbProjection,
} from "@/lib/api/projections";
import { computeAthleteEventStats, type EventStats } from "@/lib/utils/stats";
import { emptySlots, rowsToSlots, slotsToRows, type LineupSlots } from "@/lib/lineup/rules";
import type { EventCode } from "@/lib/suggest/suggestLineup";

export type TeamLineup = {
  id: string;
  title: string;
  updatedAt: string;
  slots: LineupSlots;
};

export type SaveState = "idle" | "saving" | "saved" | "error";

type TeamState = {
  teamId: string | null;
  loading: boolean;
  error: string | null;
  athletes: DbAthlete[];
  /** Routines of the current season only (the latest season with meets). */
  routines: RoutineWithMeet[];
  seasonId: string | null;
  competitions: Competition[];
  projections: DbProjection[];
  stats: Map<string, Record<string, EventStats>>;
  lineups: TeamLineup[];
  activeLineupId: string | null;
  saveState: SaveState;

  loadTeam: (teamId: string) => Promise<void>;
  /** Re-fetch lineups (live updates); lineups with unsaved local edits are kept. */
  refreshLineups: () => Promise<void>;
  setActiveLineup: (id: string) => void;
  createLineup: (title: string, slots?: LineupSlots) => Promise<void>;
  renameLineup: (id: string, title: string) => Promise<void>;
  deleteLineup: (id: string) => Promise<void>;
  setSlots: (id: string, slots: LineupSlots) => void;
  setProjection: (athleteId: string, event: EventCode, score: number | null) => Promise<void>;
  addAthlete: (name: string, gradYear: number | null) => Promise<void>;
  setAthleteActive: (athleteId: string, active: boolean) => Promise<void>;
};

const ACTIVE_LINEUP_KEY = "lineup-builder:active-lineup";
const SAVE_DELAY_MS = 600;
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

function rememberActive(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_LINEUP_KEY, id);
  } catch {
    // storage unavailable (private mode); not critical
  }
}

function recallActive(): string | null {
  try {
    return localStorage.getItem(ACTIVE_LINEUP_KEY);
  } catch {
    return null;
  }
}

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export const useTeamStore = create<TeamState>()((set, get) => ({
  teamId: null,
  loading: false,
  error: null,
  athletes: [],
  routines: [],
  seasonId: null,
  competitions: [],
  projections: [],
  stats: new Map(),
  lineups: [],
  activeLineupId: null,
  saveState: "idle",

  loadTeam: async (teamId) => {
    set({ teamId, loading: true, error: null });
    try {
      // Competitions come newest first; the newest meet's season is "current"
      // (before a season's first meet, that is still last season).
      const competitions = await getTeamCompetitions(teamId);
      const seasonId = competitions[0]?.season_id ?? null;
      const [athletes, routines, projections, lineups] = await Promise.all([
        getTeamAthletes(teamId),
        seasonId ? getTeamRoutines(teamId, seasonId) : Promise.resolve([]),
        getTeamProjections(teamId),
        getTeamLineups(teamId),
      ]);
      if (get().teamId !== teamId) return; // team switched while loading
      const mapped: TeamLineup[] = lineups.map((l) => ({
        id: l.id,
        title: l.title,
        updatedAt: l.updated_at,
        slots: rowsToSlots(l.lineup_slots),
      }));
      const remembered = recallActive();
      set({
        athletes,
        routines,
        seasonId,
        competitions,
        projections,
        stats: computeAthleteEventStats(routines),
        lineups: mapped,
        activeLineupId: mapped.find((l) => l.id === remembered)?.id ?? mapped[0]?.id ?? null,
        loading: false,
      });
    } catch (err) {
      set({ loading: false, error: message(err) });
    }
  },

  refreshLineups: async () => {
    const teamId = get().teamId;
    if (!teamId) return;
    try {
      const rows = await getTeamLineups(teamId);
      if (get().teamId !== teamId) return;
      const local = new Map(get().lineups.map((l) => [l.id, l]));
      const lineups = rows.map((l) =>
        saveTimers.has(l.id) && local.has(l.id)
          ? local.get(l.id)!
          : { id: l.id, title: l.title, updatedAt: l.updated_at, slots: rowsToSlots(l.lineup_slots) }
      );
      const active = get().activeLineupId;
      set({ lineups, activeLineupId: lineups.some((l) => l.id === active) ? active : (lineups[0]?.id ?? null) });
    } catch (err) {
      set({ error: message(err) });
    }
  },

  setActiveLineup: (id) => {
    rememberActive(id);
    set({ activeLineupId: id });
  },

  createLineup: async (title, slots = emptySlots()) => {
    const teamId = get().teamId;
    if (!teamId) return;
    try {
      const row = await apiCreateLineup({ team_id: teamId, title });
      await replaceLineupSlots(row.id, slotsToRows(slots));
      const lineup: TeamLineup = { id: row.id, title: row.title, updatedAt: row.updated_at, slots };
      rememberActive(row.id);
      set({ lineups: [lineup, ...get().lineups], activeLineupId: row.id });
    } catch (err) {
      set({ error: message(err) });
    }
  },

  renameLineup: async (id, title) => {
    set({ lineups: get().lineups.map((l) => (l.id === id ? { ...l, title } : l)) });
    try {
      await updateLineup(id, { title });
    } catch (err) {
      set({ error: message(err) });
    }
  },

  deleteLineup: async (id) => {
    // A pending save would otherwise fire against the deleted lineup.
    clearTimeout(saveTimers.get(id));
    saveTimers.delete(id);
    try {
      await apiDeleteLineup(id);
      const lineups = get().lineups.filter((l) => l.id !== id);
      set({
        lineups,
        activeLineupId: get().activeLineupId === id ? lineups[0]?.id ?? null : get().activeLineupId,
      });
    } catch (err) {
      set({ error: message(err) });
    }
  },

  setSlots: (id, slots) => {
    const teamId = get().teamId;
    if (!teamId) return;
    set({
      lineups: get().lineups.map((l) => (l.id === id ? { ...l, slots } : l)),
      saveState: "saving",
    });
    // Debounce saves so rapid edits produce one write.
    // The timer entry stays until the write finishes, so refreshLineups keeps local edits.
    clearTimeout(saveTimers.get(id));
    const timer = setTimeout(async () => {
      try {
        await replaceLineupSlots(id, slotsToRows(slots));
        set({ saveState: "saved" });
      } catch (err) {
        set({ saveState: "error", error: message(err) });
      } finally {
        if (saveTimers.get(id) === timer) saveTimers.delete(id);
      }
    }, SAVE_DELAY_MS);
    saveTimers.set(id, timer);
  },

  setProjection: async (athleteId, event, score) => {
    const teamId = get().teamId;
    if (!teamId) return;
    try {
      const others = get().projections.filter((p) => !(p.athlete_id === athleteId && p.event === event));
      if (score === null) {
        await deleteProjection(athleteId, event);
        set({ projections: others });
      } else {
        const row = await upsertProjection(teamId, athleteId, event, score);
        set({ projections: [...others, row] });
      }
    } catch (err) {
      set({ error: message(err) });
    }
  },

  addAthlete: async (name, gradYear) => {
    const teamId = get().teamId;
    if (!teamId) return;
    try {
      const row = await createAthlete({ team_id: teamId, name: name.trim(), grad_year: gradYear });
      set({ athletes: [...get().athletes, row].sort((a, b) => a.name.localeCompare(b.name)) });
    } catch (err) {
      set({ error: message(err) });
    }
  },

  setAthleteActive: async (athleteId, active) => {
    try {
      const row = await updateAthlete(athleteId, { is_active: active });
      set({ athletes: get().athletes.map((a) => (a.id === athleteId ? row : a)) });
    } catch (err) {
      set({ error: message(err) });
    }
  },
}));

export function useActiveLineup(): TeamLineup | null {
  return useTeamStore((s) => s.lineups.find((l) => l.id === s.activeLineupId) ?? null);
}
