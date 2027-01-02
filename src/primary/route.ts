import type { Route } from "../lib/router";

export type PrimaryRoute = "today" | "words" | "learn" | "book" | "treasure" | "parent" | "me" | "about";
export type AtlasRoute = Extract<Route, { page: "atlas" }>;

export function parsePrimaryHash(hash: string): { route: PrimaryRoute; page?: string; word?: string; atlas?: AtlasRoute } {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  const seg = path.split("/").filter(Boolean)[0];
  const params = new URLSearchParams(query);
  const page = params.get("p") || undefined;
  const word = params.get("w") || undefined;
  if (seg === "today") return { route: "today", word };
  if (seg === "book") return { route: "book", page };
  if (seg === "learn") return { route: "learn" };
  if (seg === "words") {
    return {
      route: "words",
      word,
      atlas: {
        page: "atlas",
        level: params.get("level") || undefined,
        view: params.get("view") || undefined,
        q: params.get("q") || undefined,
      },
    };
  }
  if (seg === "treasure") return { route: "treasure", page };
  if (seg === "parent" || seg === "practice") return { route: "parent", page };
  if (seg === "about") return { route: "about" };
  if (seg === "me") return { route: "me", page };
  if (!seg && page) return { route: "book", page };
  return { route: "today", word };
}

export function buildPrimaryHash(route: PrimaryRoute, page?: string): string {
  const base = route === "parent" ? "#/practice" : route === "today" ? "#/" : `#/${route}`;
  return route === "book" && page ? `${base}?p=${encodeURIComponent(page)}` : base;
}
