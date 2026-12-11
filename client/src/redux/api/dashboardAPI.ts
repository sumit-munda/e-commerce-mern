import { createApi } from "@reduxjs/toolkit/query/react";
import server from "../../config";
import type {
  BarResponse,
  LineResponse,
  PieResponse,
  StatsResponse,
} from "../../types/api.types";
import createAuthenticatedBaseQuery from "./baseQuery";

export const dashboardAPI = createApi({
  reducerPath: "dashboardApi",
  baseQuery: createAuthenticatedBaseQuery(`${server}/api/v1/dashboard`),
  endpoints: (builder) => ({
    stats: builder.query<StatsResponse, string>({
      query: (id) => `/stats?id=${id}`,
      keepUnusedDataFor: 0,
    }),
    pie: builder.query<PieResponse, string>({
      query: (id) => `/pie?id=${id}`,
      keepUnusedDataFor: 0,
    }),
    bar: builder.query<BarResponse, string>({
      query: (id) => `/bar?id=${id}`,
      keepUnusedDataFor: 0,
    }),
    line: builder.query<LineResponse, string>({
      query: (id) => `/line?id=${id}`,
      keepUnusedDataFor: 0,
    }),
  }),
});

export const { useStatsQuery, useBarQuery, usePieQuery, useLineQuery } =
  dashboardAPI;
