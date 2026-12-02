import { supabase } from "@/lib/supabase/client";
import type { Tables, TablesInsert } from "@/lib/supabase/types";

export type DbRoutine = Tables<"routines">;
export type RoutineWithMeet = DbRoutine & {
  competitions: Pick<Tables<"competitions">, "date" | "meet_type" | "name" | "season_id">;
};

/** One season's routines for a team, with meet info for weighting. */
export async function getTeamRoutines(teamId: string, seasonId: string): Promise<RoutineWithMeet[]> {
  // shortcut: one request returns at most 1,000 rows (Supabase max_rows); a season is ~300-400.
  const { data, error } = await supabase
    .from("routines")
    .select("*, competitions!inner(date, meet_type, name, season_id)")
    .eq("team_id", teamId)
    .eq("competitions.season_id", seasonId);

  if (error) throw error;
  return data;
}

export async function getCompetitionRoutines(competitionId: string): Promise<DbRoutine[]> {
  const { data, error } = await supabase
    .from("routines")
    .select("*")
    .eq("competition_id", competitionId)
    .order("event")
    .order("lineup_position", { nullsFirst: false });

  if (error) throw error;
  return data;
}

/** Insert or update routines on (competition, athlete, event). */
export async function upsertRoutines(routines: TablesInsert<"routines">[]) {
  const { data, error } = await supabase
    .from("routines")
    .upsert(routines, { onConflict: "competition_id,athlete_id,event" })
    .select();

  if (error) throw error;
  return data;
}

export async function deleteRoutine(routineId: string) {
  const { error } = await supabase.from("routines").delete().eq("id", routineId);
  if (error) throw error;
}
