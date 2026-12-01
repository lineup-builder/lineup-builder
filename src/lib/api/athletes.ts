import { supabase } from "@/lib/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/lib/supabase/types";

export type DbAthlete = Tables<"athletes">;

export async function getTeamAthletes(
  teamId: string,
  { activeOnly = false }: { activeOnly?: boolean } = {}
): Promise<DbAthlete[]> {
  let query = supabase.from("athletes").select("*").eq("team_id", teamId);
  if (activeOnly) query = query.eq("is_active", true);

  const { data, error } = await query.order("name");
  if (error) throw error;
  return data;
}

export async function createAthlete(athlete: TablesInsert<"athletes">) {
  const { data, error } = await supabase
    .from("athletes")
    .insert(athlete)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateAthlete(athleteId: string, updates: TablesUpdate<"athletes">) {
  const { data, error } = await supabase
    .from("athletes")
    .update(updates)
    .eq("id", athleteId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteAthlete(athleteId: string) {
  const { error } = await supabase.from("athletes").delete().eq("id", athleteId);
  if (error) throw error;
}
