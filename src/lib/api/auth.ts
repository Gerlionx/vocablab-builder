import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/backend/crypto";
import { sql } from "@/backend/db";
import {
  createTeacherSession,
  destroyTeacherSession,
  getTeacherFromSession,
  requireTeacher,
  toPublicTeacher,
  type TeacherRow,
} from "@/backend/session";
import { USERNAME_PATTERN } from "@/lib/teacher-login";

const loginSchema = z.object({
  /** Email or username; matched case-insensitively against both. */
  email: z.string().trim().min(1).max(320),
  password: z.string().min(1).max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
});

const changeEmailSchema = z.object({
  newEmail: z.string().email().max(320),
  currentPassword: z.string().min(1).max(200),
});

const changeUsernameSchema = z.object({
  newUsername: z.string().trim().toLowerCase().regex(USERNAME_PATTERN),
  currentPassword: z.string().min(1).max(200),
});

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function assertCurrentPassword(teacherId: string, password: string) {
  const rows = await sql<{ password_hash: string }[]>`
    SELECT password_hash FROM teachers WHERE id = ${teacherId}::uuid LIMIT 1
  `;
  const row = rows[0];
  if (!row || !(await verifyPassword(row.password_hash, password))) {
    throw jsonError(400, "Current password is wrong");
  }
}

export const getSessionFn = createServerFn({ method: "GET" }).handler(async () => {
  return getTeacherFromSession();
});

export const loginFn = createServerFn({ method: "POST" })
  .validator(loginSchema)
  .handler(async ({ data }) => {
    const login = data.email.trim().toLowerCase();
    const rows = await sql<(TeacherRow & { password_hash: string })[]>`
      SELECT id, email, username, display_name, password_hash
      FROM teachers
      WHERE lower(email) = ${login} OR lower(username) = ${login}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row || !(await verifyPassword(row.password_hash, data.password))) {
      throw jsonError(401, "Invalid login or password");
    }
    await createTeacherSession(row.id);
    return toPublicTeacher(row);
  });

export const logoutFn = createServerFn({ method: "POST" }).handler(async () => {
  await destroyTeacherSession();
  return { ok: true as const };
});

export const changePasswordFn = createServerFn({ method: "POST" })
  .validator(changePasswordSchema)
  .handler(async ({ data }) => {
    const teacher = await requireTeacher();
    await assertCurrentPassword(teacher.id, data.currentPassword);
    const nextHash = await hashPassword(data.newPassword);
    await sql`
      UPDATE teachers
      SET password_hash = ${nextHash}, updated_at = now()
      WHERE id = ${teacher.id}::uuid
    `;
    return { ok: true as const };
  });

export const changeEmailFn = createServerFn({ method: "POST" })
  .validator(changeEmailSchema)
  .handler(async ({ data }) => {
    const teacher = await requireTeacher();
    const nextEmail = data.newEmail.trim().toLowerCase();
    if (nextEmail === teacher.email?.trim().toLowerCase()) {
      throw jsonError(400, "That is already your email");
    }
    await assertCurrentPassword(teacher.id, data.currentPassword);
    const taken = await sql<{ id: string }[]>`
      SELECT id FROM teachers
      WHERE lower(email) = ${nextEmail} AND id <> ${teacher.id}::uuid
      LIMIT 1
    `;
    if (taken[0]) throw jsonError(409, "Email already in use");
    await sql`
      UPDATE teachers
      SET email = ${nextEmail}, updated_at = now()
      WHERE id = ${teacher.id}::uuid
    `;
    return { ok: true as const, email: nextEmail };
  });

export const changeUsernameFn = createServerFn({ method: "POST" })
  .validator(changeUsernameSchema)
  .handler(async ({ data }) => {
    const teacher = await requireTeacher();
    const nextUsername = data.newUsername;
    if (nextUsername === teacher.username?.toLowerCase()) {
      throw jsonError(400, "That is already your username");
    }
    await assertCurrentPassword(teacher.id, data.currentPassword);
    const taken = await sql<{ id: string }[]>`
      SELECT id FROM teachers
      WHERE lower(username) = ${nextUsername} AND id <> ${teacher.id}::uuid
      LIMIT 1
    `;
    if (taken[0]) throw jsonError(409, "Username already in use");
    await sql`
      UPDATE teachers
      SET username = ${nextUsername}, updated_at = now()
      WHERE id = ${teacher.id}::uuid
    `;
    return { ok: true as const, username: nextUsername };
  });
