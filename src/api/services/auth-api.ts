import { baseApi } from "@/api/base-api";
import type { SafeUser } from "@/types";

export interface Me {
  user: SafeUser;
  unreadCount: number;
}

type MeResponse = {
  user: Pick<SafeUser, "email" | "name" | "role" | "title" | "avatarColor"> & { userId: string };
  unreadCount?: number;
};

type SignedIn = { user: { name: string } };

export const authApi = baseApi.injectEndpoints({
  // Hot reload runs this file again; without this, edits to an endpoint are ignored.
  overrideExisting: process.env.NODE_ENV === "development",
  endpoints: (build) => ({
    getMe: build.query<Me, void>({
      query: () => ({ url: "/auth/me", cache: "no-store" }),
      transformResponse: ({ user, unreadCount }: MeResponse): Me => ({
        user: {
          id: user.userId,
          email: user.email,
          name: user.name,
          role: user.role,
          title: user.title,
          department: "Pycube",
          avatarColor: user.avatarColor,
          isActive: true,
        },
        unreadCount: unreadCount ?? 0,
      }),
      providesTags: ["Me"],
    }),
    login: build.mutation<SignedIn, { email: string; password: string }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
    }),
    register: build.mutation<
      SignedIn,
      { name: string; email: string; password: string; title: string; department: string }
    >({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
    }),
    logout: build.mutation<unknown, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
    }),
  }),
});

export const { useGetMeQuery, useLogoutMutation } = authApi;
