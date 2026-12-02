import type { ReactNode } from "react";
import { CalendarDays, LayoutGrid, LogOut, Users } from "lucide-react";
import { TeamSwitcher } from "@/components/TeamSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuthContext } from "@/components/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { hrefFor, type Route } from "@/hooks/useHashRoute";
import { cn } from "@/lib/utils/cn";

const NAV = [
  { view: "lineup", label: "Lineup", icon: LayoutGrid },
  { view: "athletes", label: "Athletes", icon: Users },
  { view: "meets", label: "Meets", icon: CalendarDays },
] as const;

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { signOut, user } = useAuthContext();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b print:hidden border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
          <span className="hidden font-bold text-primary sm:inline">Lineup Builder</span>
          <TeamSwitcher />
          <nav className="ml-2 hidden gap-1 md:flex" aria-label="Main">
            {NAV.map(({ view, label, icon: Icon }) => (
              <a
                key={view}
                href={hrefFor({ view })}
                aria-current={route.view === view ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  route.view === view
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {user?.email && (
              <span className="hidden text-sm text-muted-foreground lg:inline">{user.email}</span>
            )}
            <ThemeToggle />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={() => void signOut()} aria-label="Sign out">
                  <LogOut className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Sign out</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-4 md:pb-8">{children}</main>

      {/* Bottom navigation on phones */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-border bg-background md:hidden print:hidden"
        aria-label="Main"
      >
        {NAV.map(({ view, label, icon: Icon }) => (
          <a
            key={view}
            href={hrefFor({ view })}
            aria-current={route.view === view ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-1 py-2 text-xs font-medium",
              route.view === view ? "text-primary" : "text-muted-foreground"
            )}
          >
            <Icon className="size-5" />
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}
