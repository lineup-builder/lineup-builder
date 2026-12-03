import { useEffect, useRef } from "react";
import { useAuthContext } from "./components/auth/AuthProvider.tsx";
import { LoginPage } from "./components/auth/LoginPage.tsx";
import { TeamProvider } from "./components/TeamProvider.tsx";
import { ThemeProvider } from "./components/ThemeProvider.tsx";
import { TooltipProvider } from "./components/ui/tooltip.tsx";
import { AppShell } from "./components/layout/AppShell.tsx";
import { useHashRoute } from "./hooks/useHashRoute.ts";
import { resetTeams, useTeam } from "./hooks/useTeam.ts";
import { useTeamStore } from "./store/useTeamStore.ts";
import { LineupView } from "./features/lineup/LineupView.tsx";
import { AthletesView } from "./features/athletes/AthletesView.tsx";
import { MeetsView } from "./features/meets/MeetsView.tsx";
import { StaffView } from "./features/staff/StaffView.tsx";
import { PendingInvites } from "./features/staff/PendingInvites.tsx";
import { CreateTeamButton } from "./components/dialogs/CreateTeamDialog.tsx";

function Spinner({ label }: { label: string }) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-4 text-muted-foreground">
      <div className="size-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent" />
      {label}
    </div>
  );
}

function TeamContent() {
  const route = useHashRoute();
  const { currentTeam, loading: teamsLoading, error: teamsError } = useTeam();
  const loading = useTeamStore((s) => s.loading);
  const error = useTeamStore((s) => s.error);
  const loadedTeam = useTeamStore((s) => s.teamId);

  let content;
  if (teamsLoading) content = <Spinner label="Loading teams…" />;
  else if (teamsError) content = <p className="text-destructive">Could not load teams: {teamsError.message}</p>;
  else if (!currentTeam)
    content = (
      <div className="mx-auto max-w-md space-y-4 py-16 text-center">
        <h1 className="text-xl font-bold">You're not on a team yet</h1>
        <p className="text-muted-foreground">
          Create a team and invite your staff, or ask a team admin to invite this email and accept the
          invite above.
        </p>
        <CreateTeamButton />
      </div>
    );
  else if (loading || loadedTeam !== currentTeam.id) content = <Spinner label={`Loading ${currentTeam.name}…`} />;
  else if (route.view === "athletes") content = <AthletesView athleteId={route.athleteId} />;
  else if (route.view === "meets") content = <MeetsView competitionId={route.competitionId} season={route.season} />;
  else if (route.view === "staff") content = <StaffView />;
  else content = <LineupView />;

  return (
    <AppShell route={route}>
      <PendingInvites />
      {error && !loading && (
        <p className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
      )}
      {content}
    </AppShell>
  );
}

function App() {
  const { user, loading } = useAuthContext();

  // A different user (or sign-out) must not see the previous user's teams, role or data.
  const userId = user?.id ?? null;
  const previousUserId = useRef(userId);
  useEffect(() => {
    if (previousUserId.current && previousUserId.current !== userId) {
      useTeamStore.getState().reset();
      resetTeams();
    }
    previousUserId.current = userId;
  }, [userId]);

  return (
    <ThemeProvider defaultTheme="system" storageKey="lineup-theme">
      {loading ? (
        <div className="min-h-screen bg-background">
          <Spinner label="Loading…" />
        </div>
      ) : !user ? (
        <LoginPage />
      ) : (
        <TooltipProvider>
          <TeamProvider>
            <TeamContent />
          </TeamProvider>
        </TooltipProvider>
      )}
    </ThemeProvider>
  );
}

export default App;
