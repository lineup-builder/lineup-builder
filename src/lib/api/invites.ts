import { supabase } from "@/lib/supabase/client";
import type { Tables } from "@/lib/supabase/types";
import type { TeamRole } from "@/lib/api/teams";

export type TeamInvite = Tables<"team_invites">;

/** Pending invites for a team (owners, or coaches when the team allows it). */
export async function getTeamInvites(teamId: string): Promise<TeamInvite[]> {
  const { data, error } = await supabase
    .from("team_invites")
    .select("*")
    .eq("team_id", teamId)
    .is("accepted_at", null)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

/** Invites addressed to the signed-in user's email. RLS also shows inviters the
 * invites they sent, so filter to the user's own address. */
export async function getMyPendingInvites(): Promise<
  (TeamInvite & { teams: { name: string } | null })[]
> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return [];

  const { data, error } = await supabase
    .from("team_invites")
    .select("*, teams(name)")
    .eq("email", user.email.toLowerCase())
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString());

  if (error) throw error;
  return data;
}

export async function createInvite(teamId: string, email: string, role: TeamRole) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const { data, error } = await supabase
    .from("team_invites")
    .insert({
      team_id: teamId,
      email: email.trim().toLowerCase(),
      role,
      invited_by: user.id,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function revokeInvite(inviteId: string) {
  const { error } = await supabase.from("team_invites").delete().eq("id", inviteId);
  if (error) throw error;
}

/** Returns the team id the user joined. */
export async function acceptInvite(inviteId: string): Promise<string> {
  const { data, error } = await supabase.rpc("accept_invite", { invite_id: inviteId });
  if (error) throw error;
  return data;
}
