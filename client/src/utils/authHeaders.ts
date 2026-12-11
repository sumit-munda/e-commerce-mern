import { auth } from "../firebase";

const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const firebaseUser = auth.currentUser;

  if (!firebaseUser) {
    throw new Error("You must be logged in to perform this action.");
  }

  const token = await firebaseUser.getIdToken();

  return {
    Authorization: `Bearer ${token}`,
  };
};

export default getAuthHeaders;
