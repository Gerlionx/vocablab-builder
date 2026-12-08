import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { AppChrome } from "@/components/AppChrome";
import { logOutTeacherSession } from "@/lib/teacher-session";
import {
  changeEmailFn,
  changePasswordFn,
  changeUsernameFn,
  getSessionFn,
  logoutFn,
} from "@/lib/api/auth";
import { isValidUsername, normalizeUsername, USERNAME_HINT } from "@/lib/teacher-login";

type Profile = { email: string | null; username: string | null; displayName: string };
type PendingChange = { kind: "email" | "username"; value: string };

const inputClass =
  "w-full rounded-xl bg-surface px-4 py-2.5 text-sm ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring";
const saveButtonClass =
  "rounded-xl bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Profile — Vocablab" },
      {
        name: "description",
        content: "Manage your Vocablab teacher profile, username, email, and password.",
      },
      { property: "og:title", content: "Profile — Vocablab" },
      {
        property: "og:description",
        content: "Manage your Vocablab teacher profile, username, email, and password.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);

  const [newUsername, setNewUsername] = useState("");
  const [usernameMsg, setUsernameMsg] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState("");
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  const [pending, setPending] = useState<PendingChange | null>(null);
  const [dialogPassword, setDialogPassword] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [popupError, setPopupError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const passwordFieldId = useId();

  useEffect(() => {
    void getSessionFn().then((t) => {
      if (t) {
        setProfile({ email: t.email, username: t.username, displayName: t.displayName });
        setNewEmail(t.email ?? "");
        setNewUsername(t.username ?? "");
      }
    });
  }, []);

  useEffect(() => {
    if (!pending) return;
    const t = window.setTimeout(() => passwordInputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !dialogBusy) closeDialog();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [pending, dialogBusy]);

  function openDialog(change: PendingChange) {
    setPending(change);
    setDialogPassword("");
    setPopupError(null);
  }

  function closeDialog() {
    setPending(null);
    setDialogPassword("");
    setPopupError(null);
  }

  async function submitPendingChange() {
    if (!pending) return;
    if (!dialogPassword.trim()) {
      setPopupError("Enter your current password.");
      return;
    }
    setDialogBusy(true);
    setPopupError(null);
    const label = pending.kind === "email" ? "email" : "username";
    try {
      if (pending.kind === "email") {
        const result = await changeEmailFn({
          data: { newEmail: pending.value, currentPassword: dialogPassword },
        });
        setProfile((p) => (p ? { ...p, email: result.email } : p));
        setNewEmail(result.email);
        setEmailMsg("Email updated.");
        setEmailError(null);
      } else {
        const result = await changeUsernameFn({
          data: { newUsername: pending.value, currentPassword: dialogPassword },
        });
        setProfile((p) => (p ? { ...p, username: result.username } : p));
        setNewUsername(result.username);
        setUsernameMsg("Username updated.");
        setUsernameError(null);
      }
      closeDialog();
    } catch (err) {
      const status = err instanceof Response ? err.status : 0;
      if (status === 409) setPopupError(`That ${label} is already in use.`);
      else if (status === 400) setPopupError(`Wrong password, or that ${label} is invalid.`);
      else setPopupError(`Could not update ${label}. Check your password and try again.`);
    } finally {
      setDialogBusy(false);
    }
  }

  const subtitle = [profile?.displayName ?? "Teacher", profile?.username, profile?.email]
    .filter(Boolean)
    .join(" · ");

  return (
    <AppChrome>
      <main className="mx-auto max-w-lg px-6 pb-24 pt-8">
        <Link
          to="/home"
          className="mb-3 inline-block text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground transition-colors hover:text-foreground"
        >
          &larr; Back to home
        </Link>
        <h1 className="text-4xl font-medium tracking-tight">Profile</h1>
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>

        <section className="mt-12">
          <h2 className="text-lg font-semibold tracking-tight">Username</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You can sign in with your username or your email. {USERNAME_HINT}
          </p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setUsernameMsg(null);
              setUsernameError(null);
              const next = normalizeUsername(newUsername);
              if (!isValidUsername(next)) {
                setUsernameError(USERNAME_HINT);
                return;
              }
              if (next === profile?.username?.toLowerCase()) {
                setUsernameError("That is already your username.");
                return;
              }
              openDialog({ kind: "username", value: next });
            }}
          >
            <div>
              <label htmlFor="new-username" className="mb-1.5 ml-1 block text-sm font-medium">
                Username
              </label>
              <input
                id="new-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                placeholder="e.g. mfl"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className={inputClass}
              />
            </div>
            <button type="submit" disabled={dialogBusy} className={saveButtonClass}>
              Save username
            </button>
            {usernameError ? <p className="text-sm text-destructive">{usernameError}</p> : null}
            {usernameMsg ? <p className="text-sm text-success">{usernameMsg}</p> : null}
          </form>
        </section>

        <section className="mt-12">
          <h2 className="text-lg font-semibold tracking-tight">Email</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {profile && !profile.email
              ? "No email yet. Add one to sign in with it as well as your username."
              : "The address you can sign in with."}{" "}
            You will confirm with your password when you save.
          </p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setEmailMsg(null);
              setEmailError(null);
              const trimmed = newEmail.trim().toLowerCase();
              if (!trimmed.includes("@")) {
                setEmailError("Enter a valid email address.");
                return;
              }
              if (trimmed === profile?.email?.trim().toLowerCase()) {
                setEmailError("That is already your email.");
                return;
              }
              openDialog({ kind: "email", value: trimmed });
            }}
          >
            <div>
              <label htmlFor="new-email" className="mb-1.5 ml-1 block text-sm font-medium">
                Email
              </label>
              <input
                id="new-email"
                type="email"
                autoComplete="email"
                required
                placeholder="name@school.org"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            <button type="submit" disabled={dialogBusy} className={saveButtonClass}>
              Save email
            </button>
            {emailError ? <p className="text-sm text-destructive">{emailError}</p> : null}
            {emailMsg ? <p className="text-sm text-success">{emailMsg}</p> : null}
          </form>
        </section>

        <section className="mt-12">
          <h2 className="text-lg font-semibold tracking-tight">Change password</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter your current password, then choose a new one (at least 8 characters).
          </p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setPwMsg(null);
              setPwError(null);
              if (newPassword !== confirmPassword) {
                setPwError("New passwords do not match.");
                return;
              }
              if (newPassword.length < 8) {
                setPwError("New password must be at least 8 characters.");
                return;
              }
              setPwBusy(true);
              void (async () => {
                try {
                  await changePasswordFn({
                    data: { currentPassword, newPassword },
                  });
                  setCurrentPassword("");
                  setNewPassword("");
                  setConfirmPassword("");
                  setPwMsg("Password updated.");
                } catch {
                  setPwError("Could not update password. Check your current password.");
                } finally {
                  setPwBusy(false);
                }
              })();
            }}
          >
            <div>
              <label htmlFor="current-password" className="mb-1.5 ml-1 block text-sm font-medium">
                Current password
              </label>
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="new-password" className="mb-1.5 ml-1 block text-sm font-medium">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 ml-1 block text-sm font-medium">
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputClass}
              />
            </div>
            <button type="submit" disabled={pwBusy} className={saveButtonClass}>
              {pwBusy ? "Saving…" : "Save password"}
            </button>
            {pwError ? <p className="text-sm text-destructive">{pwError}</p> : null}
            {pwMsg ? <p className="text-sm text-success">{pwMsg}</p> : null}
          </form>
        </section>

        <div className="mt-16">
          <Link
            to="/"
            onClick={() => {
              void logoutFn();
              logOutTeacherSession();
            }}
            className="text-sm font-medium text-destructive transition-opacity hover:opacity-80"
          >
            Log out
          </Link>
        </div>
      </main>

      {pending ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-foreground/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && !dialogBusy) closeDialog();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !dialogBusy) closeDialog();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="change-confirm-title"
            aria-describedby="change-confirm-desc"
            className="w-full max-w-md rounded-t-3xl bg-card p-5 shadow-2xl ring-1 ring-border sm:rounded-3xl sm:p-6"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="change-confirm-title"
              className="font-kids text-xl font-semibold tracking-tight text-foreground"
            >
              {pending.kind === "email" ? "Confirm email change" : "Confirm username change"}
            </h2>
            <p id="change-confirm-desc" className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Enter your current password to change your sign-in{" "}
              {pending.kind === "email" ? "email" : "username"} to{" "}
              <span className="font-medium text-foreground">{pending.value}</span>.
            </p>
            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submitPendingChange();
              }}
            >
              <div>
                <label htmlFor={passwordFieldId} className="mb-1.5 ml-1 block text-sm font-medium">
                  Current password
                </label>
                <input
                  ref={passwordInputRef}
                  id={passwordFieldId}
                  type="password"
                  autoComplete="current-password"
                  required
                  disabled={dialogBusy}
                  value={dialogPassword}
                  onChange={(e) => setDialogPassword(e.target.value)}
                  className={`${inputClass} disabled:opacity-60`}
                />
              </div>
              {popupError ? <p className="text-sm text-destructive">{popupError}</p> : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={dialogBusy}
                  onClick={closeDialog}
                  className="min-h-11 rounded-full px-5 py-2.5 text-sm font-semibold text-muted-foreground ring-1 ring-border transition hover:bg-muted hover:text-foreground disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={dialogBusy}
                  className="min-h-11 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                >
                  {dialogBusy ? "Saving…" : "Confirm"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AppChrome>
  );
}
