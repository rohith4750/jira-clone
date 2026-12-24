import type { TicketPriority, TicketType } from "@prisma/client";
import { baseApi } from "@/frontend/api/base-api";
import type { TicketCardDTO, TicketDetailDTO } from "@/shared/types";
import type { ReactionItem, WorkLogItem } from "@/shared/types/api";

export interface TicketFilters {
  projectKey?: string;
  q?: string;
  type?: string;
  priority?: string;
  assigneeId?: string;
  blocked?: boolean;
  mine?: boolean;
  open?: boolean;
  unassigned?: boolean;
  includeSubtasks?: boolean;
  /** First and last due date, as yyyy-MM-dd */
  dueFrom?: string;
  dueTo?: string;
  limit?: number;
}

export interface CreateTicketInput {
  projectId: string;
  title: string;
  type: TicketType;
  priority: TicketPriority;
  description?: string;
  statusId?: string;
  sprintId?: string | null;
  epicId?: string | null;
  parentId?: string;
  releaseId?: string | null;
  assigneeIds?: string[];
  labelIds?: string[];
  storyPoints?: number | null;
  originalEstimateMins?: number | null;
  customFields?: Record<string, string>;
  dueDate?: string | null;
}

interface UpdateTicketArg {
  key: string;
  patch: Record<string, unknown>;
  /** Changes to show on a project's board, backlog and list before the save returns. */
  optimistic?: { projectKey: string; changes: Partial<TicketCardDTO> };
}

interface WatchState {
  watching: boolean;
  watchers: Array<{ userId: string; name: string }>;
}

/** Everything in one project, subtasks too, as its List page shows it */
export const projectListFilters = (projectKey: string): TicketFilters => ({ projectKey, includeSubtasks: true, limit: 500 });

/** Drops empty filters, so equal searches share one URL and one cache entry. */
function toParams(filters: TicketFilters): Record<string, string> {
  return Object.fromEntries(
    Object.entries(filters)
      .filter(([, value]) => value !== undefined && value !== "" && value !== false)
      .map(([name, value]) => [name, String(value)])
  );
}

export const ticketsApi = baseApi.injectEndpoints({
  // Hot reload runs this file again; without this, edits to an endpoint are ignored.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (build) => ({
    getTickets: build.query<TicketCardDTO[], TicketFilters>({
      query: (filters) => ({ url: "/tickets", params: toParams(filters) }),
      transformResponse: (r: { tickets?: TicketCardDTO[] }) => r.tickets ?? [],
      providesTags: ["Ticket", "Project", "Sprint", "Release", "User"],
    }),
    getTicket: build.query<TicketDetailDTO, string>({
      query: (key) => `/tickets/${key}`,
      transformResponse: (r: { ticket: TicketDetailDTO }) => r.ticket,
      providesTags: (_r, _e, key) => [{ type: "Ticket", id: key }, "Project", "Sprint", "Release", "User"],
    }),
    createTicket: build.mutation<TicketCardDTO, CreateTicketInput>({
      query: (body) => ({ url: "/tickets", method: "POST", body }),
      transformResponse: (r: { ticket: TicketCardDTO }) => r.ticket,
      // Shows the new card at once; the refetch then puts it in its ranked place.
      onQueryStarted: async (_arg, { dispatch, queryFulfilled }) => {
        const created = await queryFulfilled.then(({ data }) => data, () => null);
        const projectKey = created?.project?.key;
        if (!created || !projectKey || created.type === "SUBTASK") return;
        dispatch(
          ticketsApi.util.updateQueryData("getTickets", { projectKey }, (draft) => {
            if (!draft.some((t) => t.id === created.id)) draft.push(created);
          })
        );
      },
      invalidatesTags: ["Ticket"],
    }),
    updateTicket: build.mutation<TicketCardDTO, UpdateTicketArg>({
      query: ({ key, patch }) => ({ url: `/tickets/${key}`, method: "PATCH", body: patch }),
      transformResponse: (r: { ticket: TicketCardDTO }) => r.ticket,
      // The new values show at once and are rolled back if the save fails.
      onQueryStarted: async ({ key, patch, optimistic }, { dispatch, queryFulfilled }) => {
        const { assigneeIds: _assigneeIds, labelIds: _labelIds, customFields: _customFields, transitionComment: _comment, ...fields } = patch;
        const undos = [
          dispatch(
            ticketsApi.util.updateQueryData("getTicket", key, (draft) => {
              Object.assign(draft, fields);
            })
          ),
        ];
        if (optimistic) {
          for (const filters of [{ projectKey: optimistic.projectKey }, projectListFilters(optimistic.projectKey)]) {
            undos.push(
              dispatch(
                ticketsApi.util.updateQueryData("getTickets", filters, (draft) => {
                  const ticket = draft.find((t) => t.key === key);
                  if (ticket) Object.assign(ticket, optimistic.changes);
                })
              )
            );
          }
        }
        try {
          const { data } = await queryFulfilled;
          dispatch(
            ticketsApi.util.updateQueryData("getTicket", key, (draft) => {
              draft.status = data.status;
              draft.assignee = data.assignee;
              draft.assignees = data.assignees;
              draft.labels = data.labels;
            })
          );
        } catch {
          for (const undo of undos) undo.undo();
        }
      },
      invalidatesTags: ["Ticket"],
    }),
    deleteTicket: build.mutation<unknown, string>({
      query: (key) => ({ url: `/tickets/${key}`, method: "DELETE" }),
      invalidatesTags: ["Ticket"],
    }),
    bulkUpdateTickets: build.mutation<{ count: number }, { ticketIds: string[] } & Record<string, unknown>>({
      query: (body) => ({ url: "/tickets/bulk-update", method: "POST", body }),
      invalidatesTags: ["Ticket"],
    }),
    /** `ids` in their new order. */
    rankTickets: build.mutation<unknown, { projectKey: string; ids: string[] }>({
      query: ({ ids }) => ({
        url: "/tickets/bulk-rank",
        method: "PATCH",
        body: { updates: ids.map((id, i) => ({ id, rank: i + 1 })) },
      }),
      onQueryStarted: async ({ projectKey, ids }, { dispatch, queryFulfilled }) => {
        const undo = dispatch(
          ticketsApi.util.updateQueryData("getTickets", { projectKey }, (draft) => {
            const ranks = new Map(ids.map((id, i) => [id, i + 1]));
            for (const ticket of draft) ticket.rank = ranks.get(ticket.id) ?? ticket.rank;
            draft.sort((a, b) => a.rank - b.rank);
          })
        );
        queryFulfilled.catch(undo.undo);
      },
      invalidatesTags: ["Ticket"],
    }),

    addLink: build.mutation<unknown, { key: string; targetTicketKey: string; type: string }>({
      query: ({ key, ...body }) => ({ url: `/tickets/${key}/links`, method: "POST", body }),
      invalidatesTags: ["Ticket"],
    }),
    deleteLink: build.mutation<unknown, { key: string; id: string }>({
      query: ({ key, id }) => ({ url: `/tickets/${key}/links`, method: "DELETE", params: { id } }),
      invalidatesTags: ["Ticket"],
    }),
    addGithubLink: build.mutation<unknown, { key: string } & Record<string, unknown>>({
      query: ({ key, ...body }) => ({ url: `/tickets/${key}/github`, method: "POST", body }),
      invalidatesTags: ["Ticket"],
    }),
    addComment: build.mutation<unknown, { key: string; body: string }>({
      query: ({ key, body }) => ({ url: `/tickets/${key}/comments`, method: "POST", body: { body } }),
      invalidatesTags: ["Ticket"],
    }),
    addAttachment: build.mutation<unknown, { key: string; file: File }>({
      query: ({ key, file }) => {
        const body = new FormData();
        body.append("file", file);
        return { url: `/tickets/${key}/attachments`, method: "POST", body };
      },
      invalidatesTags: ["Ticket"],
    }),
    deleteAttachment: build.mutation<unknown, string>({
      query: (id) => ({ url: `/attachments/${id}`, method: "DELETE" }),
      invalidatesTags: ["Ticket"],
    }),

    getWatch: build.query<WatchState, string>({
      query: (key) => `/tickets/${key}/watch`,
      providesTags: (_r, _e, key) => [{ type: "Watch", id: key }],
    }),
    toggleWatch: build.mutation<WatchState, string>({
      query: (key) => ({ url: `/tickets/${key}/watch`, method: "POST" }),
      invalidatesTags: (_r, _e, key) => [{ type: "Watch", id: key }],
    }),
    getWorklogs: build.query<{ workLogs: WorkLogItem[]; totalMinutes: number }, string>({
      query: (key) => `/tickets/${key}/worklogs`,
      providesTags: (_r, _e, key) => [{ type: "Worklog", id: key }],
    }),
    addWorklog: build.mutation<unknown, { key: string; minutes: number; description: string }>({
      query: ({ key, ...body }) => ({ url: `/tickets/${key}/worklogs`, method: "POST", body }),
      // The ticket too: logging time adds a history entry.
      invalidatesTags: (_r, _e, { key }) => [
        { type: "Worklog", id: key },
        { type: "Ticket", id: key },
      ],
    }),
    deleteWorklog: build.mutation<unknown, { key: string; id: string }>({
      query: ({ key, id }) => ({ url: `/tickets/${key}/worklogs`, method: "DELETE", params: { id } }),
      invalidatesTags: (_r, _e, { key }) => [
        { type: "Worklog", id: key },
        { type: "Ticket", id: key },
      ],
    }),
    getReactions: build.query<ReactionItem[], string>({
      query: (key) => `/tickets/${key}/reactions`,
      transformResponse: (r: { reactions?: ReactionItem[] }) => r.reactions ?? [],
      providesTags: (_r, _e, key) => [{ type: "Reaction", id: key }],
    }),
    toggleReaction: build.mutation<unknown, { key: string; commentId: string; emoji: string }>({
      query: ({ key, ...body }) => ({ url: `/tickets/${key}/reactions`, method: "POST", body }),
      invalidatesTags: (_r, _e, { key }) => [{ type: "Reaction", id: key }],
    }),
  }),
});

export const {
  useGetTicketsQuery,
  useGetTicketQuery,
  useCreateTicketMutation,
  useUpdateTicketMutation,
  useDeleteTicketMutation,
  useBulkUpdateTicketsMutation,
  useRankTicketsMutation,
  useAddLinkMutation,
  useDeleteLinkMutation,
  useAddGithubLinkMutation,
  useAddCommentMutation,
  useAddAttachmentMutation,
  useDeleteAttachmentMutation,
  useGetWatchQuery,
  useToggleWatchMutation,
  useGetWorklogsQuery,
  useAddWorklogMutation,
  useDeleteWorklogMutation,
  useGetReactionsQuery,
  useToggleReactionMutation,
} = ticketsApi;
