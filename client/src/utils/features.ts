import type { SerializedError } from "@reduxjs/toolkit";
import { type FetchBaseQueryError } from "@reduxjs/toolkit/query";
import toast from "react-hot-toast";
import type { NavigateFunction } from "react-router-dom";
import type { MessageResponse } from "../types/api.types";

type ResType =
  | { data: MessageResponse }
  | { error: FetchBaseQueryError | SerializedError };

export const getErrorMessage = (
  error: FetchBaseQueryError | SerializedError,
): string => {
  if ("status" in error) {
    if (
      "data" in error &&
      typeof error.data === "object" &&
      error.data !== null &&
      "message" in error.data &&
      typeof error.data.message === "string"
    ) {
      return error.data.message;
    }

    if ("error" in error && typeof error.error === "string") {
      return error.error;
    }
  }

  if ("message" in error && typeof error.message === "string") {
    return error.message;
  }

  return "Something went wrong. Please try again.";
};

export const responseToast = (
  res: ResType,
  navigate?: NavigateFunction | null,
  url?: string,
) => {
  if ("data" in res) {
    toast.success(res.data.message);

    if (navigate && url) {
      navigate(url);
    }
  } else {
    toast.error(getErrorMessage(res.error));
  }
};

export const getLastMonths = () => {
  const currentDate = new Date();

  const getMonths = (count: number): string[] =>
    Array.from({ length: count }, (_, i) =>
      new Date(
        currentDate.getFullYear(),
        currentDate.getMonth() - i,
        1,
      ).toLocaleString("en-US", { month: "long" }),
    ).reverse();

  return {
    last6Months: getMonths(6),
    last12Months: getMonths(12),
  };
};

export const transformImage = (url: string, width = 300) => {
  const newUrl = url?.replace("upload/", `upload/dpr_auto/w_${width}/`);
  return newUrl;
};
