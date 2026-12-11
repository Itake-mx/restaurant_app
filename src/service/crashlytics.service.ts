import axiosClient from "./api/axiosClient";
import type { ApiResponse } from "../data/models/api/api.types";
export type CrashState = "OPEN" | "CLOSED" | "MUTED";
export interface CrashScope {
  profile: "customer" | "driver";
  platform: "android" | "ios";
}
export interface CrashFilters extends CrashScope {
  since: string;
  until: string;
  version?: string;
  type?: "FATAL" | "NON_FATAL" | "ANR";
  state?: CrashState;
  pageToken?: string;
}
export interface CrashApp {
  platform: "android" | "ios";
  appId: string;
  displayName: string;
}
export interface CrashIssue {
  id: string;
  title: string;
  subtitle: string;
  errorType: string;
  state: CrashState | "STATE_UNSPECIFIED";
  firstSeenTime: string | null;
  lastSeenTime: string | null;
  firstSeenVersion: string | null;
  lastSeenVersion: string | null;
  eventsCount?: string | null;
  impactedUsersCount?: string | null;
}
export interface CrashEvent {
  id: string;
  eventTime: string | null;
  platform: string;
  version: string;
  device: string;
  operatingSystem: string;
}
export interface CrashFrame {
  symbol: string;
  file: string;
  line: number | null;
  library: string;
}
export interface CrashEventDetail extends CrashEvent {
  issue: CrashIssue | null;
  exceptions: { title: string; message: string; frames: CrashFrame[] }[];
  errors: { title: string; frames: CrashFrame[] }[];
  threads: { name: string; blamed: boolean; frames: CrashFrame[] }[];
  logs: { message: string; time: string | null }[];
}
export interface CrashPage<T> {
  items: T[];
  nextPageToken: string | null;
  total?: number | null;
}
export interface CrashNote {
  id: string;
  body: string;
  author: string;
  createdAt: string | null;
}
const base = "/admin/system-health/crashlytics";
const scope = (value: CrashScope) => ({
  profile: value.profile,
  platform: value.platform,
});
const filters = (value: CrashFilters) => ({
  ...scope(value),
  since: value.since,
  until: value.until,
  version: value.version || undefined,
  type: value.type || undefined,
  state: value.state || undefined,
  pageToken: value.pageToken || undefined,
});
async function get<T>(path: string, params: object, signal?: AbortSignal) {
  return (
    await axiosClient.get<unknown, ApiResponse<T>>(`${base}${path}`, {
      params,
      signal,
    })
  ).data;
}
export const crashlyticsService = {
  apps: (profile: CrashScope["profile"], signal?: AbortSignal) =>
    get<CrashApp[]>("/apps", { profile }, signal),
  issues: (query: CrashFilters, signal?: AbortSignal) =>
    get<CrashPage<CrashIssue>>("/issues", filters(query), signal),
  detail: (id: string, query: CrashFilters, signal?: AbortSignal) =>
    get<{
      issue: CrashIssue;
      events: CrashEvent[];
      nextPageToken: string | null;
    }>(`/issues/${encodeURIComponent(id)}`, filters(query), signal),
  event: (id: string, query: CrashScope, signal?: AbortSignal) =>
    get<CrashEventDetail>(
      `/events/${encodeURIComponent(id)}`,
      scope(query),
      signal,
    ),
  notes: (
    id: string,
    query: CrashScope,
    signal?: AbortSignal,
    pageToken?: string,
  ) =>
    get<CrashPage<CrashNote>>(
      `/issues/${encodeURIComponent(id)}/notes`,
      { ...scope(query), pageToken },
      signal,
    ),
  async state(id: string, query: CrashScope, state: CrashState) {
    return (
      await axiosClient.patch<unknown, ApiResponse<CrashIssue>>(
        `${base}/issues/${encodeURIComponent(id)}/state`,
        { state },
        { params: scope(query) },
      )
    ).data;
  },
  async addNote(id: string, query: CrashScope, body: string) {
    return (
      await axiosClient.post<unknown, ApiResponse<{ status: "created" }>>(
        `${base}/issues/${encodeURIComponent(id)}/notes`,
        { body: body.trim() },
        { params: scope(query) },
      )
    ).data;
  },
};
