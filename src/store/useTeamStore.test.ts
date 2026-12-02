import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock every API module the store imports, so no Supabase client is created.
vi.mock("@/lib/api/athletes", () => ({ getTeamAthletes: vi.fn(), createAthlete: vi.fn(), updateAthlete: vi.fn() }));
vi.mock("@/lib/api/routines", () => ({ getTeamRoutines: vi.fn() }));
vi.mock("@/lib/api/seasons", () => ({ getTeamCompetitions: vi.fn() }));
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
}));

import * as lineupsApi from "@/lib/api/lineups";
import { assign, emptySlots } from "@/lib/lineup/rules";
import { useTeamStore } from "./useTeamStore";

const api = vi.mocked(lineupsApi);

function seed() {
  useTeamStore.setState({
    teamId: "team-1",
    lineups: [{ id: "L1", title: "Lineup 1", updatedAt: "", slots: emptySlots() }],
    activeLineupId: "L1",
    error: null,
  });
}

describe("useTeamStore lineup saving", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    api.replaceLineupSlots.mockResolvedValue(undefined);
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
    expect(api.replaceLineupSlots).toHaveBeenCalledWith("L1", [{ event: "FX", slot: 0, athlete_id: "b" }]);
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

  it("reports a failed save instead of hiding it", async () => {
    api.replaceLineupSlots.mockRejectedValue(new Error("offline"));
    useTeamStore.getState().setSlots("L1", assign(emptySlots(), "FX", 0, "a"));
    await vi.advanceTimersByTimeAsync(700);
    expect(useTeamStore.getState().saveState).toBe("error");
    expect(useTeamStore.getState().error).toBe("offline");
  });
});
