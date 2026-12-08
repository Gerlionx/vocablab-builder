import {
  getGameSettingsFn,
  saveGameSettingsFn,
} from "@/lib/api/game-settings";
import {
  deleteLessonFn,
  listLessonsFn,
  upsertLessonFn,
} from "@/lib/api/lessons";
import {
  loadBoardModes,
  loadFuseConfig,
  loadModeSettings,
  loadWheelSettings,
  saveBoardModes,
  saveFuseConfig,
  saveModeSettings,
  saveWheelSettings,
  withoutCloudSettingsPush,
  type BoardModesState,
  type FuseConfig,
  type WheelModeSettingsStore,
  type WheelSettings,
} from "@/lib/game-settings";
import {
  isUnauthorizedError,
  requireServerTeacherAuth,
  TeacherAuthRequiredError,
} from "@/lib/teacher-auth-sync";
import {
  clearUnownedWheelLessons,
  isLessonUuid,
  readUnownedWheelLessons,
  prepareWheelLesson,
  replaceWheelLessonsCache,
  writeWheelLessonCache,
  deleteWheelLesson,
  type WheelLesson,
} from "@/lib/wheel-lessons";
import {
  clearUnownedHangmanLessons,
  deleteHangmanLesson,
  prepareHangmanLesson,
  readUnownedHangmanLessons,
  replaceHangmanLessonsCache,
  writeHangmanLessonCache,
  type HangmanLesson,
} from "@/lib/hangman-lessons";
import { hangmanLessonToWheel, wheelLessonToHangman } from "@/lib/wheel-hangman-lessons";
import { getSessionFn } from "@/lib/api/auth";
import { setLessonCacheOwner, unownedLessonsToAdopt } from "@/lib/lesson-cache-scope";

export { TeacherAuthRequiredError };

/**
 * One-time rescue of lessons cached on this browser before caches were filed per account.
 * They are uploaded only when some of them are already this teacher's lessons in Postgres,
 * so another teacher's leftovers on a shared computer are never copied into this account.
 */
async function adoptUnownedLessons(remote: WheelLesson[]): Promise<WheelLesson[]> {
  const unowned = [
    ...readUnownedWheelLessons(),
    ...readUnownedHangmanLessons().map(hangmanLessonToWheel),
  ];
  if (!unowned.length) return remote;
  const toUpload = unownedLessonsToAdopt(unowned, new Set(remote.map((l) => l.id)));
  if (!toUpload) return remote;

  for (const lesson of toUpload) {
    try {
      await upsertLessonFn({ data: lessonPayload(lesson) });
    } catch (err) {
      if (isUnauthorizedError(err)) throw new TeacherAuthRequiredError();
      console.error("Could not upload browser lesson", lesson.title, err);
      return listLessonsFn();
    }
  }
  clearUnownedWheelLessons();
  clearUnownedHangmanLessons();
  return toUpload.length ? listLessonsFn() : remote;
}

function mirrorLessonsCache(lessons: WheelLesson[]) {
  replaceWheelLessonsCache(lessons);
  replaceHangmanLessonsCache(
    lessons.filter((l) => l.gameMode === "hangman").map(wheelLessonToHangman),
  );
}

/** Pull lessons + game settings from Postgres into this teacher's local caches. */
export async function hydrateTeacherCloud() {
  const [teacher, remoteLessons, remoteSettings] = await Promise.all([
    getSessionFn(),
    listLessonsFn(),
    getGameSettingsFn(),
  ]);
  if (!teacher) throw new TeacherAuthRequiredError();
  setLessonCacheOwner(teacher.id);
  const lessons = await adoptUnownedLessons(remoteLessons);
  mirrorLessonsCache(lessons);

  const board = (remoteSettings.board_modes ?? {}) as Partial<BoardModesState>;
  const modeSettings = (remoteSettings.mode_settings ?? {}) as Partial<WheelModeSettingsStore>;
  const fuse = (remoteSettings.fuse ?? {}) as Partial<FuseConfig>;
  const wheel = (remoteSettings.wheel ?? {}) as Partial<WheelSettings>;

  withoutCloudSettingsPush(() => {
    if (board && (Array.isArray(board.enabled) || board.active)) {
      saveBoardModes({
        enabled: Array.isArray(board.enabled) ? board.enabled : loadBoardModes().enabled,
        active: board.active ?? loadBoardModes().active,
      });
    }
    if (modeSettings && (modeSettings.basic || modeSettings.time)) {
      saveModeSettings({
        ...loadModeSettings(),
        ...modeSettings,
        basic: { ...loadModeSettings().basic, ...(modeSettings.basic ?? {}) },
        time: { ...loadModeSettings().time, ...(modeSettings.time ?? {}) },
      });
    }
    if (fuse && (typeof fuse.enabled === "boolean" || typeof fuse.seconds === "number")) {
      saveFuseConfig({
        enabled: fuse.enabled !== false,
        seconds: typeof fuse.seconds === "number" ? fuse.seconds : loadFuseConfig().seconds,
      });
    }
    if (wheel && Object.keys(wheel).length) {
      saveWheelSettings({ ...loadWheelSettings(), ...wheel });
    }
  });

  // First cloud session with empty remote settings: upload local defaults once.
  const remoteEmpty =
    !Array.isArray(board.enabled) &&
    !board.active &&
    !modeSettings.basic &&
    !modeSettings.time &&
    typeof fuse.enabled !== "boolean" &&
    !Object.keys(wheel).length;
  if (remoteEmpty) {
    void pushGameSettingsCloud().catch(() => {});
  }

  return {
    lessons,
    board: loadBoardModes(),
    modeSettings: loadModeSettings(),
    fuse: loadFuseConfig(),
    wheel: loadWheelSettings(),
  };
}

/** Push current local game settings blob to Postgres. */
export async function pushGameSettingsCloud() {
  await saveGameSettingsFn({
    data: {
      board_modes: loadBoardModes(),
      mode_settings: loadModeSettings(),
      fuse: loadFuseConfig(),
      wheel: loadWheelSettings(),
    },
  });
}

function lessonPayload(local: WheelLesson) {
  return {
    id: isLessonUuid(local.id) ? local.id : undefined,
    title: local.title,
    gameMode: local.gameMode,
    years: local.years,
    terms: local.terms,
    topics: local.topics,
    difficulties: local.difficulties,
    excludedWordIds: local.excludedWordIds ?? [],
    askDirection: local.askDirection,
    winMode: local.winMode,
    scoreToWin: Math.round(Number(local.scoreToWin)) || 20,
    pointsCorrect: Math.round(Number(local.pointsCorrect)) || 3,
    pointsRevealed: Math.round(Number(local.pointsRevealed)) || 1,
    pointsSkip: Math.round(Number(local.pointsSkip)) || 0,
    secondsPerTeam: Math.round(Number(local.secondsPerTeam)) || 90,
    bufferSeconds: Math.round(Number(local.bufferSeconds)) || 10,
    skipPenaltySeconds: Math.round(Number(local.skipPenaltySeconds)) || 0,
    maxWrongGuesses: local.maxWrongGuesses,
    basePoints: local.basePoints,
    penaltyPerWrong: local.penaltyPerWrong,
  };
}

/**
 * Save to this teacher's account in Postgres first; the browser cache is only updated once the
 * server has the lesson, so a failed save never leaves a lesson that exists only on this device.
 */
async function saveLessonToAccount(lesson: WheelLesson): Promise<WheelLesson> {
  try {
    await requireServerTeacherAuth();
    const remote = await upsertLessonFn({ data: lessonPayload(lesson) });
    if (remote.id !== lesson.id) {
      deleteWheelLesson(lesson.id);
      deleteHangmanLesson(lesson.id);
    }
    writeWheelLessonCache(remote);
    if (remote.gameMode === "hangman") writeHangmanLessonCache(wheelLessonToHangman(remote));
    return remote;
  } catch (err) {
    if (isUnauthorizedError(err)) throw new TeacherAuthRequiredError();
    throw err;
  }
}

export async function persistLessonCloud(
  input: Omit<WheelLesson, "id" | "savedAt"> & { id?: string },
): Promise<WheelLesson> {
  return saveLessonToAccount(prepareWheelLesson(input));
}

/** Save a Hangman-page lesson to this teacher's account (stored as a hangman-mode lesson). */
export async function persistHangmanLessonCloud(
  input: Omit<HangmanLesson, "id" | "savedAt"> & { id?: string },
): Promise<HangmanLesson> {
  const remote = await saveLessonToAccount(hangmanLessonToWheel(prepareHangmanLesson(input)));
  return wheelLessonToHangman(remote);
}

/** Delete from this teacher's account first, then drop it from the browser cache. */
export async function deleteLessonCloud(id: string) {
  if (isLessonUuid(id)) {
    try {
      await requireServerTeacherAuth();
      await deleteLessonFn({ data: { id } });
    } catch (err) {
      if (isUnauthorizedError(err)) throw new TeacherAuthRequiredError();
      throw err;
    }
  }
  deleteWheelLesson(id);
  deleteHangmanLesson(id);
}
