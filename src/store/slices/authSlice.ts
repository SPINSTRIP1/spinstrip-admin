import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { loginApi } from "@/lib/api/auth";
import { isAdminAccount } from "@/lib/admin-access";
import { decrypt, encrypt } from "@/utils";

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
}

/** One of the account's platform profiles (USER, MERCHANT, ADMIN, …) as returned by login / auth/me. */
export interface UserProfile {
  id: string;
  role: string;
  status: string;
  kycStatus: string | null;
  adminNotes: string | null;
}

/** The `permissions` block returned alongside the user by login and GET /auth/me. */
export interface AccountCapabilities {
  isUser?: boolean;
  isMerchant?: boolean;
  isAdmin?: boolean;
  canManageUsers?: boolean;
  canManageMerchants?: boolean;
  canAccessAuditLogs?: boolean;
  canApproveKyc?: boolean;
  isActive?: boolean;
  isSuspended?: boolean;
  [key: string]: unknown;
}

export interface UserData {
  id?: string;
  email: string;
  fullName: string;
  username?: string;
  profilePicture?: string | null;
  profiles?: UserProfile[];
  /** Copied from the login response's top-level `permissions` block. */
  capabilities?: AccountCapabilities;
}

interface AuthState {
  user: UserData | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

// Separate keys from the merchant dashboard, so the two never share a session.
const KEYS = { access: "spinstrip_admin_at", refresh: "spinstrip_admin_rt", user: "spinstrip_admin_user" };

const readStorage = (): Pick<AuthState, "user" | "accessToken" | "refreshToken" | "isAuthenticated"> => {
  const empty = { user: null, accessToken: null, refreshToken: null, isAuthenticated: false };
  if (typeof window === "undefined") return empty;
  try {
    const at = localStorage.getItem(KEYS.access);
    const rt = localStorage.getItem(KEYS.refresh);
    const user = localStorage.getItem(KEYS.user);
    const accessToken = at ? decrypt(at) : null;
    if (!accessToken) return empty;
    return {
      accessToken,
      refreshToken: rt ? decrypt(rt) : null,
      user: user ? JSON.parse(user) : null,
      isAuthenticated: true,
    };
  } catch {
    return empty;
  }
};

const writeStorage = (tokens: AuthTokens, user?: UserData | null) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.access, encrypt(tokens.accessToken));
  if (tokens.refreshToken) localStorage.setItem(KEYS.refresh, encrypt(tokens.refreshToken));
  if (user) localStorage.setItem(KEYS.user, JSON.stringify(user));
};

const clearStorage = () => {
  if (typeof window === "undefined") return;
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
};

const initialState: AuthState = { ...readStorage(), isLoading: false, error: null };

/** Signs in through the gateway and refuses accounts without the ADMIN role. */
export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async (credentials: { emailOrUsername: string; password: string }, { rejectWithValue }) => {
    try {
      const response = await loginApi(credentials.emailOrUsername, credentials.password);
      const { accessToken, refreshToken, permissions } = response.data;
      const user: UserData = { ...response.data.user, capabilities: permissions };
      if (!isAdminAccount(user, accessToken)) {
        return rejectWithValue("This account doesn't have admin access.");
      }
      const tokens: AuthTokens = { accessToken, refreshToken };
      writeStorage(tokens, user);
      return { user, tokens };
    } catch (error) {
      return rejectWithValue((error as Error).message);
    }
  },
);

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout: (state) => {
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.isAuthenticated = false;
      state.error = null;
      clearStorage();
    },
    setTokens: (state, action: PayloadAction<{ tokens: AuthTokens; user: UserData | null }>) => {
      const { tokens, user } = action.payload;
      state.user = user;
      state.accessToken = tokens.accessToken;
      state.refreshToken = tokens.refreshToken || null;
      state.isAuthenticated = true;
      state.error = null;
      writeStorage(tokens, user);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user;
        state.accessToken = action.payload.tokens.accessToken;
        state.refreshToken = action.payload.tokens.refreshToken || null;
        state.isAuthenticated = true;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
        state.isAuthenticated = false;
      });
  },
});

export const { logout, setTokens } = authSlice.actions;
export default authSlice.reducer;
