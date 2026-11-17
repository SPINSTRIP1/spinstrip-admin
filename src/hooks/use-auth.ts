import { useCallback } from "react";
import { useAppDispatch, useAppSelector } from "@/hooks/redux";
import { loginUser, logout } from "@/store/slices/authSlice";

/** The signed-in admin, plus login / logout. */
export function useAuth() {
  const dispatch = useAppDispatch();
  const { user, accessToken, refreshToken, isAuthenticated, isLoading, error } = useAppSelector((state) => state.auth);

  const login = useCallback(
    async (credentials: { emailOrUsername: string; password: string }) => {
      const result = await dispatch(loginUser(credentials));
      return loginUser.fulfilled.match(result)
        ? { success: true as const, user: result.payload.user }
        : { success: false as const, error: (result.payload as string) || "Login failed" };
    },
    [dispatch],
  );

  const signOut = useCallback(() => dispatch(logout()), [dispatch]);

  return { user, accessToken, refreshToken, isAuthenticated: isAuthenticated && !!accessToken, isLoading, error, login, logout: signOut };
}
