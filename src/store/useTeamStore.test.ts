import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock every API module the store imports, so no Supabase client is created.
vi.mock("@/lib/api/athletes", () => ({ getTeamAthletes: vi.fn(), createAthlete: vi.fn(), updateAthlete: vi.fn() }));
vi.mock("@/lib/api/routines", () => ({ getTeamRoutines: vi.fn() }));
vi.mock("@/lib/api/seasons", () => ({ getTeamCompetitions: vi.fn(), getTeamSeasons: vi.fn(), createSeason: vi.fn() }));
vi.mock("@/lib/api/projections", () => ({
  getTeamProjections: vi.fn(),
  upsertProjection: vi.fn(),
  deleteProjection: vi.fn(),
}));
vi.mock("@/lib/api/lineups", () => ({
  getTeamLineups: vi.fn(),
  createLineup: vi.fn(),
  deleteLineup: vi.fn(),
  updateLineup: vi.fn(),
  replaceLineupSlots: vi.fn(),
  // Same check as the real module (which can't load here: it creates the Supabase client).
  isLineupConflict: (err: unknown) => (err as { message?: string })?.message === "lineup_conflict",
}));

import * as lineupsApi from "@/lib/api/lineups";
import * as athletesApi from "@/lib/api/athletes";
import * as routinesApi from "@/lib/api/routines";
import * as seasonsApi from "@/lib/api/seasons";
import * as projectionsApi from "@/lib/api/projections";
import { assign, emptySlots } from "@/lib/lineup/rules";
import { useTeamStore } from "./useTeamStore";

const api = vi.mocked(lineupsApi);

function serverRow(id: string) {
  return {
    id, team_id: "team-1", title: id, updated_at: "v9", season_id: null,
    competition_id: null, created_by: null, created_at: "t", lineup_slots: [],
  };
}

function seed() {
  useTeamStore.setState({
    teamId: "team-1",
    lineups: [{ id: "L1", title: "Lineup 1", updatedAt: "v1", slots: emptySlots() }],
    activeLineupId: "L1",
    error: null,
  });
}

describe("useTeamStore lineup saving", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    api.replaceLineupSlots.mockResolvedValue("v2");
    api.deleteLineup.mockResolvedValue(undefined);
    seed();
  });
  afterEach(() => vi.useRealTimers());

  it("saves rapid edits once, after the debounce", async () => {
    const { setSlots } = useTeamStore.getState();
    setSlots("L1", assign(emptySlots(), "FX", 0, "a"));
    setSlots("L1", assign(emptySlots(), "FX", 0, "b"));
    await vi.advanceTimersByTimeAsync(700);
    expect(api.replaceLineupSlots).toHaveBeenCalledTimes(1);
    expect(api.replaceLineupSlots).toHaveBeenCalledWith("L1", [{ event: "FX", slot: 0, athlete_id: "b" }], "v1");
    expect(useTeamStore.getState().saveState).toBe("saved");
  });

  it("does not save a lineup that was deleted before the debounce fired", async () => {
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "a"));
    await useTeamStore.getState().deleteLineup("L1");
    await vi.advanceTimersByTimeAsync(700);
    expect(api.replaceLineupSlots).not.toHaveBeenCalled();
    expect(useTeamStore.getState().error).toBeNull();
  });

  it("keeps unsaved local edits when another coach's change triggers a refresh", async () => {
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "mine"));
    api.getTeamLineups.mockResolvedValue([
      { id: "L1", team_id: "team-1", title: "Lineup 1", updated_at: "t", season_id: null, competition_id: null, created_by: null, created_at: "t", lineup_slots: [] },
      { id: "L2", team_id: "team-1", title: "From coach B", updated_at: "t", season_id: null, competition_id: null, created_by: null, created_at: "t", lineup_slots: [] },
    ]);
    await useTeamStore.getState().refreshLineups();
    const { lineups } = useTeamStore.getState();
    expect(lineups.map((l) => l.id)).toEqual(["L1", "L2"]);
    expect(lineups[0].slots.FX[0]).toBe("mine");
  });

  it("sends the version from the last save, so the next save is not a false conflict", async () => {
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "a"));
    await vi.advanceTimersByTimeAsync(700);
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "b"));
    await vi.advanceTimersByTimeAsync(700);
    expect(api.replaceLineupSlots).toHaveBeenLastCalledWith("L1", expect.any(Array), "v2");
  });

  it("on a conflict, shows the other coach's version and explains why", async () => {
    api.replaceLineupSlots.mockRejectedValue({ message: "lineup_conflict" });
    api.getTeamLineups.mockResolvedValue([
      { ...serverRow("L1"), lineup_slots: [{ lineup_id: "L1", team_id: "team-1", event: "FX", slot: 0, athlete_id: "theirs" }] },
    ]);
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "mine"));
    await vi.advanceTimersByTimeAsync(700);
    const state = useTeamStore.getState();
    expect(state.lineups[0].slots.FX[0]).toBe("theirs");
    expect(state.error).toMatch(/Another coach changed/);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(api.replaceLineupSlots).toHaveBeenCalledTimes(1); // no retry after a conflict
  });

  it("keeps a failed save through a refresh and retries it", async () => {
    api.replaceLineupSlots.mockRejectedValueOnce(new Error("offline"));
    api.getTeamLineups.mockResolvedValue([serverRow("L1")]);
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "mine"));
    await vi.advanceTimersByTimeAsync(700);
    expect(useTeamStore.getState().saveState).toBe("error");

    await useTeamStore.getState().refreshLineups(); // another coach saved something
    expect(useTeamStore.getState().lineups[0].slots.FX[0]).toBe("mine");

    await vi.advanceTimersByTimeAsync(5_000); // retry
    expect(api.replaceLineupSlots).toHaveBeenCalledTimes(2);
    expect(useTeamStore.getState().saveState).toBe("saved");
  });

  it("flushSaves sends a pending edit immediately", async () => {
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "a"));
    useTeamStore.getState().flushSaves();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.replaceLineupSlots).toHaveBeenCalledTimes(1);
  });

  it("reset clears the previous user's data and cancels pending saves", async () => {
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "a"));
    useTeamStore.getState().reset();
    await vi.advanceTimersByTimeAsync(700);
    expect(api.replaceLineupSlots).not.toHaveBeenCalled();
    expect(useTeamStore.getState().lineups).toEqual([]);
    expect(useTeamStore.getState().teamId).toBeNull();
  });
});

describe("useTeamStore season loading", () => {
  const season = (id: string, year: number) => ({ id, year, name: `${year} Season` }) as seasonsApi.Season;
  const meet = (seasonId: string, type: string) => ({ season_id: seasonId, meet_type: type }) as seasonsApi.Competition;
  const routine = (seasonId: string, athlete: string) =>
    ({
      id: `${seasonId}-${athlete}`, athlete_id: athlete, event: "FX", final_score: 13, fell: null, d_score: null,
      competitions: { date: "2026-02-01", meet_type: "dual", name: "m", season_id: seasonId },
    }) as unknown as routinesApi.RoutineWithMeet;

  beforeEach(() => {
    vi.clearAllMocks();
    useTeamStore.getState().reset();
    vi.mocked(seasonsApi.getTeamSeasons).mockResolvedValue([season("s27", 2027), season("s26", 2026)]);
    vi.mocked(athletesApi.getTeamAthletes).mockResolvedValue([]);
    vi.mocked(projectionsApi.getTeamProjections).mockResolvedValue([]);
    api.getTeamLineups.mockResolvedValue([]);
    vi.mocked(routinesApi.getTeamRoutines).mockImplementation(async (_team, seasonId) =>
      seasonId === "s27" ? [routine("s27", "a")] : [routine("s26", "a"), routine("s26", "b")]
    );
  });

  it("treats the newest season as current and carries last season over before its first meet", async () => {
    vi.mocked(seasonsApi.getTeamCompetitions).mockResolvedValue([meet("s27", "intrasquad")]);
    await useTeamStore.getState().loadTeam("team-1");
    const { seasonId, routines } = useTeamStore.getState();
    expect(seasonId).toBe("s27");
    expect(routines.map((r) => r.id)).toEqual(["s27-a", "s26-b"]);
  });

  it("drops last season once the current season has a regular meet", async () => {
    vi.mocked(seasonsApi.getTeamCompetitions).mockResolvedValue([meet("s27", "dual")]);
    await useTeamStore.getState().loadTeam("team-1");
    expect(useTeamStore.getState().routines.map((r) => r.id)).toEqual(["s27-a"]);
    expect(routinesApi.getTeamRoutines).toHaveBeenCalledTimes(1);
  });
});
