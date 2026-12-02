import { supabase } from "@/lib/supabase/client";
import type { Tables, TablesInsert, TablesUpdate, Enums } from "@/lib/supabase/types";

type Team = Tables<"teams">;
type TeamMember = Tables<"team_members">;
export type TeamRole = Enums<"team_role">;

/** A team plus the current user's membership row (empty for platform admins
 * viewing a team they are not a member of). */
export type TeamWithRole = Team & { team_members: { role: TeamRole }[] };

export async function getUserTeams(): Promise<TeamWithRole[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  // RLS returns teams the user belongs to (or all teams for platform admins).
  const { data, error } = await supabase
    .from("teams")
    .select("*, team_members(role, user_id)")
    .order("name");

  if (error) throw error;
  return data.map(({ team_members, ...team }) => ({
    ...team,
    team_members: team_members
      .filter((m) => m.user_id === user.id)
      .map(({ role }) => ({ role })),
  }));
}

export async function isPlatformAdmin(): Promise<boolean> {
  const { data, error } = await supabase.from("platform_admins").select("user_id");
  if (error) throw error;
  return data.length > 0;
}

export async function getTeam(teamId: string) {
  const { data, error } = await supabase
    .from("teams")
    .select("*")
    .eq("id", teamId)
    .single();

  if (error) throw error;
  return data;
}

/** Platform admins only (enforced by RLS). */
export async function createTeam(team: TablesInsert<"teams">) {
  const { data, error } = await supabase
    .from("teams")
    .insert(team)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateTeam(teamId: string, updates: TablesUpdate<"teams">) {
  const { data, error } = await supabase
    .from("teams")
    .update(updates)
    .eq("id", teamId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteTeam(teamId: string) {
  const { error } = await supabase.from("teams").delete().eq("id", teamId);
  if (error) throw error;
}

export async function getTeamMembers(teamId: string): Promise<TeamMember[]> {
  const { data, error } = await supabase
    .from("team_members")
    .select("*")
    .eq("team_id", teamId);

  if (error) throw error;
  return data;
}

export async function updateMemberRole(teamId: string, userId: string, role: TeamRole) {
  const { error } = await supabase
    .from("team_members")
    .update({ role })
    .eq("team_id", teamId)
    .eq("user_id", userId);

  if (error) throw error;
}

export async function removeTeamMember(teamId: string, userId: string) {
  const { error } = await supabase
    .from("team_members")
    .delete()
    .eq("team_id", teamId)
    .eq("user_id", userId);

  if (error) throw error;
}
