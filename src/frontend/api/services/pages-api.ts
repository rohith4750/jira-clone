import { baseApi } from "@/frontend/api/base-api";
import type { DocsHomeDTO, PageContent, PageDTO, PageListItem } from "@/shared/types/api";

export interface SavePageInput {
  id: string;
  projectKey: string;
  /** The version this edit is based on */
  version: number;
  title?: string;
  content?: PageContent;
}

const LIST = { type: "Page", id: "LIST" } as const;

export const pagesApi = baseApi.injectEndpoints({
  // Hot reload runs this file again; without this, edits to an endpoint are ignored.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (build) => ({
    /** The latest pages of all projects, or the ones that contain `q` */
    getDocsHome: build.query<DocsHomeDTO, string>({
      query: (q) => ({ url: "/pages", params: q ? { q } : undefined }),
      providesTags: [LIST],
    }),
    getPages: build.query<PageListItem[], string>({
      query: (projectKey) => `/projects/${projectKey}/pages`,
      transformResponse: (r: { pages: PageListItem[] }) => r.pages,
      providesTags: [LIST],
    }),
    searchPages: build.query<PageListItem[], { projectKey: string; q: string }>({
      query: ({ projectKey, q }) => ({ url: `/projects/${projectKey}/pages`, params: { q } }),
      transformResponse: (r: { pages: PageListItem[] }) => r.pages,
      providesTags: [LIST],
    }),
    getPage: build.query<PageDTO, string>({
      query: (id) => `/pages/${id}`,
      transformResponse: (r: { page: PageDTO }) => r.page,
      providesTags: (_r, _e, id) => [{ type: "Page", id }],
    }),
    createPage: build.mutation<PageListItem, { projectKey: string; parentId: string | null }>({
      query: ({ projectKey, parentId }) => ({ url: `/projects/${projectKey}/pages`, method: "POST", body: { parentId } }),
      transformResponse: (r: { page: PageListItem }) => r.page,
      invalidatesTags: [LIST],
    }),
    /** Runs while someone types, so it updates the cache itself and refetches nothing. */
    savePage: build.mutation<Pick<PageDTO, "version" | "editedAt" | "updatedBy">, SavePageInput>({
      query: ({ id, version, title, content }) => ({
        url: `/pages/${id}`,
        method: "PATCH",
        body: { version, title, content },
      }),
      transformResponse: (r: { page: Pick<PageDTO, "version" | "editedAt" | "updatedBy"> }) => r.page,
      onQueryStarted: async ({ id, projectKey, title, content }, { dispatch, queryFulfilled }) => {
        const saved = await queryFulfilled.then(({ data }) => data, () => null);
        if (!saved) return;
        dispatch(
          pagesApi.util.updateQueryData("getPage", id, (draft) => {
            Object.assign(draft, saved);
            if (title !== undefined) draft.title = title;
            if (content !== undefined) draft.content = content;
          })
        );
        if (title === undefined) return;
        dispatch(
          pagesApi.util.updateQueryData("getPages", projectKey, (draft) => {
            const page = draft.find((p) => p.id === id);
            if (page) page.title = title;
          })
        );
      },
    }),
    movePage: build.mutation<unknown, { id: string; parentId: string | null }>({
      query: ({ id, parentId }) => ({ url: `/pages/${id}`, method: "PUT", body: { parentId } }),
      invalidatesTags: [LIST],
    }),
    deletePage: build.mutation<unknown, string>({
      query: (id) => ({ url: `/pages/${id}`, method: "DELETE" }),
      invalidatesTags: [LIST],
    }),
  }),
});

export const {
  useGetDocsHomeQuery,
  useGetPagesQuery,
  useSearchPagesQuery,
  useGetPageQuery,
  useCreatePageMutation,
  useMovePageMutation,
  useDeletePageMutation,
} = pagesApi;
