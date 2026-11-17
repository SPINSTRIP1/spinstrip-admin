import { AxiosError } from "axios";

/** The API's error message (`{ message }` in the response body), or a generic fallback. */
export const handleAxiosError = (error: AxiosError | unknown): string => {
  const message = (error as AxiosError<{ message?: string | string[] }>)?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  return message || "An unexpected error occurred. Please try again.";
};
