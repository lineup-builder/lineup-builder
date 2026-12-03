import { supabase } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/types";

export type Season = Database["public"]["Tables"]["seasons"]["Row"];
type SeasonInsert = Database["public"]["Tables"]["seasons"]["Insert"];
type SeasonUpdate = Database["public"]["Tables"]["seasons"]["Update"];
export type Competition = Database["public"]["Tables"]["competitions"]["Row"];
type CompetitionInsert = Database["public"]["Tables"]["competitions"]["Insert"];
type CompetitionUpdate = Database["public"]["Tables"]["competitions"]["Update"];

export async function getTeamSeasons(teamId: string) {
  const { data, error } = await supabase
    .from("seasons")
    .select("*")
    .eq("team_id", teamId)
    .order("year", { ascending: false });

  if (error) throw error;
  return data as Season[];
}

/** The most recent season (highest competition year), if any. */
export async function getLatestSeason(teamId: string) {
  const { data, error } = await supabase
    .from("seasons")
    .select("*")
    .eq("team_id", teamId)
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as Season | null;
}

export async function createSeason(
  season: Omit<SeasonInsert, "id" | "created_at">
) {
  const { data, error } = await supabase
    .from("seasons")
    .insert(season)
    .select()
    .single();

  if (error) throw error;
  return data as Season;
}

export async function updateSeason(seasonId: string, updates: SeasonUpdate) {
  const { data, error } = await supabase
    .from("seasons")
    .update(updates)
    .eq("id", seasonId)
    .select()
    .single();

  if (error) throw error;
  return data as Season;
}

export async function deleteSeason(seasonId: string) {
  const { error } = await supabase.from("seasons").delete().eq("id", seasonId);

  if (error) throw error;
}

export async function getSeasonCompetitions(seasonId: string) {
  const { data, error } = await supabase
    .from("competitions")
    .select("*")
    .eq("season_id", seasonId)
    .order("date", { ascending: true, nullsFirst: false });

  if (error) throw error;
  return data as Competition[];
}

export async function createCompetition(
  competition: Omit<CompetitionInsert, "id" | "created_at">
) {
  const { data, error } = await supabase
    .from("competitions")
    .insert(competition)
    .select()
    .single();

  if (error) throw error;
  return data as Competition;
}

export async function updateCompetition(
  competitionId: string,
  updates: CompetitionUpdate
) {
  const { data, error } = await supabase
    .from("competitions")
    .update(updates)
    .eq("id", competitionId)
    .select()
    .single();

  if (error) throw error;
  return data as Competition;
}

export async function deleteCompetition(competitionId: string) {
  const { error } = await supabase
    .from("competitions")
    .delete()
    .eq("id", competitionId);

  if (error) throw error;
}

/** All competitions for a team, newest first. */
export async function getTeamCompetitions(teamId: string) {
  const { data, error } = await supabase
    .from("competitions")
    .select("*")
    .eq("team_id", teamId)
    .order("date", { ascending: false });

  if (error) throw error;
  return data as Competition[];
}
