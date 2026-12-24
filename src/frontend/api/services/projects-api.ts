import { baseApi } from "@/frontend/api/base-api";
import type { ProjectSummaryDTO, SprintDTO } from "@/shared/types";
import type { EpicNode, ProjectDetailDTO, ReleaseWithTickets } from "@/shared/types/api";

type Body = Record<string, unknown>;
type ProjectBody = { projectKey: string } & Body;
type ProjectItem = { projectKey: string; id: string };

interface CompleteSprintInput {
  id: string;
  moveTo: "BACKLOG" | "NEXT_SPRINT" | "NEW_SPRINT";
  targetSprintId?: string;
  newSprintName?: string;
}

export const projectsApi = baseApi.injectEndpoints({
  // Hot reload runs this file again; without this, edits to an endpoint are ignored.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (build) => ({
    /** `compact` leaves out the ticket stats; the sidebar uses it. */
    getProjects: build.query<ProjectSummaryDTO[], { compact?: boolean }>({
      query: ({ compact }) => ({ url: "/projects", params: compact ? { compact: 1 } : undefined }),
      transformResponse: (r: { projects?: ProjectSummaryDTO[] }) => r.projects ?? [],
      providesTags: (_r, _e, { compact }) => (compact ? ["Project"] : ["Project", "Ticket", "Sprint"]),
    }),
    getProject: build.query<ProjectDetailDTO, string>({
      query: (projectKey) => `/projects/${projectKey}`,
      transformResponse: (r: { project: ProjectDetailDTO }) => r.project,
      providesTags: ["Project", "Sprint", "Release"],
    }),
    createProject: build.mutation<{ name: string }, Body>({
      query: (body) => ({ url: "/projects", method: "POST", body }),
      transformResponse: (r: { project: { name: string } }) => r.project,
      invalidatesTags: ["Project"],
    }),
    updateProject: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}`, method: "PATCH", body }),
      invalidatesTags: ["Project"],
    }),
    deleteProject: build.mutation<unknown, string>({
      query: (projectKey) => ({ url: `/projects/${projectKey}`, method: "DELETE" }),
      invalidatesTags: ["Project", "Ticket", "Sprint", "Release", "Page", "Repo", "Notification"],
    }),

    addStatus: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/statuses`, method: "POST", body }),
      invalidatesTags: ["Project"],
    }),
    updateStatus: build.mutation<unknown, ProjectItem & Body>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/statuses`, method: "PATCH", body }),
      invalidatesTags: ["Project"],
    }),
    reorderStatuses: build.mutation<unknown, { projectKey: string; orderedIds: string[] }>({
      query: ({ projectKey, orderedIds }) => ({
        url: `/projects/${projectKey}/statuses`,
        method: "PATCH",
        body: { orderedIds },
      }),
      onQueryStarted: async ({ projectKey, orderedIds }, { dispatch, queryFulfilled }) => {
        const undo = dispatch(
          projectsApi.util.updateQueryData("getProject", projectKey, (draft) => {
            draft.statuses.sort((a, b) => orderedIds.indexOf(a.id) - orderedIds.indexOf(b.id));
          })
        );
        queryFulfilled.catch(undo.undo);
      },
      invalidatesTags: ["Project"],
    }),
    // Its tickets move to `moveTo`, or else to the first status. Lists carrying them provide "Project".
    deleteStatus: build.mutation<unknown, ProjectItem & { moveTo?: string }>({
      query: ({ projectKey, id, moveTo }) => ({
        url: `/projects/${projectKey}/statuses`,
        method: "DELETE",
        params: { id, fallbackId: moveTo },
      }),
      invalidatesTags: ["Project"],
    }),
    addWorkflowRule: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/workflow-rules`, method: "POST", body }),
      invalidatesTags: ["Project"],
    }),
    deleteWorkflowRule: build.mutation<unknown, ProjectItem>({
      query: ({ projectKey, id }) => ({
        url: `/projects/${projectKey}/workflow-rules`,
        method: "DELETE",
        params: { id },
      }),
      invalidatesTags: ["Project"],
    }),
    addCustomField: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/custom-fields`, method: "POST", body }),
      invalidatesTags: ["Project"],
    }),
    updateCustomField: build.mutation<unknown, ProjectItem & Body>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/custom-fields`, method: "PATCH", body }),
      invalidatesTags: ["Project"],
    }),
    deleteCustomField: build.mutation<unknown, ProjectItem>({
      query: ({ projectKey, id }) => ({
        url: `/projects/${projectKey}/custom-fields`,
        method: "DELETE",
        params: { id },
      }),
      invalidatesTags: ["Project"],
    }),
    /** Gives access. `role` null means their workspace role. */
    setProjectRole: build.mutation<unknown, { projectKey: string; userId: string; role: string | null }>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/members`, method: "PATCH", body }),
      invalidatesTags: ["Project", "User"],
    }),
    removeProjectAccess: build.mutation<unknown, { projectKey: string; userId: string }>({
      query: ({ projectKey, userId }) => ({ url: `/projects/${projectKey}/members`, method: "DELETE", params: { userId } }),
      invalidatesTags: ["Project", "User"],
    }),
    addAutomation: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/automations`, method: "POST", body }),
      invalidatesTags: ["Project"],
    }),
    toggleAutomation: build.mutation<unknown, ProjectItem & { enabled: boolean }>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/automations`, method: "PATCH", body }),
      invalidatesTags: ["Project"],
    }),
    deleteAutomation: build.mutation<unknown, ProjectItem>({
      query: ({ projectKey, id }) => ({
        url: `/projects/${projectKey}/automations`,
        method: "DELETE",
        params: { id },
      }),
      invalidatesTags: ["Project"],
    }),
    addIntakeForm: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/forms`, method: "POST", body }),
      invalidatesTags: ["Project"],
    }),
    deleteIntakeForm: build.mutation<unknown, ProjectItem>({
      query: ({ projectKey, id }) => ({ url: `/projects/${projectKey}/forms`, method: "DELETE", params: { id } }),
      invalidatesTags: ["Project"],
    }),

    getEpics: build.query<EpicNode[], string>({
      query: (projectKey) => `/projects/${projectKey}/epics`,
      transformResponse: (r: { epics?: EpicNode[] }) => r.epics ?? [],
      providesTags: ["Ticket", "Project", "Sprint", "Release"],
    }),

    getSprints: build.query<SprintDTO[], string>({
      query: (projectKey) => `/projects/${projectKey}/sprints`,
      transformResponse: (r: { sprints?: SprintDTO[] }) => r.sprints ?? [],
      providesTags: ["Sprint", "Ticket"],
    }),
    createSprint: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/sprints`, method: "POST", body }),
      invalidatesTags: ["Sprint"],
    }),
    updateSprint: build.mutation<unknown, { id: string } & Body>({
      query: ({ id, ...body }) => ({ url: `/sprints/${id}`, method: "PATCH", body }),
      invalidatesTags: ["Sprint"],
    }),
    /** Its tickets go back to the backlog. */
    deleteSprint: build.mutation<unknown, string>({
      query: (id) => ({ url: `/sprints/${id}`, method: "DELETE" }),
      invalidatesTags: ["Sprint", "Ticket"],
    }),
    completeSprint: build.mutation<
      { completedCount: number; movedCount: number; movedTo: string },
      CompleteSprintInput
    >({
      query: ({ id, ...body }) => ({ url: `/sprints/${id}/complete`, method: "POST", body }),
      invalidatesTags: ["Sprint", "Ticket"],
    }),

    getReleases: build.query<ReleaseWithTickets[], string>({
      query: (projectKey) => `/projects/${projectKey}/releases`,
      transformResponse: (r: { releases?: ReleaseWithTickets[] }) => r.releases ?? [],
      providesTags: ["Release", "Ticket"],
    }),
    createRelease: build.mutation<unknown, ProjectBody>({
      query: ({ projectKey, ...body }) => ({ url: `/projects/${projectKey}/releases`, method: "POST", body }),
      invalidatesTags: ["Release"],
    }),
    updateRelease: build.mutation<unknown, { id: string } & Body>({
      query: ({ id, ...body }) => ({ url: `/releases/${id}`, method: "PATCH", body }),
      invalidatesTags: ["Release"],
    }),
  }),
});

export const {
  useGetProjectsQuery,
  useGetProjectQuery,
  useCreateProjectMutation,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
  useAddStatusMutation,
  useUpdateStatusMutation,
  useReorderStatusesMutation,
  useDeleteStatusMutation,
  useAddWorkflowRuleMutation,
  useDeleteWorkflowRuleMutation,
  useAddCustomFieldMutation,
  useUpdateCustomFieldMutation,
  useDeleteCustomFieldMutation,
  useSetProjectRoleMutation,
  useRemoveProjectAccessMutation,
  useAddAutomationMutation,
  useToggleAutomationMutation,
  useDeleteAutomationMutation,
  useAddIntakeFormMutation,
  useDeleteIntakeFormMutation,
  useGetEpicsQuery,
  useGetSprintsQuery,
  useCreateSprintMutation,
  useUpdateSprintMutation,
  useDeleteSprintMutation,
  useCompleteSprintMutation,
  useGetReleasesQuery,
  useCreateReleaseMutation,
  useUpdateReleaseMutation,
} = projectsApi;
