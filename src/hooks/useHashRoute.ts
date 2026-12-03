import { useEffect, useState } from "react";

export type Route =
  | { view: "lineup" }
  | { view: "athletes"; athleteId?: string }
  | { view: "meets"; competitionId?: string; season?: number }
  | { view: "staff" };

export function parseHash(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [view, id] = path.split("/");
  if (view === "athletes") return { view: "athletes", athleteId: id || undefined };
  if (view === "meets") {
    const season = Number(new URLSearchParams(query).get("season")) || undefined;
    return { view: "meets", competitionId: id || undefined, season };
  }
  if (view === "staff") return { view: "staff" };
  return { view: "lineup" };
}

export function hrefFor(route: Route): string {
  switch (route.view) {
    case "athletes":
      return route.athleteId ? `#/athletes/${route.athleteId}` : "#/athletes";
    case "meets":
      if (route.competitionId) return `#/meets/${route.competitionId}`;
      return route.season ? `#/meets?season=${route.season}` : "#/meets";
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
