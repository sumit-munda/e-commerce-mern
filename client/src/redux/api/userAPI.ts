import { createApi } from "@reduxjs/toolkit/query/react";
import axios from "axios";
import server from "../../config";
import type {
  AllUsersResponse,
  DeleteUserRequest,
  MessageResponse,
  UserResponse,
} from "../../types/api.types";
import type { LoginRequest } from "../../types/types";
import createAuthenticatedBaseQuery from "./baseQuery";
import getAuthHeaders from "../../utils/authHeaders";

export const userAPI = createApi({
  reducerPath: "userApi",
  baseQuery: createAuthenticatedBaseQuery(`${server}/api/v1/users`),

  tagTypes: ["users"],
  endpoints: (builder) => ({
    login: builder.mutation<MessageResponse, LoginRequest>({
      query: (user) => ({
        url: "/",
        method: "POST",
        body: user,
      }),
      invalidatesTags: ["users"],
    }),
    allUsers: builder.query<AllUsersResponse, string>({
      query: (id) => `?id=${id}`,
      providesTags: ["users"],
    }),
    deleteUser: builder.mutation<MessageResponse, DeleteUserRequest>({
      query: ({ userId, adminUserId }) => ({
        url: `/${userId}?id=${adminUserId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["users"],
    }),
  }),
});

export const getUser = async (id: string): Promise<UserResponse> => {
  const { data } = await axios.get<UserResponse>(
    `${server}/api/v1/users/${id}`, {headers: await getAuthHeaders()}
  );
  return data;
};

export const { useLoginMutation, useAllUsersQuery, useDeleteUserMutation } =
  userAPI;
