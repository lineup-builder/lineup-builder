import { create } from "zustand";
import { getTeamAthletes, createAthlete, updateAthlete, type DbAthlete } from "@/lib/api/athletes";
import { getTeamRoutines, type RoutineWithMeet } from "@/lib/api/routines";
import {
  createSeason,
  getTeamCompetitions,
  getTeamSeasons,
  type Competition,
  type Season,
} from "@/lib/api/seasons";
import {
  createLineup as apiCreateLineup,
  deleteLineup as apiDeleteLineup,
  getTeamLineups,
  isLineupConflict,
  replaceLineupSlots,
  updateLineup,
} from "@/lib/api/lineups";
import {
  deleteProjection,
  getTeamProjections,
  upsertProjection,
  type DbProjection,
} from "@/lib/api/projections";
import {
  computeAthleteEventStats,
  hasRegularSeasonStarted,
  routinesForStats,
  type EventStats,
} from "@/lib/utils/stats";
import { currentSeasonYear } from "@/lib/format";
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
  /** Routines the stats use: the current season's, plus last season's meet
   * routines carried over until the first regular-season meet (routinesForStats). */
  routines: RoutineWithMeet[];
  /** Newest first; the first is the current season. Seasons are created by a coach. */
  seasons: Season[];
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
  /** Send pending lineup saves now (tab hidden/closing). */
  flushSaves: () => void;
  /** Clear everything (sign-out / user switch). */
  reset: () => void;
  setProjection: (athleteId: string, event: EventCode, score: number | null) => Promise<void>;
  addAthlete: (name: string, gradYear: number | null) => Promise<void>;
  /** Start the season after the current one (or this year's, if there is none). */
  startNewSeason: () => Promise<void>;
  setAthleteActive: (athleteId: string, active: boolean) => Promise<void>;
};

const ACTIVE_LINEUP_KEY = "lineup-builder:active-lineup";
const SAVE_DELAY_MS = 600;
const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 60_000;
/** Scheduled save per lineup (debounce or retry). */
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
/** Lineups with local edits not yet confirmed by the server; refreshes keep these. */
const dirty = new Set<string>();
const retryAttempts = new Map<string, number>();

function clearPending(id: string) {
  clearTimeout(saveTimers.get(id));
  saveTimers.delete(id);
  dirty.delete(id);
  retryAttempts.delete(id);
}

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

function initialData() {
  return {
    teamId: null,
    loading: false,
    error: null,
    athletes: [],
    routines: [],
    seasons: [] as Season[],
    seasonId: null,
    competitions: [],
    projections: [],
    stats: new Map<string, Record<string, EventStats>>(),
    lineups: [],
    activeLineupId: null,
    saveState: "idle" as SaveState,
  };
}

export const useTeamStore = create<TeamState>()((set, get) => {
  /** Save a lineup's current local slots, checking the version it was loaded at. */
  const save = async (id: string) => {
    saveTimers.delete(id);
    const lineup = get().lineups.find((l) => l.id === id);
    if (!lineup || !dirty.has(id)) return;
    try {
      const updatedAt = await replaceLineupSlots(id, slotsToRows(lineup.slots), lineup.updatedAt);
      retryAttempts.delete(id);
      // Edits made while this save was in flight have their own timer; stay dirty for those.
      if (!saveTimers.has(id)) dirty.delete(id);
      set({
        lineups: get().lineups.map((l) => (l.id === id ? { ...l, updatedAt } : l)),
        saveState: "saved",
      });
    } catch (err) {
      if (isLineupConflict(err)) {
        clearPending(id);
        set({
          saveState: "error",
          error: `Another coach changed "${lineup.title}" at the same time, so your last change wasn't saved. Their version is shown now.`,
        });
        await get().refreshLineups();
        return;
      }
      // Keep the edits (still dirty) and retry with backoff.
      const attempt = (retryAttempts.get(id) ?? 0) + 1;
      retryAttempts.set(id, attempt);
      saveTimers.set(id, setTimeout(() => void save(id), Math.min(RETRY_BASE_MS * 2 ** (attempt - 1), RETRY_MAX_MS)));
      set({ saveState: "error", error: `${message(err)} (will retry)` });
    }
  };

  return {
  ...initialData(),

  loadTeam: async (teamId) => {
    set({ teamId, loading: true, error: null });
    try {
      const [seasons, competitions] = await Promise.all([getTeamSeasons(teamId), getTeamCompetitions(teamId)]);
      const [current, last] = seasons;
      const started = hasRegularSeasonStarted(competitions.filter((c) => c.season_id === current?.id));
      const [athletes, currentRoutines, lastRoutines, projections, lineups] = await Promise.all([
        getTeamAthletes(teamId),
        current ? getTeamRoutines(teamId, current.id) : Promise.resolve([]),
        last && !started ? getTeamRoutines(teamId, last.id) : Promise.resolve([]),
        getTeamProjections(teamId),
        getTeamLineups(teamId),
      ]);
      const routines = routinesForStats(currentRoutines, lastRoutines, started);
      const seasonId = current?.id ?? null;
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
        seasons,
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
        dirty.has(l.id) && local.has(l.id)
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
      const updatedAt = await replaceLineupSlots(row.id, slotsToRows(slots), row.updated_at);
      const lineup: TeamLineup = { id: row.id, title: row.title, updatedAt, slots };
      rememberActive(row.id);
      set({ lineups: [lineup, ...get().lineups], activeLineupId: row.id });
    } catch (err) {
      set({ error: message(err) });
    }
  },

  renameLineup: async (id, title) => {
    set({ lineups: get().lineups.map((l) => (l.id === id ? { ...l, title } : l)) });
    try {
      const row = await updateLineup(id, { title });
      // Renaming bumps updated_at; track it so our next slot save isn't seen as a conflict.
      set({ lineups: get().lineups.map((l) => (l.id === id ? { ...l, updatedAt: row.updated_at } : l)) });
    } catch (err) {
      set({ error: message(err) });
    }
  },

  deleteLineup: async (id) => {
    // A pending save would otherwise fire against the deleted lineup.
    clearPending(id);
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
    dirty.add(id);
    retryAttempts.delete(id);
    clearTimeout(saveTimers.get(id));
    saveTimers.set(id, setTimeout(() => void save(id), SAVE_DELAY_MS));
  },

  flushSaves: () => {
    for (const id of [...saveTimers.keys()]) {
      clearTimeout(saveTimers.get(id));
      void save(id);
    }
  },

  reset: () => {
    for (const id of [...saveTimers.keys(), ...dirty]) clearPending(id);
    set(initialData());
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

  startNewSeason: async () => {
    const teamId = get().teamId;
    if (!teamId) return;
    const latest = get().seasons[0]?.year;
    const year = latest ? latest + 1 : currentSeasonYear();
    try {
      await createSeason({ team_id: teamId, year, name: `${year} Season` });
      await get().loadTeam(teamId);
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
};
});

export function useActiveLineup(): TeamLineup | null {
  return useTeamStore((s) => s.lineups.find((l) => l.id === s.activeLineupId) ?? null);
}
