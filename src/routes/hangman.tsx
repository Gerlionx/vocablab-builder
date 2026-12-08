import { createFileRoute, redirect } from "@tanstack/react-router";

/** Hangman is a Wheel of Names mode — keep the old URL working. */
export const Route = createFileRoute("/hangman")({
  beforeLoad: () => {
    throw redirect({ to: "/wheel", search: { mode: "hangman" } });
  },
  component: () => null,
});
