import { api } from "./api";
import type { Role } from "./types";

/** The answer to `POST /auth/login`. */
export interface LoginResponse {
  accessToken: string;
  user: { id: string; orgId: string | null; email: string; name: string; role: Role };
}

export const loginRequest = (email: string, password: string) => api.post<LoginResponse>("/auth/login", { email, password });

/** Accounts from the backend's `npm run seed:demo`. The login page offers them during development only. */
export const DEMO_PASSWORD = "password123";
export const DEMO_ACCOUNTS: { email: string; role: Role; place: string }[] =
  process.env.NODE_ENV === "development"
    ? [
        { email: "super@pmk.dev", role: "super_admin", place: "All organizations" },
        { email: "amina@pmk.dev", role: "admin", place: "Brightline Digital" },
        { email: "luka@pmk.dev", role: "project_manager", place: "Brightline Digital" },
        { email: "sara@pmk.dev", role: "staff", place: "Brightline Digital" },
      ]
    : [];
