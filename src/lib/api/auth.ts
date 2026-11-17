import axios, { AxiosError } from "axios";
import { SERVER_URL } from "@/constants";

/** `POST /auth/login` (user account service, via the gateway). Returns the `{ status, message, data }` envelope. */
export async function loginApi(emailOrUsername: string, password: string) {
  try {
    const response = await axios.post(`${SERVER_URL}/auth/login`, { emailOrUsername, password });
    return response.data;
  } catch (error) {
    const axiosError = error as AxiosError<{ message?: string }>;
    throw new Error(axiosError?.response?.data?.message || (error as Error).message);
  }
}
