import { supabase } from "@/lib/supabase/client";
import type { Enums, Tables } from "@/lib/supabase/types";

export type DbProjection = Tables<"athlete_projections">;

export async function getTeamProjections(teamId: string): Promise<DbProjection[]> {
  const { data, error } = await supabase
    .from("athlete_projections")
    .select("*")
    .eq("team_id", teamId);

  if (error) throw error;
  return data;
}

export async function upsertProjection(
  teamId: string,
  athleteId: string,
  event: Enums<"gym_event">,
  projectedScore: number,
  note: string | null = null
) {
  const { data, error } = await supabase
    .from("athlete_projections")
    .upsert(
      {
        team_id: teamId,
        athlete_id: athleteId,
        event,
        projected_score: projectedScore,
        note,
      },
      { onConflict: "athlete_id,event" }
    )
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteProjection(athleteId: string, event: Enums<"gym_event">) {
  const { error } = await supabase
    .from("athlete_projections")
    .delete()
    .eq("athlete_id", athleteId)
    .eq("event", event);

  if (error) throw error;
}
