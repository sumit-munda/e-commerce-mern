import { createApi } from "@reduxjs/toolkit/query/react";
import server from "../../config";
import type {
  AllOrdersResponse,
  MessageResponse,
  NewOrderRequest,
  OrderDetailsResponse,
  UserOrdersResponse,
} from "../../types/api.types";
import createAuthenticatedBaseQuery from "./baseQuery";

export const orderAPI = createApi({
  reducerPath: "orderApi",
  baseQuery: createAuthenticatedBaseQuery(`${server}/api/v1/orders`),
  tagTypes: ["orders"],
  endpoints: (builder) => ({
    newOrder: builder.mutation<MessageResponse, NewOrderRequest>({
      query: (order) => ({
        url: "/",
        method: "POST",
        body: order,
      }),
      invalidatesTags: ["orders"],
    }),

    updateOrder: builder.mutation<MessageResponse, string>({
      query: (orderId) => ({
        url: `/${orderId}`,
        method: "PUT",
      }),
      invalidatesTags: ["orders"],
    }),

    deleteOrder: builder.mutation<MessageResponse, string>({
      query: (orderId) => ({
        url: `/${orderId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["orders"],
    }),

    myOrders: builder.query<UserOrdersResponse, void>({
      query: () => "/user",
      providesTags: ["orders"],
    }),

    allOrders: builder.query<AllOrdersResponse, void>({
      query: () => "/all",
      providesTags: ["orders"],
    }),

    orderDetails: builder.query<OrderDetailsResponse, string>({
      query: (id) => `/${id}`,
      providesTags: ["orders"],
    }),
  }),
});

export const {
  useNewOrderMutation,
  useUpdateOrderMutation,
  useDeleteOrderMutation,
  useMyOrdersQuery,
  useAllOrdersQuery,
  useOrderDetailsQuery,
} = orderAPI;
