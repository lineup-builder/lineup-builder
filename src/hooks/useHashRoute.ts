import { useEffect, useState } from "react";

export type Route =
  | { view: "lineup" }
  | { view: "athletes"; athleteId?: string }
  | { view: "meets"; competitionId?: string }
  | { view: "staff" };

export function parseHash(hash: string): Route {
  const [view, id] = hash.replace(/^#\/?/, "").split("/");
  if (view === "athletes") return { view: "athletes", athleteId: id || undefined };
  if (view === "meets") return { view: "meets", competitionId: id || undefined };
  if (view === "staff") return { view: "staff" };
  return { view: "lineup" };
}

export function hrefFor(route: Route): string {
  switch (route.view) {
    case "athletes":
      return route.athleteId ? `#/athletes/${route.athleteId}` : "#/athletes";
    case "meets":
      return route.competitionId ? `#/meets/${route.competitionId}` : "#/meets";
    case "staff":
      return "#/staff";
    default:
      return "#/lineup";
  }
}

/** Minimal hash router: views are bookmarkable and work with back/forward. */
export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
