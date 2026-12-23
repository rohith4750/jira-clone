import {
  createApi,
  fetchBaseQuery,
  retry,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";

const rawBaseQuery = fetchBaseQuery({ baseUrl: "/api", timeout: 30_000 });

/** Full page load, so the next user starts with an empty store. */
export function redirectToLogin() {
  const { pathname, search } = window.location;
  if (["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname)) return;
  window.location.replace(`/login?next=${encodeURIComponent(pathname + search)}`);
}

const sessionBaseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  const url = typeof args === "string" ? args : args.url;
  // A 401 from /auth/* means "not signed in" or "wrong password", not an expired session.
  if (result.error?.status === 401 && !url.startsWith("/auth/")) redirectToLogin();
  return result;
};

function isTransient(error: unknown): boolean {
  const status = (error as FetchBaseQueryError | undefined)?.status;
  return (
    status === "FETCH_ERROR" ||
    status === "TIMEOUT_ERROR" ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

/** Reads retry twice on a transient failure. Writes never do: a timed-out POST may have landed. */
const baseQuery = retry(sessionBaseQuery, {
  retryCondition: (error, _args, { attempt, baseQueryApi }) =>
    baseQueryApi.type === "query" && attempt <= 2 && isTransient(error),
});

export const TAG_TYPES = [
  "Me",
  "Notification",
  "Page",
  "Project",
  "Reaction",
  "Release",
  "Repo",
  "SavedSearch",
  "Sprint",
  "Ticket",
  "User",
  "Watch",
  "Worklog",
] as const;

/**
 * The one RTK Query API. Each domain injects its endpoints from `services/`.
 *
 * A query provides a tag for every kind of record its response contains, so a
 * save only names what it changed and every affected screen refreshes. Only
 * queries on screen refetch; unused ones are dropped from the cache.
 */
export const baseApi = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: TAG_TYPES,
  keepUnusedDataFor: 60,
  // Teammates change data too: show the cache at once, but refresh it when a
  // screen opens on data older than this.
  refetchOnMountOrArgChange: 10,
  refetchOnReconnect: true,
  refetchOnFocus: true,
  endpoints: () => ({}),
});
