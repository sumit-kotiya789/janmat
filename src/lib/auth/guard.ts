import { redirect } from "next/navigation";
import { getCreatorUser, getStaffUser } from "@/lib/auth/session";
import { assertRole, type AuthUser, type Role, type RoleOptions } from "@/lib/rbac";
import { HttpError } from "@/lib/http-error";

/**
 * The single server-side gate used by every route handler and server component.
 * STAFF/ADMIN are read from the staff session cookie, CREATOR from the creator cookie.
 * Throws HttpError(401|403); route handlers wrapped in `handler()` turn that into JSON.
 */
export async function requireRole(roles: Role | readonly Role[], opts: RoleOptions = {}): Promise<AuthUser> {
  const list = (Array.isArray(roles) ? roles : [roles]) as Role[];
  let user: AuthUser | null = null;
  if (list.includes("STAFF") || list.includes("ADMIN")) user = await getStaffUser();
  if (!user && list.includes("CREATOR")) user = await getCreatorUser();
  return assertRole(user, list, opts);
}

/** Page variant: redirects to the right login page (401) or a 403 screen instead of throwing. */
export async function requirePageRole(roles: Role | readonly Role[], loginPath: string, opts: RoleOptions = {}) {
  try {
    return await requireRole(roles, opts);
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) redirect(loginPath);
    if (err instanceof HttpError && err.extra?.code === "EMAIL_UNVERIFIED") redirect("/verify-email");
    if (err instanceof HttpError && err.status === 403) redirect(`${loginPath}?error=forbidden`);
    throw err;
  }
}
