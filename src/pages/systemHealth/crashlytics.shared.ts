import type { CrashFilters } from "../../service/crashlytics.service";
export function crashSearch(query: CrashFilters) {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (value && key !== "pageToken") p.set(key, value);
  return p.toString();
}
export function defaultCrashFilters(): CrashFilters {
  const now = new Date();
  return {
    profile: "customer",
    platform: "android",
    since: new Date(now.getTime() - 7 * 86400_000).toISOString(),
    until: now.toISOString(),
  };
}
export function readCrashFilters(
  params: URLSearchParams,
  defaults = defaultCrashFilters(),
): CrashFilters {
  const since = params.get("since"),
    until = params.get("until");
  const type = params.get("type"),
    state = params.get("state");
  return {
    ...defaults,
    profile: params.get("profile") === "driver" ? "driver" : "customer",
    platform: params.get("platform") === "ios" ? "ios" : "android",
    since: since && Number.isFinite(Date.parse(since)) ? since : defaults.since,
    until: until && Number.isFinite(Date.parse(until)) ? until : defaults.until,
    version: params.get("version") || undefined,
    type:
      type && ["FATAL", "NON_FATAL", "ANR"].includes(type)
        ? (type as CrashFilters["type"])
        : undefined,
    state:
      state && ["OPEN", "CLOSED", "MUTED"].includes(state)
        ? (state as CrashFilters["state"])
        : undefined,
  };
}
