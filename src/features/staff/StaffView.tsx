import { useCallback, useEffect, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuthContext } from "@/components/auth/AuthProvider";
import { useTeam } from "@/hooks/useTeam";
import { getTeamStaff, removeTeamMember, updateMemberRole, type StaffMember, type TeamRole } from "@/lib/api/teams";
import { ROLE_LABEL } from "@/lib/format";
import { createInvite, getTeamInvites, revokeInvite, type TeamInvite } from "@/lib/api/invites";

const ROLE_HINT: Record<TeamRole, string> = {
  owner: "Full access, including staff and team settings",
  coach: "Edit athletes, meets and lineups",
  viewer: "Read-only",
};
const ROLES: TeamRole[] = ["owner", "coach", "viewer"];

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong";
}

/** Text the inviter copies and sends; invitees sign up with the invited email and accept in the app. */
function inviteMessage(teamName: string, email: string): string {
  const url = `${window.location.origin}${window.location.pathname}`;
  return `You've been invited to join ${teamName} on Lineup Builder. Sign up or sign in with ${email} at ${url} and accept the invite.`;
}

export function StaffView() {
  const { currentTeam, role, isAdmin, canInvite } = useTeam();
  const { user } = useAuthContext();
  const isOwner = role === "owner";
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamRole>("coach");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const teamId = currentTeam?.id;
  const reload = useCallback(async () => {
    if (!teamId) return;
    try {
      const [s, i] = await Promise.all([getTeamStaff(teamId), getTeamInvites(teamId)]);
      setStaff(s);
      setInvites(i);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [teamId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const copyInvite = async (invite: TeamInvite) => {
    try {
      await navigator.clipboard.writeText(inviteMessage(currentTeam?.name ?? "the team", invite.email));
      setCopied(invite.id);
    } catch {
      setError("Couldn't copy. Send them the app link and ask them to sign up with " + invite.email);
    }
  };

  if (!currentTeam || !canInvite) {
    return <p className="text-muted-foreground">Only team admins can manage staff for this team.</p>;
  }

  const onInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address");
      return;
    }
    void run(async () => {
      const invite = await createInvite(currentTeam.id, trimmed, inviteRole);
      setEmail("");
      await copyInvite(invite);
    });
  };

  // Only admins may invite another admin; RLS enforces it too.
  const invitableRoles = isOwner ? ROLES : ROLES.filter((r) => r !== "owner");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-bold">{currentTeam.name} staff</h1>
      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      <Card className="gap-0 py-0">
        <CardContent className="space-y-3 p-4">
          <h2 className="font-semibold">Invite someone</h2>
          <form onSubmit={onInvite} className="flex flex-wrap gap-2">
            <Input
              type="email"
              placeholder="coach@school.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-w-48 flex-1"
              aria-label="Email"
            />
            <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as TeamRole)}>
              <SelectTrigger className="w-44" aria-label="Role">
                <SelectValue>{ROLE_LABEL[inviteRole]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {invitableRoles.map((r) => (
                  <SelectItem key={r} value={r}>
                    <span className="flex flex-col">
                      {ROLE_LABEL[r]}
                      <span className="text-xs text-muted-foreground">{ROLE_HINT[r]}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="submit">Invite &amp; copy message</Button>
          </form>
          <p className="text-xs text-muted-foreground">
            Send them the copied message. They sign up with that email and accept the invite. Invites expire after 14 days.
          </p>

          {invites.length > 0 && (
            <ul className="divide-y divide-border border-t border-border text-sm">
              {invites.map((i) => (
                <li key={i.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate">{i.email}</span>
                  <Badge variant="secondary">{ROLE_LABEL[i.role]}</Badge>
                  <Button variant="ghost" size="sm" onClick={() => void copyInvite(i)}>
                    <Copy /> {copied === i.id ? "Copied" : "Copy"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => void run(() => revokeInvite(i.id))}
                    aria-label={`Revoke invite for ${i.email}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="gap-0 py-0">
        <CardContent className="p-4">
          <h2 className="mb-2 font-semibold">Members</h2>
          <ul className="divide-y divide-border text-sm">
            {staff.map((m) => {
              // Owners manage others; nobody edits their own row here (avoids locking a team out).
              const editable = (isOwner || isAdmin) && m.user_id !== user?.id;
              return (
                <li key={m.user_id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate">{m.email}</span>
                  {editable ? (
                    <>
                      <Select
                        value={m.role}
                        onValueChange={(v) => void run(() => updateMemberRole(currentTeam.id, m.user_id, v as TeamRole))}
                      >
                        <SelectTrigger className="w-36" aria-label={`Role for ${m.email}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map((r) => (
                            <SelectItem key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          if (window.confirm(`Remove ${m.email} from ${currentTeam.name}?`)) {
                            void run(() => removeTeamMember(currentTeam.id, m.user_id));
                          }
                        }}
                        aria-label={`Remove ${m.email}`}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <Badge variant="secondary">{ROLE_LABEL[m.role]}</Badge>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
