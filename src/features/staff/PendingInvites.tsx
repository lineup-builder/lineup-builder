import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuthContext } from "@/components/auth/AuthProvider";
import { useTeam } from "@/hooks/useTeam";
import { acceptInvite, getMyPendingInvites } from "@/lib/api/invites";

type PendingInvite = Awaited<ReturnType<typeof getMyPendingInvites>>[number];

/** Invites addressed to the signed-in user's email, with an Accept button. */
export function PendingInvites() {
  const { refreshTeams, selectTeam } = useTeam();
  const userId = useAuthContext().user?.id;
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setInvites([]);
    setError(null);
    getMyPendingInvites()
      .then(setInvites)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load invites"));
  }, [userId]);

  const accept = async (inviteId: string) => {
    setError(null);
    try {
      const teamId = await acceptInvite(inviteId);
      setInvites((list) => list.filter((i) => i.id !== inviteId));
      await refreshTeams();
      selectTeam(teamId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept invite");
    }
  };

  if (invites.length === 0 && !error) return null;
  return (
    <div className="mb-4 space-y-2 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
      {error && <p className="text-destructive">{error}</p>}
      {invites.map((i) => (
        <div key={i.id} className="flex flex-wrap items-center gap-2">
          <span className="flex-1">
            You're invited to join <strong>{i.teams?.name ?? "a team"}</strong> as {i.role === "owner" ? "an admin" : `a ${i.role}`}.
          </span>
          <Button size="sm" onClick={() => void accept(i.id)}>
            Accept
          </Button>
        </div>
      ))}
    </div>
  );
}
