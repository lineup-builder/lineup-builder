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

/**
 * Replace all slots of a lineup atomically (one DB transaction). Empty slots are not stored.
 * `expectedUpdatedAt` is the version the client last saw; if another coach saved since,
 * the server refuses with the message "lineup_conflict". Returns the new version.
 */
export async function replaceLineupSlots(
  lineupId: string,
  slots: { event: GymEvent; slot: number; athlete_id: string }[],
  expectedUpdatedAt?: string
): Promise<string> {
  const { data, error } = await supabase.rpc("replace_lineup_slots", {
    p_lineup_id: lineupId,
    p_slots: slots,
    p_expected_updated_at: expectedUpdatedAt,
  });
  if (error) throw error;
  return data;
}

export function isLineupConflict(err: unknown): boolean {
  return err instanceof Object && "message" in err && err.message === "lineup_conflict";
}
