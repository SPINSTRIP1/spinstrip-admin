/**
 * Axios instance for every admin API call: adds the admin's Bearer token, refreshes it once on a
 * 401 and signs out if that fails. Pass absolute URLs (`${SERVER_URL}/...`).
 */
import axios, { AxiosInstance } from "axios";
import toast from "react-hot-toast";
import { SERVER_URL } from "@/constants";
import { store } from "@/store";
import { logout, setTokens } from "@/store/slices/authSlice";

const api: AxiosInstance = axios.create({
  baseURL: SERVER_URL,
  timeout: 100000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const { accessToken } = store.getState().auth;
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  // Uploads: with the JSON default above, axios turns FormData into JSON and drops the files
  // (the API then says "No files provided"). Clearing it lets the browser send multipart/form-data
  // with the right boundary.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) config.headers.delete("Content-Type");
  return config;
});

const signOut = (message: string) => {
  store.dispatch(logout());
  if (typeof window !== "undefined") {
    toast.error(message);
    window.location.href = "/login";
  }
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || original?._retry) return Promise.reject(error);
    original._retry = true;

    const { refreshToken, user } = store.getState().auth;
    if (!refreshToken) {
      signOut("Please log in to continue.");
      return Promise.reject(error);
    }
    try {
      const response = await axios.post(`${SERVER_URL}/auth/refresh-token`, { refreshToken });
      const payload = response.data?.data ?? response.data;
      if (!payload?.accessToken) throw new Error("No access token in refresh response");
      store.dispatch(
        setTokens({
          tokens: { accessToken: payload.accessToken, refreshToken: payload.refreshToken ?? refreshToken },
          user: payload.user ? { ...payload.user, capabilities: payload.permissions ?? user?.capabilities } : user,
        }),
      );
      original.headers.Authorization = `Bearer ${payload.accessToken}`;
      return api(original);
    } catch (refreshError) {
      signOut("Session expired. Please log in again.");
      return Promise.reject(refreshError);
    }
  },
);

export default api;
