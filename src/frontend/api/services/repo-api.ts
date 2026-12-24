import { baseApi } from "@/frontend/api/base-api";
import type { BranchesDTO, CommitDTO, CommitItem, CompareDTO, PullAction, PullDTO, PullItem, RepoContents, RepoDTO, RepoListDTO, RepoPerson, TicketMove } from "@/shared/types/repo";

interface ListPage<T> {
  items: T[];
  hasMore: boolean;
}

export const repoApi = baseApi.injectEndpoints({
  // Hot reload runs this file again; without this, edits to an endpoint are ignored.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (build) => ({
    getRepos: build.query<RepoListDTO, void>({ query: () => "/repos", providesTags: ["Repo", "Project"] }),
    createRepo: build.mutation<{ name: string }, { projectKey: string; name: string; description: string; isPrivate: boolean }>({
      query: (body) => ({ url: "/repos", method: "POST", body }),
      invalidatesTags: ["Repo", "Project"],
    }),
    getRepo: build.query<RepoDTO, string>({ query: (key) => `/repos/${key}`, providesTags: ["Repo", "Project"] }),
    getBranches: build.query<BranchesDTO, string>({ query: (key) => `/repos/${key}/branches`, providesTags: ["Repo"] }),
    createBranch: build.mutation<{ name: string }, { key: string; name: string; from: string }>({
      query: ({ key, ...body }) => ({ url: `/repos/${key}/branches`, method: "POST", body }),
      invalidatesTags: ["Repo"],
    }),
    getRepoContents: build.query<RepoContents, { key: string; ref: string; path: string }>({
      query: ({ key, ...params }) => ({ url: `/repos/${key}/contents`, params }),
      providesTags: ["Repo"],
    }),
    getCommits: build.query<ListPage<CommitItem>, { key: string; ref: string; page: number }>({
      query: ({ key, ...params }) => ({ url: `/repos/${key}/commits`, params }),
      providesTags: ["Repo"],
    }),
    getCommit: build.query<CommitDTO, { key: string; sha: string }>({
      query: ({ key, sha }) => `/repos/${key}/commits/${sha}`,
      keepUnusedDataFor: 600,
    }),
    getPulls: build.query<ListPage<PullItem>, { key: string; state: "open" | "closed"; page: number }>({
      query: ({ key, ...params }) => ({ url: `/repos/${key}/pulls`, params }),
      providesTags: ["Repo"],
    }),
    getComparison: build.query<CompareDTO, { key: string; from: string; to: string }>({
      query: ({ key, ...params }) => ({ url: `/repos/${key}/compare`, params }),
      providesTags: ["Repo"],
    }),
    getPossibleReviewers: build.query<RepoPerson[], string>({ query: (key) => `/repos/${key}/reviewers`, providesTags: ["User", "Project"] }),
    createPull: build.mutation<
      { number: number; warning: string | null },
      { key: string; title: string; description: string; from: string; to: string; reviewerIds: string[] }
    >({
      query: ({ key, ...body }) => ({ url: `/repos/${key}/pulls`, method: "POST", body }),
      // Tickets named in it get a link to it
      invalidatesTags: ["Repo", "Ticket"],
    }),
    getPull: build.query<PullDTO, { key: string; number: string }>({
      query: ({ key, number }) => `/repos/${key}/pulls/${number}`,
      providesTags: ["Repo"],
    }),
    actOnPull: build.mutation<{ moves: TicketMove[] }, { key: string; number: number } & PullAction>({
      query: ({ key, number, ...body }) => ({ url: `/repos/${key}/pulls/${number}`, method: "POST", body }),
      // A merge can move tickets
      invalidatesTags: (_r, _e, { action }) => (action === "merge" ? ["Repo", "Ticket", "Sprint"] : ["Repo"]),
    }),
  }),
});

export const {
  useGetReposQuery,
  useCreateRepoMutation,
  useGetRepoQuery,
  useGetBranchesQuery,
  useCreateBranchMutation,
  useGetRepoContentsQuery,
  useGetCommitsQuery,
  useGetCommitQuery,
  useGetPullsQuery,
  useGetPullQuery,
  useGetComparisonQuery,
  useGetPossibleReviewersQuery,
  useCreatePullMutation,
  useActOnPullMutation,
} = repoApi;
