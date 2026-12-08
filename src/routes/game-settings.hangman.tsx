import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/game-settings/hangman")({
  component: HangmanLessonsLayout,
});

function HangmanLessonsLayout() {
  return <Outlet />;
}
