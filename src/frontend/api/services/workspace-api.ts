import type { UserRole } from "@prisma/client";
import { baseApi } from "@/frontend/api/base-api";
import { authApi } from "@/frontend/api/services/auth-api";
import type { SafeUser } from "@/shared/types";
import type {
  DashboardData,
  EmailItem,
  NotificationItem,
  PublicForm,
  ReportData,
  SavedSearchDTO,
  SearchFilters,
} from "@/shared/types/api";

interface Inbox {
  notifications: NotificationItem[];
  emails: EmailItem[];
  unreadCount: number;
}

interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  title: string;
  department: string;
  projectIds: string[];
}

/** Puts the unread count the server just returned on the sidebar badge. */
const setUnreadCount = (unreadCount: number) =>
  authApi.util.updateQueryData("getMe", undefined, (draft) => {
    draft.unreadCount = unreadCount;
  });

export const workspaceApi = baseApi.injectEndpoints({
  // Hot reload runs this file again; without this, edits to an endpoint are ignored.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (build) => ({
    getUsers: build.query<SafeUser[], void>({
      query: () => "/users",
      transformResponse: (r: { users?: SafeUser[] }) => r.users ?? [],
      providesTags: ["User"],
    }),
    createUser: build.mutation<SafeUser, CreateUserInput>({
      query: (body) => ({ url: "/users", method: "POST", body }),
      transformResponse: (r: { user: SafeUser }) => r.user,
      invalidatesTags: ["User", "Project"],
    }),
    updateUser: build.mutation<unknown, { id: string } & Partial<Omit<CreateUserInput, "password">> & { isActive?: boolean }>({
      query: ({ id, ...body }) => ({ url: `/users/${id}`, method: "PATCH", body }),
      invalidatesTags: ["User", "Me", "Project"],
    }),
    deleteUser: build.mutation<unknown, string>({
      query: (id) => ({ url: `/users/${id}`, method: "DELETE" }),
      invalidatesTags: ["User", "Ticket"],
    }),

    getInbox: build.query<Inbox, { unreadOnly: boolean }>({
      query: ({ unreadOnly }) => ({ url: "/notifications", params: unreadOnly ? { unread: true } : undefined }),
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        await queryFulfilled.then(
          ({ data }) => dispatch(setUnreadCount(data.unreadCount ?? 0)),
          () => undefined
        );
      },
      providesTags: ["Notification"],
    }),
    markNotificationsRead: build.mutation<{ unreadCount: number }, { id: string } | { markAll: true }>({
      query: (body) => ({ url: "/notifications", method: "PATCH", body }),
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        await queryFulfilled.then(
          ({ data }) => dispatch(setUnreadCount(data.unreadCount)),
          () => undefined
        );
      },
      invalidatesTags: ["Notification"],
    }),

    getSavedSearches: build.query<SavedSearchDTO[], void>({
      query: () => "/saved-searches",
      transformResponse: (r: { savedSearches: SavedSearchDTO[] }) => r.savedSearches,
      providesTags: ["SavedSearch"],
    }),
    createSavedSearch: build.mutation<unknown, { name: string; filters: SearchFilters }>({
      query: (body) => ({ url: "/saved-searches", method: "POST", body }),
      invalidatesTags: ["SavedSearch"],
    }),
    deleteSavedSearch: build.mutation<unknown, string>({
      query: (id) => ({ url: "/saved-searches", method: "DELETE", params: { id } }),
      invalidatesTags: ["SavedSearch"],
    }),

    getDashboard: build.query<DashboardData, void>({
      query: () => "/dashboard",
      providesTags: ["Ticket", "Project", "Sprint", "Notification", "Worklog"],
    }),
    getReports: build.query<ReportData, { projectKey?: string; sprintId?: string }>({
      query: ({ projectKey, sprintId }) => ({
        url: "/reports",
        params: { ...(projectKey && { projectKey }), ...(sprintId && { sprintId }) },
      }),
      providesTags: ["Ticket", "Project", "Sprint", "Worklog"],
    }),

    getPublicForm: build.query<PublicForm, string>({
      query: (slug) => `/forms/public/${slug}`,
      transformResponse: (r: { form: PublicForm }) => r.form,
    }),
    submitPublicForm: build.mutation<{ ticketKey: string }, { slug: string } & Record<string, unknown>>({
      query: ({ slug, ...body }) => ({ url: `/forms/public/${slug}`, method: "POST", body }),
      invalidatesTags: ["Ticket", "Project"],
    }),
  }),
});

export const {
  useGetUsersQuery,
  useUpdateUserMutation,
  useGetInboxQuery,
  useMarkNotificationsReadMutation,
  useGetSavedSearchesQuery,
  useCreateSavedSearchMutation,
  useDeleteSavedSearchMutation,
  useGetDashboardQuery,
  useGetReportsQuery,
  useGetPublicFormQuery,
} = workspaceApi;
