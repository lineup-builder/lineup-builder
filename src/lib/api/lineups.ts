import { supabase } from "@/lib/supabase/client";
import type { Enums, Tables, TablesInsert, TablesUpdate } from "@/lib/supabase/types";

export type DbLineup = Tables<"lineups">;
export type DbLineupSlot = Tables<"lineup_slots">;
export type GymEvent = Enums<"gym_event">;
export type LineupWithSlots = DbLineup & { lineup_slots: DbLineupSlot[] };

export async function getTeamLineups(teamId: string): Promise<LineupWithSlots[]> {
  const { data, error } = await supabase
    .from("lineups")
    .select("*, lineup_slots(*)")
    .eq("team_id", teamId)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function createLineup(lineup: TablesInsert<"lineups">) {
  const { data, error } = await supabase
    .from("lineups")
    .insert(lineup)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateLineup(lineupId: string, updates: TablesUpdate<"lineups">) {
  const { data, error } = await supabase
    .from("lineups")
    .update(updates)
    .eq("id", lineupId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteLineup(lineupId: string) {
  const { error } = await supabase.from("lineups").delete().eq("id", lineupId);
  if (error) throw error;
}

/** Replace all slots of a lineup atomically (one DB transaction). Empty slots are not stored. */
export async function replaceLineupSlots(
  lineupId: string,
  slots: { event: GymEvent; slot: number; athlete_id: string }[]
) {
  const { error } = await supabase.rpc("replace_lineup_slots", {
    p_lineup_id: lineupId,
    p_slots: slots,
  });
  if (error) throw error;
}
