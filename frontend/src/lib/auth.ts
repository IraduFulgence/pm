import type { Member, Role } from "./types";

/** Same shape as the backend's `POST /auth/login` response. */
export interface LoginResponse {
  accessToken: string;
  user: { id: string; email: string; name: string; role: Role };
}

/** Every mock account uses this password. */
export const DEMO_PASSWORD = "password123";

/**
 * MOCK sign-in: checks the email against workspace members and accepts one shared password.
 * To connect the real API, replace the body with a `POST /auth/login` request and return its JSON.
 */
export async function loginRequest(email: string, password: string, members: Member[]): Promise<LoginResponse> {
  await new Promise((resolve) => setTimeout(resolve, 400));
  const wanted = email.trim().toLowerCase();
  const member = wanted ? members.find((m) => m.email.trim().toLowerCase() === wanted) : undefined;
  if (!member || password !== DEMO_PASSWORD) throw new Error("Invalid email or password.");
  return {
    accessToken: `mock-token-${member.id}`,
    user: { id: member.id, email: member.email, name: member.name, role: member.role },
  };
}
