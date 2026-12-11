import { fetchBaseQuery } from "@reduxjs/toolkit/query";
import { auth } from "../../firebase";

const createAuthenticatedBaseQuery = (baseUrl: string) =>
  fetchBaseQuery({
    baseUrl,
    prepareHeaders: async (headers) => {
      const firebaseUser = auth.currentUser;

      if (firebaseUser) {
        const token = await firebaseUser.getIdToken();
        headers.set("Authorization", `Bearer ${token}`);
      }

      return headers;
    },
  });

export default createAuthenticatedBaseQuery;
