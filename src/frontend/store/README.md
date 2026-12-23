# State management

Redux Toolkit, with RTK Query for everything that comes from the server.

| State | Lives in | What goes there |
| --- | --- | --- |
| `state.api` | `src/frontend/api/base-api.ts`, `src/frontend/api/services/*` | All server data. Never copy it into a slice or `useState`. |
| `state.ui` | `ui-slice.ts` | UI shared across screens: theme, sidebar, open ticket, create modal, command palette |
| `state.toast` | `toast-slice.ts` | The toast on screen |

State used by one component stays in `useState`.

## Reading and saving

```tsx
const { currentData: project } = useGetProjectQuery(projectKey);
const [updateTicket] = useUpdateTicketMutation();
const { toast, openTicket } = useAppActions();
const { user } = useCurrentUser();

const { error } = await updateTicket({ key, patch: { priority } });
if (!error) toast("Priority updated");
```

- **Refreshing is automatic.** A query lists the kinds of record it contains (`providesTags`), and a
  mutation lists what it changed (`invalidatesTags`). Never refetch by hand after a save.
- **Failed saves show a toast by themselves** (`listeners.ts`). Screens only handle success.
- **Failed loads show one banner** with a Retry button (`LoadErrorBanner`). For a single record, use `MissingRecord`.
- **Data refreshes** when a tab regains focus or reconnects. The board, backlog, inbox and unread badge also poll
  every 30 s while the tab is visible: pass `useLivePolling()` as the query's options.
- **Other tabs follow** a sign-in or sign-out at once (`session-channel.ts`). If the user changed, the page reloads.
- **Calls that carry a password** go through `useAuthActions`, which keeps them out of the store.
- Use `currentData`, not `data`, when the argument can change, so one project's data never shows under another.

## Adding state

1. From the server: add an endpoint in `src/frontend/api/services/`.
2. Used by one component: `useState`.
3. UI shared across screens: add a field and a named action to `ui-slice.ts`.
