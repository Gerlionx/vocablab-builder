import { getSessionFn } from "@/lib/api/auth";
import { setLessonCacheOwner } from "@/lib/lesson-cache-scope";
import {
  beginTeacherSession,
  endTeacherSession,
  isTeacherSessionActive,
} from "@/lib/teacher-session";

export class TeacherAuthRequiredError extends Error {
  constructor(message = "Server session expired") {
    super(message);
    this.name = "TeacherAuthRequiredError";
  }
}

export function isUnauthorizedError(err: unknown): boolean {
  if (err instanceof TeacherAuthRequiredError) return true;
  if (err instanceof Response) return err.status === 401;
  if (err && typeof err === "object") {
    if ("status" in err && (err as { status: number }).status === 401) return true;
    if ("statusCode" in err && (err as { statusCode: number }).statusCode === 401) return true;
  }
  return false;
}

/** Align browser sessionStorage gate with the HttpOnly login cookie. */
export async function syncTeacherAuth(): Promise<boolean> {
  try {
    const server = await getSessionFn();
    if (!server) {
      if (isTeacherSessionActive()) endTeacherSession();
      return false;
    }
    setLessonCacheOwner(server.id);
    if (!isTeacherSessionActive()) beginTeacherSession();
    return true;
  } catch (err) {
    if (isUnauthorizedError(err)) {
      if (isTeacherSessionActive()) endTeacherSession();
      return false;
    }
    // Database or server unavailable — keep the local gate; cloud saves will fail loudly.
    return isTeacherSessionActive();
  }
}

/** Keep the Postgres session fresh while the teacher is active in the tab. */
export async function pingTeacherServerSession(): Promise<boolean> {
  return syncTeacherAuth();
}

export async function requireServerTeacherAuth(): Promise<void> {
  const ok = await syncTeacherAuth();
  if (!ok) throw new TeacherAuthRequiredError();
}
