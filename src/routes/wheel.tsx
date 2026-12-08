import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { AnswerRevealer } from "@/components/wheel/AnswerRevealer";
import { Fireworks } from "@/components/wheel/Fireworks";
import { RoundTimerBar } from "@/components/wheel/RoundTimerBar";
import { NameWheel } from "@/components/wheel/NameWheel";
import { PlayLeaderboard } from "@/components/wheel/PlayLeaderboard";
import { HangmanMatchIntro } from "@/components/hangman/HangmanMatchIntro";
import { HangmanMatchPlay } from "@/components/hangman/HangmanMatchPlay";
import { HangmanTurnBeat } from "@/components/hangman/HangmanTurnBeat";
import { SetupPanel } from "@/components/wheel/SetupPanel";
import { TeamToss } from "@/components/wheel/TeamToss";
import { LangFlag } from "@/components/LangFlag";
import {
  DEFAULT_FUSE,
  DEFAULT_WHEEL_SETTINGS,
  applyModeSettingsToDraft,
  loadFuseConfig,
  loadModeSettings,
  loadWheelSettings,
  saveWheelSettings,
  type FuseConfig,
  type WheelSettings,
} from "@/lib/game-settings";
import { isWheelGameModeId, type WheelGameModeId } from "@/lib/wheel-modes";
import { parseNames } from "@/lib/parse-names";
import {
  colorById,
  DEFAULT_TEAM_COLOR_IDS,
  MAX_TEAMS,
  padTeamRoster,
  perTeam,
  rainbowPaint,
  splitTeams,
  teamSlicePaint,
  type TeamCount,
} from "@/lib/team-colors";
import { filterWords } from "@/lib/vocab-filter";
import type { Word } from "@/lib/vocab-data";
import { effectiveWordBank, fetchWordBank, localWordBank } from "@/lib/word-bank-sync";
import { resolveImageSrc } from "@/lib/image-library";
import {
  allocateHangmanTeamWords,
  applyTeamHangmanGuess,
  beginPlayerStreak,
  newTeamHangmanProgress,
  nextActiveTeam,
  noteFirstPlayer,
  hangmanMatchWinSubtitle,
  hangmanTeamPlaces,
  hangmanTeamStandings,
  joinLabels,
  type HangmanStandingRow,
  type HangmanTeamPlace,
  type TeamHangmanProgress,
} from "@/lib/hangman-team-match";
import { hangmanPlayableWords } from "@/lib/hangman-words";
import { revealedWord } from "@/lib/hangman-engine";
import { pickPrompt, wheelPlayableWords } from "@/lib/wheel-prompt";
import {
  findPlayLesson,
  hangmanLessonToWheel,
  lessonsForPlayMode,
} from "@/lib/wheel-hangman-lessons";
import { lastHangmanLesson, rememberHangmanLessonId } from "@/lib/hangman-lessons";
import { hydrateTeacherCloud } from "@/lib/teacher-cloud";
import {
  readSessionNames,
  readSessionRoster,
  readWheelMatch,
  resetSessionNamesForDesk,
  writeSessionNames,
  writeSessionRoster,
  writeWheelMatch,
  clearWheelMatch,
} from "@/lib/teacher-session";
import {
  playAnswerReveal,
  playCorrect,
  playFanfare,
  playFireworks,
  playHint,
  playLetterCorrect,
  playLetterWrong,
  playMiss,
  playNameLock,
  playPegTick,
  playTimeout,
  playUrgentTick,
  playWhoosh,
  primeWheelAudio,
  stopSpinBed,
} from "@/lib/wheel-audio";
import { winnerIndex } from "@/lib/wheel-math";
import { buildRevealPlan, displayAnswer } from "@/lib/wheel-answer-reveal";
import { pointsForAnswer } from "@/lib/wheel-scoring";
import {
  nextCatchUpIndex,
  rankScores,
  reachedScoreToWin,
  shouldEndScoreMatch,
  shouldEndSoloScoreMatch,
  teamWinnerFromScores,
  type RankedEntry,
} from "@/lib/wheel-score-race";
import {
  applyCorrectEscape,
  applySkipPenalty,
  countAlive,
  displayBankSeconds,
  elapsedFromRoundClock,
  rankTimeBankContestants,
  roundClockSeconds,
  shouldEndTimeBankMatch,
  soleSurvivorIndex,
} from "@/lib/wheel-time-bank";
import { WheelPhysics } from "@/lib/wheel-physics";
import {
  lastWheelLesson,
  lessonToSettings,
  listWheelLessons,
  rememberWheelLessonId,
  type WheelLesson,
} from "@/lib/wheel-lessons";
import {
  canMarkAnswer,
  canRevealHint,
  canUnlockAnswer,
  sceneAfterMarked,
} from "@/lib/wheel-turn-flow";

export const Route = createFileRoute("/wheel")({
  validateSearch: (raw: Record<string, unknown>): { mode?: WheelGameModeId } => {
    const mode = raw["mode"];
    return isWheelGameModeId(mode) ? { mode } : {};
  },
  head: () => ({
    meta: [{ title: "Wheel of names — Vocablab" }],
  }),
  component: WheelPage,
});

/** Apply Activity-board mode choice onto lesson/global settings for this play session. */
function settingsForPlayMode(base: WheelSettings, mode: WheelGameModeId): WheelSettings {
  return applyModeSettingsToDraft(base, mode, loadModeSettings());
}

function readRequestedPlayMode(urlMode?: WheelGameModeId): WheelGameModeId | null {
  if (urlMode) return urlMode;
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem("vocablab.wheel.playMode");
    if (isWheelGameModeId(raw)) {
      sessionStorage.removeItem("vocablab.wheel.playMode");
      return raw;
    }
  } catch {
    /* ignore */
  }
  return null;
}

type TeamId = number;
type Scene =
  | "toss"
  | "hangmanIntro"
  | "wheel"
  | "spinning"
  | "landed"
  | "exiting"
  | "question"
  | "show"
  | "entering"
  | "hangman"
  | "hangmanBeat"
  | "winner";

type HangmanBeatPayload = {
  team: TeamId;
  playerName: string;
  letter: string;
  wrongCount: number;
  maxWrong: number;
  lost: boolean;
  /** Word finished in one go — other teams still get their first try. */
  solved?: boolean;
  nextTurn: TeamId;
  matchWinner?: TeamId | "draw" | null;
};
type ShowKind = "got" | "miss" | "timeout";
type Prompt = { word: Word; askFrench: boolean };
type Player = { name: string; team: TeamId };

const HANGMAN_ANSWER_HOLD_MS = 2000;

/** Prompt word colour on question and result — projector-readable azure. */
const WORD_AZURE = "oklch(0.56 0.13 236)";
/** Revealed answer + hint dots — same green as Got it. */
const ANSWER_GREEN = "oklch(0.55 0.11 160)";
/** Ask / feedback copy — elegant mid-tone navy. */
const ASK_NAVY = "oklch(0.44 0.075 255)";

const padRoster = padTeamRoster;

async function exitFullscreenIfActive() {
  if (!document.fullscreenElement) return;
  try {
    await document.exitFullscreen();
  } catch {
    /* unsupported or denied */
  }
}

function WheelPage() {
  const navigate = useNavigate();
  const { mode: modeFromUrl } = Route.useSearch();
  const [years, setYears] = useState<string[]>(["Year 7"]);
  const [terms, setTerms] = useState<string[]>(["Term 1"]);
  const [topics, setTopics] = useState<string[]>([]);
  const [difficulties, setDifficulties] = useState<string[]>([]);
  const [namesText, setNamesText] = useState("");
  const [teamsOn, setTeamsOn] = useState(false);
  const [teamCount, setTeamCount] = useState<TeamCount>(2);
  const [colorIds, setColorIds] = useState<string[]>([...DEFAULT_TEAM_COLOR_IDS]);
  const [roster, setRoster] = useState<string[][]>(() => padRoster([]));
  const [lessons, setLessons] = useState<WheelLesson[]>([]);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [saveNote, setSaveNote] = useState<string | null>(null);

  const [started, setStarted] = useState(false);
  /** Teams mode the live match was started with — Setup can diverge until Start. */
  const [matchTeamsOn, setMatchTeamsOn] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [scoresOpen, setScoresOpen] = useState(false);
  const [wheelHover, setWheelHover] = useState(false);
  const deskOpen = !started || panelOpen;
  const playing = started && !panelOpen;
  const paused = started && panelOpen;
  const [settings, setSettings] = useState<WheelSettings>(DEFAULT_WHEEL_SETTINGS);
  const activeLesson = lessons.find((l) => l.id === activeLessonId) ?? null;
  const otherModeLessonCount = useMemo(
    () => lessonsForPlayMode(settings.gameMode === "hangman" ? "basic" : "hangman").length,
    [lessons, settings.gameMode],
  );
  const [scene, setScene] = useState<Scene>("wheel");
  const [angle, setAngle] = useState(0);
  const [clickerDeg, setClickerDeg] = useState(0);
  const [picked, setPicked] = useState<Player | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [revealStep, setRevealStep] = useState(0);
  /** Full answer unlocked by teacher — gates Got it / Miss it and freezes the fuse. */
  const [answerOpen, setAnswerOpen] = useState(false);
  const [scores, setScores] = useState<number[]>(perTeam(0));
  const [playerScores, setPlayerScores] = useState<Record<string, number>>({});
  const [playerScoredAt, setPlayerScoredAt] = useState<Record<string, number>>({});
  const [teamScoredAt, setTeamScoredAt] = useState<number[]>(perTeam(0));
  const [teamSpins, setTeamSpins] = useState<number[]>(perTeam(0));
  const [playerSpins, setPlayerSpins] = useState<Record<string, number>>({});
  const [banks, setBanks] = useState<number[]>(perTeam(90));
  const [teamEliminated, setTeamEliminated] = useState<boolean[]>(perTeam(false));
  const [teamInBuffer, setTeamInBuffer] = useState<boolean[]>(perTeam(false));
  const [playerBanks, setPlayerBanks] = useState<Record<string, number>>({});
  const [playerEliminated, setPlayerEliminated] = useState<Record<string, boolean>>({});
  const [playerInBuffer, setPlayerInBuffer] = useState<Record<string, boolean>>({});
  const [eliminationOrder, setEliminationOrder] = useState<string[]>([]);
  const [roundClockStart, setRoundClockStart] = useState(0);
  const [turn, setTurn] = useState<TeamId>(0);
  const [winner, setWinner] = useState<TeamId | "draw" | null>(null);
  const [soloPodium, setSoloPodium] = useState<RankedEntry[] | null>(null);
  const [scoreBurst, setScoreBurst] = useState<TeamId | null>(null);
  const [scoreFly, setScoreFly] = useState<{
    target: TeamId;
    value: number;
    player: string;
  } | null>(null);
  const [tossWinner, setTossWinner] = useState<TeamId>(0);
  const [usedWordIds, setUsedWordIds] = useState<Set<string>>(new Set());
  const [fuse, setFuse] = useState<FuseConfig>(DEFAULT_FUSE);
  const [fuseLeft, setFuseLeft] = useState<number | null>(null);
  const [showKind, setShowKind] = useState<ShowKind | null>(null);
  const [showPts, setShowPts] = useState(0);
  const [matchEnding, setMatchEnding] = useState(false);
  const [wheelSpunNames, setWheelSpunNames] = useState<Record<string, boolean>>({});
  const [teamHangmanProgress, setTeamHangmanProgress] = useState<TeamHangmanProgress | null>(
    null,
  );
  const [firstToReachTarget, setFirstToReachTarget] = useState<number | null>(null);
  const [hangmanPopKey, setHangmanPopKey] = useState<string | null>(null);
  const [hangmanShake, setHangmanShake] = useState(false);
  /** Keyboard locked while the answer is shown, before the next page. */
  const [hangmanAdvancing, setHangmanAdvancing] = useState(false);
  const hangmanAdvanceTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (hangmanAdvanceTimer.current != null) window.clearTimeout(hangmanAdvanceTimer.current);
    },
    [],
  );
  const [hangmanBeat, setHangmanBeat] = useState<HangmanBeatPayload | null>(null);
  const [hangmanPendingWinner, setHangmanPendingWinner] = useState<TeamId | "draw" | null>(
    null,
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [bankWords, setBankWords] = useState<Word[]>(() => localWordBank());

  const angleRef = useRef(0);
  const displayedAngleRef = useRef(0);
  const displayedClickerRef = useRef(0);
  const physicsRef = useRef<WheelPhysics | null>(null);
  const landRef = useRef<(deg: number) => void>(() => {});
  const panelRef = useRef<HTMLElement>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const banksRef = useRef(banks);
  const teamEliminatedRef = useRef(teamEliminated);
  const teamInBufferRef = useRef(teamInBuffer);
  const playerBanksRef = useRef(playerBanks);
  const playerEliminatedRef = useRef(playerEliminated);
  const playerInBufferRef = useRef(playerInBuffer);
  const eliminationOrderRef = useRef(eliminationOrder);
  const roundClockStartRef = useRef(roundClockStart);
  const fuseLeftRef = useRef(fuseLeft);
  const sceneRef = useRef(scene);
  const turnRef = useRef(turn);
  const scoresRef = useRef(scores);
  const playerScoresRef = useRef(playerScores);
  const playerScoredAtRef = useRef(playerScoredAt);
  const teamSpinsRef = useRef(teamSpins);
  const playerSpinsRef = useRef(playerSpins);
  const fuseHandled = useRef(false);
  const fuseArmed = useRef(false);
  const lastKidRef = useRef<string | null>(null);
  const wheelSpunNamesRef = useRef(wheelSpunNames);
  wheelSpunNamesRef.current = wheelSpunNames;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const poolRef = useRef<Word[]>([]);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const usedWordIdsRef = useRef(usedWordIds);
  usedWordIdsRef.current = usedWordIds;
  const teamHangmanProgressRef = useRef(teamHangmanProgress);
  teamHangmanProgressRef.current = teamHangmanProgress;
  const firstToReachTargetRef = useRef(firstToReachTarget);
  firstToReachTargetRef.current = firstToReachTarget;
  const teamCountRef = useRef(teamCount);
  teamCountRef.current = teamCount;
  const endShowTimer = useRef<number | null>(null);
  const endShowArmed = useRef(false);
  banksRef.current = banks;
  teamEliminatedRef.current = teamEliminated;
  teamInBufferRef.current = teamInBuffer;
  playerBanksRef.current = playerBanks;
  playerEliminatedRef.current = playerEliminated;
  playerInBufferRef.current = playerInBuffer;
  eliminationOrderRef.current = eliminationOrder;
  roundClockStartRef.current = roundClockStart;
  fuseLeftRef.current = fuseLeft;
  sceneRef.current = scene;
  turnRef.current = turn;
  scoresRef.current = scores;
  playerScoresRef.current = playerScores;
  playerScoredAtRef.current = playerScoredAt;
  teamSpinsRef.current = teamSpins;
  playerSpinsRef.current = playerSpins;
  const deskOpenRef = useRef(deskOpen);
  deskOpenRef.current = deskOpen;
  const startedRef = useRef(started);
  startedRef.current = started;
  const panelOpenRef = useRef(panelOpen);
  panelOpenRef.current = panelOpen;
  const answerOpenRef = useRef(answerOpen);
  answerOpenRef.current = answerOpen;
  const keyboardActionsRef = useRef({
    spin: () => {},
    nextAfterShow: () => {},
    playLanded: () => {},
    skipLanded: () => {},
    skipQuestion: () => {},
    skipHangmanTurnFromLanded: () => {},
    revealHint: () => {},
    unlockAnswer: () => {},
    markCorrect: () => {},
    markMiss: () => {},
    toggleFullscreen: async () => {},
    exitGame: () => {},
  });

  const matchHydrated = useRef(false);

  useEffect(() => {
    setNamesText(readSessionNames());
    setRoster(readSessionRoster());
    const boot = lastWheelLesson();
    let nextSettings = boot ? lessonToSettings(boot) : loadWheelSettings();
    setLessons(lessonsForPlayMode(nextSettings.gameMode));
    void hydrateTeacherCloud()
      .then(() => setLessons(lessonsForPlayMode(settingsRef.current.gameMode)))
      .catch(() => {});
    let cancelled = false;
    void fetchWordBank().then((words) => {
      if (!cancelled) setBankWords(words);
    });
    const requested = readRequestedPlayMode(modeFromUrl);
    if (requested) {
      nextSettings = settingsForPlayMode(nextSettings, requested);
      saveWheelSettings(nextSettings);
      setLessons(lessonsForPlayMode(requested));
    }
    if (nextSettings.gameMode === "hangman") setTeamsOn(true);

    const bootLesson =
      nextSettings.gameMode === "hangman"
        ? (() => {
            const hang = lastHangmanLesson();
            return hang ? hangmanLessonToWheel(hang) : boot?.gameMode === "hangman" ? boot : null;
          })()
        : boot;
    if (bootLesson) {
      setYears(bootLesson.years);
      setTerms(bootLesson.terms);
      setTopics(bootLesson.topics);
      setDifficulties(bootLesson.difficulties);
      setActiveLessonId(bootLesson.id);
    }
    const match = readWheelMatch();
    if (match?.started) {
      const stamped = match.gameMode;
      const conflict =
        requested != null &&
        ((stamped != null && stamped !== requested) ||
          (stamped == null && requested === "time"));
      if (conflict) {
        clearWheelMatch();
        setStarted(false);
        setWinner(null);
        setSoloPodium(null);
        setScene("wheel");
        setPanelOpen(true);
      } else {
        if (stamped && stamped !== nextSettings.gameMode) {
          nextSettings = settingsForPlayMode(nextSettings, stamped);
          saveWheelSettings(nextSettings);
        }
        setStarted(true);
        setMatchTeamsOn(match.matchTeamsOn);
        setTeamsOn(match.teamsOn);
        setTeamCount(match.teamCount);
        setTurn(match.turn as TeamId);
        setScores(match.scores);
        setPlayerScores(match.playerScores);
        setPlayerScoredAt(match.playerScoredAt);
        setTeamScoredAt(match.teamScoredAt);
        setTeamSpins(match.teamSpins);
        setPlayerSpins(match.playerSpins);
        setBanks(match.banks);
        setTeamEliminated(match.teamEliminated);
        setTeamInBuffer(match.teamInBuffer);
        setPlayerBanks(match.playerBanks);
        setPlayerEliminated(match.playerEliminated);
        setPlayerInBuffer(match.playerInBuffer);
        setEliminationOrder(match.eliminationOrder);
        setWheelSpunNames(match.wheelSpunNames ?? {});
        wheelSpunNamesRef.current = match.wheelSpunNames ?? {};
        if (match.gameMode === "hangman") setTeamsOn(true);
        if (match.teamHangmanProgress) {
          teamHangmanProgressRef.current = match.teamHangmanProgress;
          setTeamHangmanProgress(match.teamHangmanProgress);
          setTurn(match.teamHangmanProgress.turn as TeamId);
        }
        setUsedWordIds(new Set(match.usedWordIds));
        if (match.colorIds.length >= 2) {
          setColorIds(
            DEFAULT_TEAM_COLOR_IDS.map((fallback, i) => match.colorIds[i] ?? fallback),
          );
        }
        if (match.soloPodium?.length) {
          setSoloPodium(match.soloPodium);
          setWinner(null);
          setScene("winner");
        } else if (match.winner === "draw" || typeof match.winner === "number") {
          setWinner(match.winner === "draw" ? "draw" : (match.winner as TeamId));
          setSoloPodium(null);
          setScene("winner");
        } else {
          setWinner(null);
          setSoloPodium(null);
          setScene("wheel");
        }
        setPanelOpen(false);
        setPicked(null);
        setPrompt(null);
        setRevealStep(0);
      }
    }

    setSettings(nextSettings);
    matchHydrated.current = true;
    return () => {
      cancelled = true;
    };
  }, [modeFromUrl]);

  useEffect(() => {
    if (!matchHydrated.current || !started) return;
    writeWheelMatch({
      v: 1,
      started: true,
      gameMode: settings.gameMode,
      matchTeamsOn,
      teamsOn,
      teamCount,
      turn,
      scores,
      playerScores,
      playerScoredAt,
      teamScoredAt,
      teamSpins,
      playerSpins,
      banks,
      teamEliminated,
      teamInBuffer,
      playerBanks,
      playerEliminated,
      playerInBuffer,
      eliminationOrder,
      wheelSpunNames,
      teamHangmanProgress:
        settings.gameMode === "hangman" ? teamHangmanProgressRef.current : null,
      usedWordIds: [...usedWordIds],
      colorIds,
      winner,
      soloPodium,
    });
  }, [
    started,
    settings.gameMode,
    matchTeamsOn,
    teamsOn,
    teamCount,
    turn,
    scores,
    playerScores,
    playerScoredAt,
    teamScoredAt,
    teamSpins,
    playerSpins,
    banks,
    teamEliminated,
    teamInBuffer,
    playerBanks,
    playerEliminated,
    playerInBuffer,
    eliminationOrder,
    wheelSpunNames,
    teamHangmanProgress,
    usedWordIds,
    colorIds,
    winner,
    soloPodium,
  ]);

  const wordBank = useMemo(() => effectiveWordBank(bankWords), [bankWords]);

  const hangmanMatch = settings.gameMode === "hangman";
  /** Team roster + split wheel (hangman is always teams). */
  const teamsPlay = hangmanMatch || teamsOn;

  const pool = useMemo(() => {
    const matched = filterWords(wordBank, {
      years,
      terms,
      topics,
      difficulties,
    });
    const playable = hangmanMatch ? hangmanPlayableWords(matched) : wheelPlayableWords(matched);
    const excluded = new Set(activeLesson?.excludedWordIds ?? []);
    return excluded.size ? playable.filter((w) => !excluded.has(w.id)) : playable;
  }, [wordBank, years, terms, topics, difficulties, activeLesson?.excludedWordIds, hangmanMatch]);

  poolRef.current = pool;

  useEffect(() => {
    setLessons(lessonsForPlayMode(settings.gameMode));
    if (settings.gameMode === "hangman") setTeamsOn(true);
  }, [settings.gameMode]);

  const allNames = useMemo(() => parseNames(namesText), [namesText]);

  useEffect(() => {
    if (!teamsPlay) return;
    const joined = roster.slice(0, teamCount).flat().join("\n");
    setNamesText((cur) => {
      if (cur === joined) return cur;
      writeSessionNames(joined);
      return joined;
    });
  }, [roster, teamCount, teamsPlay]);

  const players = useMemo<Player[]>(() => {
    if (!teamsPlay) return allNames.map((name) => ({ name, team: 0 }));
    const seen = new Set<string>();
    const list: Player[] = [];
    for (let t = 0; t < teamCount; t++) {
      for (const name of roster[t] ?? []) {
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ name, team: t });
      }
    }
    return list;
  }, [allNames, roster, teamCount, teamsPlay]);

  const palettes = useMemo(
    () => colorIds.slice(0, teamCount).map((id) => colorById(id)),
    [colorIds, teamCount],
  );

  const roundMatch = settings.gameMode === "round";
  const timeBankMatch = started && settings.gameMode === "time";
  const rosterOnce = settings.removeFromWheelAfterTurn;
  const spinTurn =
    hangmanMatch && teamHangmanProgress != null
      ? (teamHangmanProgress.turn as TeamId)
      : turn;

  const wheelPlayers = useMemo(() => {
    const hangmanPlayed = teamHangmanProgress?.playedNames ?? {};
    const stillOnWheel = (p: Player) => {
      if (!rosterOnce) return true;
      if (hangmanMatch) return !hangmanPlayed[p.name] && !wheelSpunNames[p.name];
      return !wheelSpunNames[p.name];
    };
    if (!teamsPlay) {
      let pool = players.filter(stillOnWheel);
      if (started && settings.gameMode === "time") {
        pool = pool.filter((p) => !playerEliminated[p.name]);
      }
      return pool;
    }
    return players.filter(
      (p) =>
        p.team === spinTurn &&
        stillOnWheel(p) &&
        !(started && settings.gameMode === "time" && teamEliminated[p.team]),
    );
  }, [
    players,
    teamsPlay,
    spinTurn,
    started,
    settings.gameMode,
    playerEliminated,
    teamEliminated,
    wheelSpunNames,
    teamHangmanProgress,
    rosterOnce,
    hangmanMatch,
  ]);

  const playersRef = useRef(players);
  playersRef.current = players;

  const rosterColorIndex = useMemo(
    () => new Map(players.map((p, i) => [p.name, i])),
    [players],
  );
  const teamShadeIndex = useMemo(() => {
    const m = new Map<string, number>();
    for (let t = 0; t < teamCount; t++) {
      let shade = 0;
      for (const p of players) {
        if (p.team === t) m.set(p.name, shade++);
      }
    }
    return m;
  }, [players, teamCount]);
  const nameColorIndex = useMemo(
    () => new Map(allNames.map((name, i) => [name, i])),
    [allNames],
  );

  const slices = useMemo(() => {
    const list = wheelPlayers.length ? wheelPlayers : [{ name: "Add names", team: spinTurn }];
    if (teamsPlay) {
      const palette = palettes[spinTurn] ?? palettes[0]!;
      return list.map((p) => ({
        name: p.name,
        ...teamSlicePaint(palette, teamShadeIndex.get(p.name) ?? 0),
      }));
    }
    return list.map((p) => ({
      name: p.name,
      ...rainbowPaint(rosterColorIndex.get(p.name) ?? 0),
    }));
  }, [palettes, teamsPlay, spinTurn, wheelPlayers, teamShadeIndex, rosterColorIndex]);

  const idleSlices = useMemo(() => {
    if (teamsPlay) {
      if (!players.length) {
        return Array.from({ length: 8 }, (_, i) => ({ name: "", ...rainbowPaint(i) }));
      }
      // Same paint as the team name pills: each kid keeps their team colour on the disc.
      const shadeAt = new Map<number, number>();
      return players
        .filter((p) => !(started && settings.gameMode === "time" && teamEliminated[p.team]))
        .map((p) => {
          const i = shadeAt.get(p.team) ?? 0;
          shadeAt.set(p.team, i + 1);
          const palette = palettes[p.team] ?? palettes[0]!;
          return { name: p.name, ...teamSlicePaint(palette, i) };
        });
    }
    const names =
      started && settings.gameMode === "time"
        ? allNames.filter((n) => !playerEliminated[n])
        : allNames;
    if (!names.length) {
      return Array.from({ length: 8 }, (_, i) => ({ name: "", ...rainbowPaint(i) }));
    }
    return names.map((name) => ({ name, ...rainbowPaint(nameColorIndex.get(name) ?? 0) }));
  }, [
    allNames,
    palettes,
    players,
    teamsPlay,
    started,
    settings.gameMode,
    playerEliminated,
    teamEliminated,
    nameColorIndex,
  ]);

  const onDisc =
    scene === "wheel" ||
    scene === "spinning" ||
    scene === "landed" ||
    scene === "exiting" ||
    scene === "entering";

  /** Setup shows the pasted class; play uses the live turn disc. */
  const wheelSlices = started ? slices : idleSlices;

  const canStart =
    Boolean(activeLessonId) &&
    pool.length > 0 &&
    (!hangmanMatch || pool.length >= teamCount) &&
    (teamsPlay
      ? roster.slice(0, teamCount).every((col) => col.length > 0)
      : allNames.length > 0);

  const startHint = useMemo(() => {
    if (canStart) return null;
    if (!activeLessonId) return "Choose a saved lesson to load vocabulary.";
    if (pool.length === 0) {
      return "No words match this lesson — adjust filters in Create or add vocabulary.";
    }
    if (hangmanMatch && pool.length < teamCount) {
      return `Need at least ${teamCount} playable words for ${teamCount} teams.`;
    }
    if (teamsPlay && !roster.slice(0, teamCount).every((col) => col.length > 0)) {
      return "Add at least one name to each team.";
    }
    if (!allNames.length) return "Add at least one name.";
    return null;
  }, [
    canStart,
    activeLessonId,
    pool.length,
    teamsPlay,
    hangmanMatch,
    roster,
    teamCount,
    allNames.length,
    players.length,
  ]);

  const showPlayWheel = playing && onDisc;
  /** Class round: last name — no spin, so hide the one-slice disc. */
  const soleWheelPick =
    rosterOnce &&
    !hangmanMatch &&
    started &&
    wheelPlayers.length === 1 &&
    (scene === "wheel" || scene === "landed");
  /** A name is chosen: the greeting replaces the disc until the next spin. */
  const turnGreeting = started && picked != null && (scene === "landed" || scene === "exiting");
  const showWheel = (!started || onDisc || paused) && !soleWheelPick && !turnGreeting;
  const namesVisible = scene !== "exiting";
  const wheelMotion = showPlayWheel
    ? scene === "exiting"
      ? "exit"
      : scene === "entering"
        ? "enter"
        : null
    : null;

  // Refresh lesson list when the desk opens (teacher may have just saved one).
  useEffect(() => {
    if (!deskOpen) return;
    setLessons(lessonsForPlayMode(settingsRef.current.gameMode));
  }, [deskOpen]);

  useEffect(() => {
    if (!paused) return;
    const onDown = (e: PointerEvent) => {
      const node = e.target as Node;
      if (panelRef.current?.contains(node)) return;
      if (tabRef.current?.contains(node)) return;
      setPanelOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [paused]);

  const finishMatch = useCallback(
    (nextScores: number[]) => {
      const slice = nextScores.slice(0, teamCount);
      setSoloPodium(null);
      setWinner(teamWinnerFromScores(slice) as TeamId | "draw");
      setScene("winner");
    },
    [teamCount],
  );

  const finishHangmanMatch = useCallback((result: TeamId | "draw") => {
    setSoloPodium(null);
    setWinner(result);
    setScene("winner");
    void playFanfare();
    window.setTimeout(() => void playFireworks(), 180);
  }, []);

  const finishSoloMatch = useCallback((nextScores: Record<string, number>, names: string[]) => {
    const podium = rankScores(names.map((id) => ({ id, score: nextScores[id] ?? 0 })));
    setWinner(null);
    setSoloPodium(podium);
    setScene("winner");
  }, []);

  const finishTimeBankTeamMatch = useCallback(() => {
    const elim = teamEliminatedRef.current.slice(0, teamCount);
    const survivor = soleSurvivorIndex(elim);
    setSoloPodium(null);
    setWinner(survivor == null ? "draw" : (survivor as TeamId));
    setScene("winner");
  }, [teamCount]);

  const finishTimeBankSoloMatch = useCallback((names: string[]) => {
    const ranked = rankTimeBankContestants(
      names.map((id) => ({
        id,
        bank: playerBanksRef.current[id] ?? 0,
        eliminated: Boolean(playerEliminatedRef.current[id]),
      })),
      eliminationOrderRef.current,
    );
    // Only survivors and kids with at least one correct answer make the final board.
    const earned = ranked.filter(
      (row) => !row.eliminated || playerScoredAtRef.current[row.id] != null,
    );
    const podium = earned.length ? earned : ranked;
    setWinner(null);
    setSoloPodium(
      podium.map((row, i) => ({
        id: row.id,
        score: Math.round(row.bank),
        place: i + 1,
      })),
    );
    setScene("winner");
  }, []);

  const eliminateContestant = useCallback(
    (who: Player) => {
      if (teamsOn) {
        const next = [...teamEliminatedRef.current];
        if (next[who.team]) return;
        next[who.team] = true;
        teamEliminatedRef.current = next;
        setTeamEliminated(next);
        const id = String(who.team);
        const order = [...eliminationOrderRef.current, id];
        eliminationOrderRef.current = order;
        setEliminationOrder(order);
      } else {
        if (playerEliminatedRef.current[who.name]) return;
        const next = { ...playerEliminatedRef.current, [who.name]: true };
        playerEliminatedRef.current = next;
        setPlayerEliminated(next);
        const order = [...eliminationOrderRef.current, who.name];
        eliminationOrderRef.current = order;
        setEliminationOrder(order);
      }
    },
    [teamsOn],
  );

  const openShowRef = useRef<((kind: ShowKind, pts: number) => void) | null>(null);

  useEffect(() => {
    if (scene !== "question") return;
    fuseHandled.current = false;
    fuseArmed.current = false;
    setAnswerOpen(false);
    if (timeBankMatch && picked) {
      const bank = teamsOn
        ? (banksRef.current[picked.team] ?? 0)
        : (playerBanksRef.current[picked.name] ?? 0);
      const inBuf = teamsOn
        ? Boolean(teamInBufferRef.current[picked.team])
        : Boolean(playerInBufferRef.current[picked.name]);
      const secs = roundClockSeconds(bank, settings.bufferSeconds, inBuf);
      roundClockStartRef.current = secs;
      setRoundClockStart(secs);
      setFuse({ enabled: true, seconds: Math.max(1, Math.round(secs) || 1) });
      setFuseLeft(secs);
      if (secs <= 0 && picked) {
        // No time left on the round clock — treat as timeout elimination.
        window.setTimeout(() => {
          if (fuseHandled.current) return;
          fuseHandled.current = true;
          eliminateContestant(picked);
          void playTimeout();
          openShowRef.current?.("timeout", 0);
        }, 0);
      }
      return;
    }
    const cfg = loadFuseConfig();
    setFuse(cfg);
    setFuseLeft(cfg.enabled ? cfg.seconds : null);
    roundClockStartRef.current = 0;
    setRoundClockStart(0);
  }, [scene, picked, timeBankMatch, teamsOn, settings.bufferSeconds, eliminateContestant]);

  useEffect(() => {
    if (scene !== "question") return;
    const fuseOn = timeBankMatch || fuse.enabled;
    if (!fuseOn || panelOpen) return;
    // Reveal freezes the clock — presumed the kid already said the word.
    if (answerOpen) return;
    const id = window.setInterval(() => {
      setFuseLeft((prev) => {
        if (prev == null) return prev;
        return Math.max(0, prev - 0.05);
      });
    }, 50);
    return () => window.clearInterval(id);
  }, [scene, fuse.enabled, panelOpen, answerOpen, picked, timeBankMatch]);

  useEffect(() => {
    if (scene !== "question") return;
    const fuseOn = timeBankMatch || fuse.enabled;
    if (!fuseOn) return;
    if (answerOpen) return;
    if (fuseLeft == null) return;
    if (fuseLeft > 0) {
      fuseArmed.current = true;
      return;
    }
    if (!fuseArmed.current || fuseHandled.current) return;
    fuseHandled.current = true;
    void playTimeout();
    if (timeBankMatch && picked) {
      eliminateContestant(picked);
    }
    openShowRef.current?.("timeout", 0);
  }, [fuseLeft, scene, fuse.enabled, answerOpen, timeBankMatch, picked, eliminateContestant]);

  const lastUrgent = useRef(11);
  useEffect(() => {
    if (!timeBankMatch || scene !== "question" || panelOpen || answerOpen) {
      lastUrgent.current = 11;
      return;
    }
    const remaining = fuseLeft ?? 0;
    const sec = Math.ceil(remaining);
    if (remaining > 10 || remaining <= 0) {
      lastUrgent.current = 11;
      return;
    }
    if (sec < lastUrgent.current) {
      lastUrgent.current = sec;
      void playUrgentTick();
    }
  }, [fuseLeft, timeBankMatch, scene, panelOpen, answerOpen]);

  useEffect(() => {
    const sim = new WheelPhysics(Math.max(1, slices.length), {
      onFrame: (frame) => {
        angleRef.current = frame.angleDeg;
        if (Math.abs(frame.angleDeg - displayedAngleRef.current) > 0.05) {
          displayedAngleRef.current = frame.angleDeg;
          setAngle(frame.angleDeg);
        }
        if (Math.abs(frame.clickerDeg - displayedClickerRef.current) > 0.05) {
          displayedClickerRef.current = frame.clickerDeg;
          setClickerDeg(frame.clickerDeg);
        }
      },
      onClickerHits: (fractions, speed, dt) => {
        if (deskOpenRef.current) return;
        for (const frac of fractions) {
          // Hit at `frac` through the frame — schedule back from now, not forward with jitter.
          void playPegTick(speed, (frac - 1) * dt);
        }
      },
      onRest: (deg) => {
        stopSpinBed();
        landRef.current(deg);
      },
    });
    physicsRef.current = sim;
    if (!started) sim.idle();
    return () => {
      sim.destroy();
      physicsRef.current = null;
    };
    // One simulator for the page; peg count and idle/freeze sync below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    physicsRef.current?.setPegCount(Math.max(1, wheelSlices.length));
  }, [wheelSlices.length]);

  useEffect(() => {
    const sim = physicsRef.current;
    if (!sim) return;
    if (!started) {
      if (wheelHover) sim.freeze();
      else sim.idle();
      return;
    }
    if (panelOpen) {
      if (scene === "spinning") {
        stopSpinBed();
        sim.pause?.();
      } else sim.freeze();
      return;
    }
    if (scene === "spinning") {
      sim.resume?.();
      return;
    }
    sim.freeze();
  }, [started, panelOpen, scene, wheelHover]);

  function syncNamesIntoTeams(text: string, count = teamCount) {
    const next = padRoster(splitTeams(parseNames(text), count));
    setRoster(next);
    writeSessionRoster(next);
  }

  function handleNames(text: string) {
    setNamesText(text);
    writeSessionNames(text);
    if (!teamsOn) return;
    const names = parseNames(text);
    const nameSet = new Set(names);
    setRoster((prev) => {
      const kept = prev.map((col) => col.filter((n) => nameSet.has(n)));
      const assigned = new Set(kept.flat());
      const next = kept.map((col) => [...col]);
      for (const name of names) {
        if (assigned.has(name)) continue;
        let smallest = 0;
        for (let i = 1; i < teamCount; i++) {
          if ((next[i]?.length ?? 0) < (next[smallest]?.length ?? 0)) smallest = i;
        }
        next[smallest]!.push(name);
      }
      const padded = padRoster(next);
      writeSessionRoster(padded);
      return padded;
    });
  }

  function toggleTeams() {
    if (settings.gameMode === "hangman") return;
    if (!teamsOn) {
      setTeamCount(2);
      syncNamesIntoTeams(namesText, 2);
    }
    setTeamsOn((on) => !on);
  }

  function changeTeamCount(n: TeamCount) {
    setTeamCount(n);
    syncNamesIntoTeams(namesText, n);
  }

  function dropName(name: string, to: number) {
    setRoster((prev) => {
      if (to < 0 || to >= teamCount) return prev;
      if (prev[to]?.includes(name)) return prev;
      const next = padRoster(
        prev.map((col, i) => {
          const without = col.filter((n) => n !== name);
          if (i === to) return [...without, name];
          return without;
        }),
      );
      writeSessionRoster(next);
      return next;
    });
  }

  function pasteTeam(team: number, text: string) {
    const names = parseNames(text);
    setRoster((prev) => {
      const next = padRoster(
        prev.map((col, i) => {
          if (i === team) return names;
          return col.filter((n) => !names.includes(n));
        }),
      );
      writeSessionRoster(next);
      return next;
    });
  }

  function setColorId(team: number, id: string) {
    setColorIds((prev) => {
      const next = [...prev];
      next[team] = id;
      return next;
    });
  }

  function flashNote(text: string) {
    setSaveNote(text);
    window.setTimeout(() => setSaveNote((cur) => (cur === text ? null : cur)), 2600);
  }

  function stopMatch() {
    clearHangmanAdvance();
    setStarted(false);
    setMatchTeamsOn(false);
    setPanelOpen(true);
    setScene("wheel");
    setPicked(null);
    setPrompt(null);
    setRevealStep(0);
    setScores(perTeam(0));
    setPlayerScores({});
    setPlayerScoredAt({});
    setTeamScoredAt(perTeam(0));
    setTeamSpins(perTeam(0));
    setPlayerSpins({});
    setBanks(perTeam(90));
    setTeamEliminated(perTeam(false));
    setTeamInBuffer(perTeam(false));
    setPlayerBanks({});
    setPlayerEliminated({});
    setPlayerInBuffer({});
    setEliminationOrder([]);
    setRoundClockStart(0);
    setWinner(null);
    setSoloPodium(null);
    setMatchEnding(false);
    setUsedWordIds(new Set());
    lastKidRef.current = null;
    setWheelSpunNames({});
    wheelSpunNamesRef.current = {};
    setTeamHangmanProgress(null);
    teamHangmanProgressRef.current = null;
    setFirstToReachTarget(null);
    angleRef.current = 0;
    setAngle(0);
    setClickerDeg(0);
    physicsRef.current?.reset(0);
    physicsRef.current?.idle();
    if (endShowTimer.current != null) {
      window.clearTimeout(endShowTimer.current);
      endShowTimer.current = null;
    }
    endShowArmed.current = false;
    clearWheelMatch();
  }

  function resumeGame() {
    if (!started) return;
    if (teamsOn !== matchTeamsOn) setTeamsOn(matchTeamsOn);
    setPanelOpen(false);
  }

  function loadLesson(id: string) {
    const mode = settingsRef.current.gameMode;
    const found =
      lessons.find((s) => s.id === id) ?? findPlayLesson(id, mode);
    if (!found || found.id === activeLessonId) return;
    if (mode === "hangman") rememberHangmanLessonId(found.id);
    else rememberWheelLessonId(found.id);
    setYears(found.years);
    setTerms(found.terms);
    setTopics(found.topics);
    setDifficulties(found.difficulties);
    // Keep the Activity-card mode (Time bank vs Standard). Lessons own the
    // word pool; Start used to call lessonToSettings alone and wiped Time bank.
    const next = applyModeSettingsToDraft(
      lessonToSettings(found),
      settings.gameMode,
      loadModeSettings(),
    );
    setSettings(next);
    saveWheelSettings(next);
    setActiveLessonId(found.id);
    setLessons(lessonsForPlayMode(mode));
    flashNote(`Loaded “${found.title}”`);
    stopMatch();
  }

  function resetDesk() {
    resetSessionNamesForDesk();
    setNamesText(readSessionNames());
    setTeamsOn(settingsRef.current.gameMode === "hangman");
    setTeamCount(2);
    setColorIds([...DEFAULT_TEAM_COLOR_IDS]);
    setRoster(readSessionRoster());
    // Keep the loaded lesson — only clear the class list / teams.
    stopMatch();
  }

  function startGame() {
    if (!canStart || !activeLesson) return;
    const next = applyModeSettingsToDraft(
      lessonToSettings(activeLesson),
      settings.gameMode,
      loadModeSettings(),
    );
    saveWheelSettings(next);
    setSettings(next);
    const teamsForMatch = hangmanMatch || teamsOn;
    if (next.gameMode === "hangman") setTeamsOn(true);
    setStarted(true);
    setMatchTeamsOn(teamsForMatch);
    setPanelOpen(false);
    setPicked(null);
    setPrompt(null);
    setRevealStep(0);
    setScores(Array.from({ length: MAX_TEAMS }, () => 0));
    setPlayerScores({});
    setPlayerScoredAt({});
    setTeamScoredAt(perTeam(0));
    setTeamSpins(perTeam(0));
    setPlayerSpins({});
    setBanks(Array.from({ length: MAX_TEAMS }, () => next.secondsPerTeam));
    banksRef.current = Array.from({ length: MAX_TEAMS }, () => next.secondsPerTeam);
    setTeamEliminated(perTeam(false));
    setTeamInBuffer(perTeam(false));
    const soloBank: Record<string, number> = {};
    for (const p of players) soloBank[p.name] = next.secondsPerTeam;
    setPlayerBanks(soloBank);
    playerBanksRef.current = soloBank;
    setPlayerEliminated({});
    playerEliminatedRef.current = {};
    setPlayerInBuffer({});
    playerInBufferRef.current = {};
    setEliminationOrder([]);
    eliminationOrderRef.current = [];
    setRoundClockStart(0);
    teamEliminatedRef.current = perTeam(false);
    teamInBufferRef.current = perTeam(false);
    setWinner(null);
    setSoloPodium(null);
    setMatchEnding(false);
    setUsedWordIds(new Set());
    setWheelSpunNames({});
    wheelSpunNamesRef.current = {};
    setTeamHangmanProgress(null);
    teamHangmanProgressRef.current = null;
    setFirstToReachTarget(null);
    firstToReachTargetRef.current = null;
    lastKidRef.current = null;
    angleRef.current = 0;
    setAngle(0);
    physicsRef.current?.reset(0);

    const firstTeam = teamsForMatch ? (Math.floor(Math.random() * teamCount) as TeamId) : 0;

    if (next.gameMode === "hangman") {
      const alloc = allocateHangmanTeamWords(
        poolRef.current,
        next.askDirection,
        next.maxWrongGuesses,
        teamCountRef.current,
      );
      if (!alloc) {
        flashNote(`Need at least ${teamCountRef.current} playable words in this lesson.`);
        setStarted(false);
        setPanelOpen(true);
        return;
      }
      const progress = { ...newTeamHangmanProgress(alloc.states), turn: firstTeam };
      teamHangmanProgressRef.current = progress;
      setTeamHangmanProgress(progress);
      const used = new Set(alloc.usedWordIds);
      usedWordIdsRef.current = used;
      setUsedWordIds(used);
    }

    setHangmanBeat(null);
    setHangmanPendingWinner(null);

    if (teamsForMatch) {
      setTossWinner(firstTeam);
      setTurn(firstTeam);
      setScene(next.gameMode === "hangman" ? "hangmanIntro" : "toss");
    } else {
      setTurn(0);
      setScene("wheel");
    }
  }

  function passTurn(from: TeamId, spins = teamSpinsRef.current): TeamId | null {
    const n = teamCount;
    const sliceSpins = spins.slice(0, n);
    const sliceScores = scoresRef.current.slice(0, n);
    if (
      !timeBankMatch &&
      settings.winMode === "score" &&
      reachedScoreToWin(sliceScores, settings.scoreToWin)
    ) {
      const catchUp = nextCatchUpIndex(from, sliceSpins);
      return catchUp == null ? null : (catchUp as TeamId);
    }
    for (let step = 1; step <= n; step++) {
      const next = (from + step) % n;
      if (!timeBankMatch || !teamEliminatedRef.current[next]) return next as TeamId;
    }
    return null;
  }

  function playerStillInMatch(p: Player) {
    if (!timeBankMatch) return true;
    if (teamsOn) return !teamEliminatedRef.current[p.team];
    return !playerEliminatedRef.current[p.name];
  }

  function wheelPoolForTurn(turnTeam: TeamId): Player[] {
    const hangmanPlayed = teamHangmanProgressRef.current?.playedNames ?? {};
    const rosterOnceNow = settingsRef.current.removeFromWheelAfterTurn;
    const stillOnWheel = (p: Player) => {
      if (!rosterOnceNow) return true;
      if (hangmanMatch) {
        return !hangmanPlayed[p.name] && !wheelSpunNamesRef.current[p.name];
      }
      return !wheelSpunNamesRef.current[p.name];
    };
    const activeTeam =
      hangmanMatch && teamHangmanProgressRef.current
        ? (teamHangmanProgressRef.current.turn as TeamId)
        : turnTeam;
    const list = playersRef.current;
    if (!teamsPlay) {
      let pool = list.filter(stillOnWheel);
      if (started && settings.gameMode === "time") {
        pool = pool.filter((p) => !playerEliminatedRef.current[p.name]);
      }
      return pool;
    }
    return list.filter(
      (p) =>
        p.team === activeTeam &&
        stillOnWheel(p) &&
        !(started && settings.gameMode === "time" && teamEliminatedRef.current[p.team]),
    );
  }

  function teamHasUnspunPlayers(team: TeamId) {
    if (!settingsRef.current.removeFromWheelAfterTurn) return true;
    return playersRef.current.some(
      (p) => p.team === team && !wheelSpunNamesRef.current[p.name] && playerStillInMatch(p),
    );
  }

  function anyUnspunPlayers() {
    if (!settingsRef.current.removeFromWheelAfterTurn) return true;
    return playersRef.current.some(
      (p) => !wheelSpunNamesRef.current[p.name] && playerStillInMatch(p),
    );
  }

  function everyoneHadWheelTurn() {
    return playersRef.current
      .filter(playerStillInMatch)
      .every((p) => wheelSpunNamesRef.current[p.name]);
  }

  function markWheelSpun(name: string) {
    if (!settingsRef.current.removeFromWheelAfterTurn || wheelSpunNamesRef.current[name]) return;
    const next = { ...wheelSpunNamesRef.current, [name]: true };
    wheelSpunNamesRef.current = next;
    setWheelSpunNames(next);
    if (hangmanMatch && teamHangmanProgressRef.current) {
      const progress = {
        ...teamHangmanProgressRef.current,
        playedNames: { ...teamHangmanProgressRef.current.playedNames, [name]: true },
      };
      teamHangmanProgressRef.current = progress;
      setTeamHangmanProgress(progress);
    }
  }

  function ensureHangmanProgress(): TeamHangmanProgress | null {
    const existing = teamHangmanProgressRef.current;
    if (existing) return existing;
    if (settingsRef.current.gameMode !== "hangman") return null;

    const alloc = allocateHangmanTeamWords(
      poolRef.current,
      settingsRef.current.askDirection,
      settingsRef.current.maxWrongGuesses,
      teamCountRef.current,
    );
    if (!alloc) {
      flashNote(`Need at least ${teamCountRef.current} playable words in this lesson.`);
      return null;
    }

    const progress = {
      ...newTeamHangmanProgress(alloc.states),
      turn: turnRef.current,
      playedNames: { ...wheelSpunNamesRef.current },
    };
    teamHangmanProgressRef.current = progress;
    setTeamHangmanProgress(progress);
    const used = new Set([...usedWordIdsRef.current, ...alloc.usedWordIds]);
    usedWordIdsRef.current = used;
    setUsedWordIds(used);
    return progress;
  }

  function finishRoundModeIfDone(): boolean {
    if (hangmanMatch || !settingsRef.current.removeFromWheelAfterTurn || !everyoneHadWheelTurn()) {
      return false;
    }
    if (teamsOn) {
      finishMatch(scoresRef.current);
    } else {
      finishSoloMatch(
        playerScoresRef.current,
        playersRef.current.map((p) => p.name),
      );
    }
    return true;
  }

  function resolveWheelPool() {
    if (hangmanMatch) {
      resolveHangmanWheelPool();
      return;
    }
    if (!settingsRef.current.removeFromWheelAfterTurn) return;
    if (wheelPoolForTurn(turnRef.current).length > 0) return;
    if (anyUnspunPlayers()) return;
    finishRoundModeIfDone();
  }

  function resolveHangmanWheelPool() {
    const progress = teamHangmanProgressRef.current;
    if (!progress) return;
    const team = turnRef.current;
    if (progress.teamComplete[team] || progress.states[team]?.lost) {
      const next = nextActiveTeam(
        team,
        progress.teamComplete,
        teamCountRef.current,
        progress.states,
      ) as TeamId;
      if (next !== team) {
        setTurn(next);
        teamHangmanProgressRef.current = { ...progress, turn: next };
        setTeamHangmanProgress(teamHangmanProgressRef.current);
      }
      return;
    }
    if (wheelPoolForTurn(team).length > 0) return;
    const other = nextActiveTeam(
      team,
      progress.teamComplete,
      teamCountRef.current,
      progress.states,
    ) as TeamId;
    if (other !== team && wheelPoolForTurn(other).length > 0) {
      setTurn(other);
      teamHangmanProgressRef.current = { ...progress, turn: other };
      setTeamHangmanProgress(teamHangmanProgressRef.current);
    }
  }

  function nextTurnWithPlayers(from: TeamId, spins: number[]): TeamId | null {
    let next = passTurn(from, spins);
    if (next == null) return null;
    for (let step = 0; step < teamCount; step++) {
      if (timeBankMatch && teamEliminatedRef.current[next]) {
        next = ((next + 1) % teamCount) as TeamId;
        continue;
      }
      if (teamHasUnspunPlayers(next)) return next;
      next = ((next + 1) % teamCount) as TeamId;
    }
    if (!anyUnspunPlayers()) {
      finishRoundModeIfDone();
      return null;
    }
    next = passTurn(from, spins);
    return next;
  }

  function eligiblePlayers(): Player[] {
    // Live pool from refs so Play / round-reset stay in sync before the next render.
    return wheelPoolForTurn(turnRef.current);
  }

  function landOnPlayer(landed: Player, playSound = true) {
    stopSpinBed();
    lastKidRef.current = landed.name;
    setPicked(landed);
    setPrompt(null);
    setRevealStep(0);
    setScene("landed");
    if (playSound) void playNameLock();
  }

  function landFromPhysics(deg: number) {
    if (deskOpenRef.current) return;
    const poolPlayers = eligiblePlayers();
    if (!poolPlayers.length) {
      setScene("wheel");
      return;
    }
    const idx = winnerIndex(deg, poolPlayers.length);
    landOnPlayer(poolPlayers[idx] ?? poolPlayers[0]!);
  }
  landRef.current = landFromPhysics;

  function beginHangmanRound(): boolean {
    const player = pickedRef.current;
    const progress = ensureHangmanProgress();
    if (!player || !progress) return false;
    if (!progress.states[player.team]) {
      flashNote("Could not load this team's word — restart the match.");
      return false;
    }
    void primeWheelAudio();
    let next = noteFirstPlayer(progress, player.team, player.name);
    next = beginPlayerStreak(next);
    if (next.turn !== turnRef.current) setTurn(next.turn as TeamId);
    teamHangmanProgressRef.current = next;
    setTeamHangmanProgress(next);
    void playAnswerReveal();
    setScene("exiting");
    window.setTimeout(() => {
      if (deskOpenRef.current) return;
      setScene("hangman");
    }, 480);
    return true;
  }

  function returnHangmanToWheel(nextTurn: TeamId) {
    setTurn(nextTurn);
    setPicked(null);
    pickedRef.current = null;
    angleRef.current = 0;
    setAngle(0);
    physicsRef.current?.reset(0);
    setScene("wheel");
  }

  function continueHangmanMatchWinner() {
    const result = hangmanPendingWinner;
    if (result == null) return;
    setHangmanPendingWinner(null);
    finishHangmanMatch(result);
  }

  function onHangmanGuess(letter: string) {
    const progress = teamHangmanProgressRef.current;
    const player = pickedRef.current;
    if (!progress || !player || sceneRef.current !== "hangman") return;
    if (hangmanAdvanceTimer.current != null) return;

    const out = applyTeamHangmanGuess(progress, player.team, player.name, letter);
    if (out.alreadyGuessed) return;

    teamHangmanProgressRef.current = out.progress;
    setTeamHangmanProgress(out.progress);

    const wordDone = Boolean(out.progress.states[player.team]?.won);

    if (out.correct) {
      setHangmanPopKey(letter.toUpperCase());
      window.setTimeout(() => setHangmanPopKey(null), 320);
      if (wordDone || out.winner != null) void playCorrect();
      else void playLetterCorrect();
    } else {
      setHangmanShake(true);
      window.setTimeout(() => setHangmanShake(false), 420);
      void playLetterWrong();
    }

    if (out.winner != null && out.correct) {
      afterHangmanAnswer(() => setHangmanPendingWinner(out.winner as TeamId | "draw"));
      return;
    }

    if (out.correct && wordDone && out.switchTeam) {
      const teamState = out.progress.states[player.team]!;
      afterHangmanAnswer(() => {
        setHangmanBeat({
          team: player.team,
          playerName: player.name,
          letter: letter.toUpperCase(),
          wrongCount: teamState.wrongCount,
          maxWrong: teamState.maxWrongGuesses,
          lost: false,
          solved: true,
          nextTurn: out.progress.turn as TeamId,
        });
        setScene("hangmanBeat");
      });
      return;
    }

    if (out.removePlayer) {
      markWheelSpun(player.name);
      const teamState = out.progress.states[player.team]!;
      const matchWinner = out.winner != null ? (out.winner as TeamId | "draw") : undefined;
      afterHangmanAnswer(() => {
        void playMiss();
        if (matchWinner != null) void playFanfare();
        setHangmanBeat({
          team: player.team,
          playerName: player.name,
          letter: letter.toUpperCase(),
          wrongCount: teamState.wrongCount,
          maxWrong: teamState.maxWrongGuesses,
          lost: teamState.lost,
          nextTurn: out.progress.turn as TeamId,
          matchWinner,
        });
        setScene("hangmanBeat");
      });
    }
  }

  /** Hold the play screen so the class sees the answer land before the next page. */
  function afterHangmanAnswer(next: () => void) {
    clearHangmanAdvance();
    setHangmanAdvancing(true);
    hangmanAdvanceTimer.current = window.setTimeout(() => {
      hangmanAdvanceTimer.current = null;
      setHangmanAdvancing(false);
      if (sceneRef.current !== "hangman") return;
      next();
    }, HANGMAN_ANSWER_HOLD_MS);
  }

  function clearHangmanAdvance() {
    if (hangmanAdvanceTimer.current != null) {
      window.clearTimeout(hangmanAdvanceTimer.current);
      hangmanAdvanceTimer.current = null;
    }
    setHangmanAdvancing(false);
  }

  function playLanded() {
    if (sceneRef.current !== "landed" || !pickedRef.current || deskOpenRef.current) return;

    if (hangmanMatch) {
      const progress = ensureHangmanProgress();
      if (!progress) return;
      if (turnRef.current !== progress.turn) setTurn(progress.turn as TeamId);
    }

    let poolPlayers = eligiblePlayers();
    if (!poolPlayers.length && hangmanMatch) {
      resolveHangmanWheelPool();
      poolPlayers = eligiblePlayers();
    }
    if (!poolPlayers.length) {
      if (hangmanMatch) flashNote("No players left on the wheel for this team.");
      return;
    }

    // Prefer the name already locked at rest if they are still on the disc;
    // only re-resolve from angle when the pool changed (e.g. elimination).
    let landed = poolPlayers.find((p) => p.name === pickedRef.current!.name) ?? null;
    if (!landed) {
      const deg = physicsRef.current?.angleDeg ?? angleRef.current;
      const idx = winnerIndex(deg, poolPlayers.length);
      landed = poolPlayers[idx] ?? poolPlayers[0]!;
      setPicked(landed);
      pickedRef.current = landed;
      lastKidRef.current = landed.name;
    }
    if (hangmanMatch) {
      beginHangmanRound();
      return;
    }
    if (rosterOnce && !hangmanMatch) markWheelSpun(landed.name);
    const next = pickPrompt(pool, usedWordIds, settings.askDirection);
    setPrompt(next);
    if (next) {
      setUsedWordIds((ids) => {
        if (next.reshuffled) return new Set([next.word.id]);
        return new Set(ids).add(next.word.id);
      });
    }
    setRevealStep(0);
    setScene("exiting");
    window.setTimeout(() => {
      if (deskOpenRef.current) return;
      setScene("question");
    }, 720);
  }

  function applySkipTimePenalty(forPlayer: Player) {
    if (!timeBankMatch) return;
    const penalty = settings.skipPenaltySeconds;
    if (teamsPlay) {
      const team = forPlayer.team;
      const result = applySkipPenalty(
        banksRef.current[team] ?? 0,
        penalty,
        settings.bufferSeconds,
        Boolean(teamInBufferRef.current[team]),
      );
      const nextBanks = [...banksRef.current];
      nextBanks[team] = result.bank;
      banksRef.current = nextBanks;
      setBanks(nextBanks);
      const nextBuf = [...teamInBufferRef.current];
      nextBuf[team] = result.inBufferZone;
      teamInBufferRef.current = nextBuf;
      setTeamInBuffer(nextBuf);
    } else {
      const result = applySkipPenalty(
        playerBanksRef.current[forPlayer.name] ?? 0,
        penalty,
        settings.bufferSeconds,
        Boolean(playerInBufferRef.current[forPlayer.name]),
      );
      const nextBanks = { ...playerBanksRef.current, [forPlayer.name]: result.bank };
      playerBanksRef.current = nextBanks;
      setPlayerBanks(nextBanks);
      const nextBuf = {
        ...playerInBufferRef.current,
        [forPlayer.name]: result.inBufferZone,
      };
      playerInBufferRef.current = nextBuf;
      setPlayerInBuffer(nextBuf);
    }
  }

  function returnToWheelAfterSkip() {
    setPicked(null);
    pickedRef.current = null;
    setPrompt(null);
    setRevealStep(0);
    setAnswerOpen(false);
    setScene("wheel");
    spin();
  }

  function skipLanded() {
    if (scene !== "landed" || !picked || deskOpen) return;
    if (hangmanMatch) {
      skipHangmanTurnFromLanded();
      return;
    }
    applySkipTimePenalty(picked);
    returnToWheelAfterSkip();
  }

  function skipQuestion() {
    if (scene !== "question" || !picked || deskOpen) return;
    applySkipTimePenalty(picked);
    returnToWheelAfterSkip();
  }

  /** Shy student — only from the post-spin landed screen (not during letter play). */
  function skipHangmanTurnFromLanded() {
    const progress = teamHangmanProgressRef.current;
    const player = pickedRef.current;
    if (!progress || !player || sceneRef.current !== "landed" || deskOpenRef.current) return;

    const playedNames = { ...progress.playedNames, [player.name]: true };
    const next: TeamHangmanProgress = {
      ...progress,
      playedNames,
      wrongThisStreak: 0,
    };
    teamHangmanProgressRef.current = next;
    setTeamHangmanProgress(next);
    markWheelSpun(player.name);

    setPicked(null);
    pickedRef.current = null;
    returnHangmanToWheel(progress.turn as TeamId);
  }

  function spin() {
    if (!started || deskOpen || scene === "spinning" || scene === "winner") return;
    if (scene !== "wheel" && scene !== "landed") return;
    if (scene === "hangman") return;
    void primeWheelAudio();
    resolveWheelPool();
    const poolPlayers = eligiblePlayers();
    if (!poolPlayers.length) return;
    if (poolPlayers.length === 1) {
      landOnPlayer(poolPlayers[0]!);
      return;
    }
    setScene("spinning");
    setPicked(null);
    setPrompt(null);
    setRevealStep(0);
    void playWhoosh();
    physicsRef.current?.spin(settings.spinSeconds);
  }

  function finishTurn(nextScores: number[]) {
    endShowArmed.current = false;
    if (endShowTimer.current != null) {
      window.clearTimeout(endShowTimer.current);
      endShowTimer.current = null;
    }
    setMatchEnding(false);
    const who = picked;
    let nextTeamSpins = teamSpinsRef.current;
    let nextPlayerSpins = playerSpinsRef.current;

    if (who) {
      if (teamsOn) {
        nextTeamSpins = [...teamSpinsRef.current];
        nextTeamSpins[who.team] = (nextTeamSpins[who.team] ?? 0) + 1;
        teamSpinsRef.current = nextTeamSpins;
        setTeamSpins(nextTeamSpins);
      } else {
        nextPlayerSpins = {
          ...playerSpinsRef.current,
          [who.name]: (playerSpinsRef.current[who.name] ?? 0) + 1,
        };
        playerSpinsRef.current = nextPlayerSpins;
        setPlayerSpins(nextPlayerSpins);
      }
    }

    if (timeBankMatch) {
      if (teamsOn) {
        const elim = teamEliminatedRef.current.slice(0, teamCount);
        if (shouldEndTimeBankMatch(countAlive(elim))) {
          finishTimeBankTeamMatch();
          return;
        }
        const nextTurn = nextTurnWithPlayers(turnRef.current, nextTeamSpins);
        if (nextTurn == null) {
          finishTimeBankTeamMatch();
          return;
        }
        setTurn(nextTurn);
        angleRef.current = 0;
        setAngle(0);
        physicsRef.current?.reset(0);
      } else {
        const names = players.map((p) => p.name);
        const flags = names.map((n) => Boolean(playerEliminatedRef.current[n]));
        if (shouldEndTimeBankMatch(countAlive(flags))) {
          finishTimeBankSoloMatch(names);
          return;
        }
        resolveWheelPool();
      }
      setPrompt(null);
      setRevealStep(0);
      setPicked(null);
      setShowKind(null);
      setShowPts(0);
      if (finishRoundModeIfDone()) return;
      setScene("wheel");
      return;
    }

    if (!roundMatch && settings.winMode === "score") {
      if (teamsOn) {
        const slice = nextScores.slice(0, teamCount);
        const spins = nextTeamSpins.slice(0, teamCount);
        if (shouldEndScoreMatch(slice, spins, settings.scoreToWin)) {
          finishMatch(nextScores);
          return;
        }
        if (reachedScoreToWin(slice, settings.scoreToWin)) {
          const nextTurn = nextTurnWithPlayers(turnRef.current, nextTeamSpins);
          if (nextTurn == null) {
            finishMatch(nextScores);
            return;
          }
          setTurn(nextTurn);
          angleRef.current = 0;
          setAngle(0);
          physicsRef.current?.reset(0);
          setPrompt(null);
          setRevealStep(0);
          setPicked(null);
          setShowKind(null);
          setShowPts(0);
          if (finishRoundModeIfDone()) return;
          setScene("wheel");
          return;
        }
      } else {
        const names = players.map((p) => p.name);
        const pts = names.map((n) => playerScoresRef.current[n] ?? 0);
        if (shouldEndSoloScoreMatch(pts, settings.scoreToWin)) {
          finishSoloMatch(playerScoresRef.current, names);
          return;
        }
      }
    }

    if (teamsOn) {
      const nextTurn = nextTurnWithPlayers(turnRef.current, nextTeamSpins);
      if (nextTurn == null) {
        finishMatch(nextScores);
        return;
      }
      setTurn(nextTurn);
      angleRef.current = 0;
      setAngle(0);
      physicsRef.current?.reset(0);
    } else {
      resolveWheelPool();
    }
    setPrompt(null);
    setRevealStep(0);
    setPicked(null);
    setShowKind(null);
    setShowPts(0);
    if (finishRoundModeIfDone()) return;
    setScene("wheel");
  }

  function answerPoints() {
    if (!answerText) return 0;
    const fullyRevealed = displayAnswer(answerText, revealStep).complete;
    return pointsForAnswer(settings, revealStep, fullyRevealed);
  }

  function awardPoints(pts: number) {
    if (!picked || pts <= 0) return scores;
    const next = [...scores];
    const when = Date.now();
    if (teamsOn) {
      next[picked.team] = (next[picked.team] ?? 0) + pts;
      scoresRef.current = next;
      setScores(next);
      setTeamScoredAt((prev) => {
        const times = [...prev];
        times[picked.team] = when;
        return times;
      });
      setScoreBurst(picked.team);
      setScoreFly({ target: picked.team, value: pts, player: picked.name });
      window.setTimeout(() => setScoreBurst(null), 500);
      window.setTimeout(() => setScoreFly(null), 700);
    } else {
      const updated = {
        ...playerScoresRef.current,
        [picked.name]: (playerScoresRef.current[picked.name] ?? 0) + pts,
      };
      playerScoresRef.current = updated;
      setPlayerScores(updated);
      setPlayerScoredAt((prev) => ({ ...prev, [picked.name]: when }));
      setScoreBurst(0);
      setScoreFly({ target: 0, value: pts, player: picked.name });
      window.setTimeout(() => setScoreBurst(null), 500);
      window.setTimeout(() => setScoreFly(null), 700);
    }
    return next;
  }

  function willFinishAfterThisTurn(): boolean {
    if (settings.removeFromWheelAfterTurn && !hangmanMatch && !timeBankMatch) {
      return everyoneHadWheelTurn();
    }
    if (timeBankMatch) {
      if (teamsOn) {
        return shouldEndTimeBankMatch(
          countAlive(teamEliminatedRef.current.slice(0, teamCount)),
        );
      }
      const flags = players.map((p) => Boolean(playerEliminatedRef.current[p.name]));
      return shouldEndTimeBankMatch(countAlive(flags));
    }
    if (settings.winMode !== "score" || !picked) return false;
    if (teamsOn) {
      const nextSpins = [...teamSpinsRef.current];
      nextSpins[picked.team] = (nextSpins[picked.team] ?? 0) + 1;
      const slice = scoresRef.current.slice(0, teamCount);
      const spins = nextSpins.slice(0, teamCount);
      if (shouldEndScoreMatch(slice, spins, settings.scoreToWin)) return true;
      if (
        reachedScoreToWin(slice, settings.scoreToWin) &&
        nextCatchUpIndex(turnRef.current, spins) == null
      ) {
        return true;
      }
      return false;
    }
    const pts = players.map((p) => playerScoresRef.current[p.name] ?? 0);
    return shouldEndSoloScoreMatch(pts, settings.scoreToWin);
  }

  function openShow(kind: ShowKind, pts: number) {
    fuseHandled.current = true;
    setShowKind(kind);
    setShowPts(pts);
    setScene(sceneAfterMarked());
    if (endShowTimer.current != null) {
      window.clearTimeout(endShowTimer.current);
      endShowTimer.current = null;
    }
    endShowArmed.current = false;
    const ending = willFinishAfterThisTurn();
    setMatchEnding(ending);
    if (ending) {
      endShowArmed.current = true;
      endShowTimer.current = window.setTimeout(() => {
        endShowTimer.current = null;
        if (!endShowArmed.current) return;
        endShowArmed.current = false;
        finishTurn(scoresRef.current);
      }, 2000);
    }
  }
  openShowRef.current = openShow;

  function applyTimeBankEscape() {
    if (!picked) return;
    const elapsed = elapsedFromRoundClock(
      roundClockStartRef.current,
      fuseLeftRef.current ?? 0,
    );
    if (teamsOn) {
      const team = picked.team;
      const result = applyCorrectEscape(
        banksRef.current[team] ?? 0,
        elapsed,
        settings.bufferSeconds,
        Boolean(teamInBufferRef.current[team]),
      );
      const nextBanks = [...banksRef.current];
      nextBanks[team] = result.bank;
      banksRef.current = nextBanks;
      setBanks(nextBanks);
      const nextBuf = [...teamInBufferRef.current];
      nextBuf[team] = result.inBufferZone;
      teamInBufferRef.current = nextBuf;
      setTeamInBuffer(nextBuf);
    } else {
      const result = applyCorrectEscape(
        playerBanksRef.current[picked.name] ?? 0,
        elapsed,
        settings.bufferSeconds,
        Boolean(playerInBufferRef.current[picked.name]),
      );
      const nextBanks = { ...playerBanksRef.current, [picked.name]: result.bank };
      playerBanksRef.current = nextBanks;
      setPlayerBanks(nextBanks);
      const nextBuf = {
        ...playerInBufferRef.current,
        [picked.name]: result.inBufferZone,
      };
      playerInBufferRef.current = nextBuf;
      setPlayerInBuffer(nextBuf);
    }
  }

  function markCorrect() {
    if (!canMarkAnswer(scene, answerOpen) || !picked) return;
    if (timeBankMatch) {
      applyTimeBankEscape();
      const when = Date.now();
      if (teamsOn) {
        setTeamScoredAt((prev) => {
          const next = [...prev];
          next[picked.team] = when;
          return next;
        });
      } else {
        playerScoredAtRef.current = { ...playerScoredAtRef.current, [picked.name]: when };
        setPlayerScoredAt(playerScoredAtRef.current);
      }
      void playCorrect();
      openShow("got", 0);
      return;
    }
    const pts = answerPoints();
    awardPoints(pts);
    void playCorrect();
    openShow("got", pts);
  }

  function markMiss() {
    if (!canMarkAnswer(scene, answerOpen)) return;
    if (timeBankMatch && picked) {
      eliminateContestant(picked);
    }
    void playMiss();
    openShow("miss", 0);
  }

  function nextAfterShow() {
    if (scene !== "show" || matchEnding) return;
    finishTurn(scoresRef.current);
  }

  function unlockAnswer() {
    if (!canUnlockAnswer(scene, answerOpen) || !prompt) return;
    void playAnswerReveal();
    setAnswerOpen(true);
  }

  function revealHint() {
    if (!prompt || !answerText) return;
    const plan = buildRevealPlan(answerText);
    if (!canRevealHint(scene, revealStep, plan, answerOpen)) return;
    void playHint();
    setRevealStep((step) => step + 1);
  }

  /** One spin per student: last name on the wheel — skip the spin and offer Play / Skip. */
  useLayoutEffect(() => {
    if (!rosterOnce || hangmanMatch || !started || deskOpen || scene !== "wheel") return;
    resolveWheelPool();
    const poolPlayers = wheelPoolForTurn(turnRef.current);
    if (poolPlayers.length !== 1) return;
    landOnPlayer(poolPlayers[0]!);
  }, [rosterOnce, hangmanMatch, started, deskOpen, scene, wheelSpunNames, turn, players, teamsOn, teamCount]);

  const promptText = prompt ? (prompt.askFrench ? prompt.word.french : prompt.word.english) : null;
  const answerText = prompt ? (prompt.askFrench ? prompt.word.english : prompt.word.french) : null;
  const askLabel = prompt
    ? prompt.askFrench
      ? "what does this mean in English?"
      : "how do you say this in French?"
    : null;

  const activeName =
    scene === "question" || scene === "landed" || (scene === "exiting" && picked)
      ? (picked?.name ?? null)
      : null;
  const hintAvailable = answerText
    ? canRevealHint(scene, revealStep, buildRevealPlan(answerText), answerOpen)
    : false;

  const activePalette = palettes[picked?.team ?? turn] ?? palettes[0]!;
  const nameColor = (() => {
    if (teamsOn) return activePalette.fill;
    const idx = players.findIndex((p) => p.name === picked?.name);
    if (idx >= 0) return rainbowPaint(idx).fill;
    return "oklch(0.58 0.21 25)";
  })();

  const finishToss = useCallback(() => {
    if (deskOpenRef.current) return;
    setScene("entering");
    window.setTimeout(() => {
      if (deskOpenRef.current) return;
      setScene("wheel");
    }, 700);
  }, []);

  const finishHangmanIntro = useCallback(() => {
    if (deskOpenRef.current) return;
    setScene("entering");
    window.setTimeout(() => {
      if (deskOpenRef.current) return;
      setScene("wheel");
    }, 700);
  }, []);

  const regenerateHangmanWords = useCallback(() => {
    if (deskOpenRef.current || sceneRef.current !== "hangmanIntro") return;
    const settings = settingsRef.current;
    const current = teamHangmanProgressRef.current;
    const avoid = current ? Object.values(current.states).map((s) => s.wordId) : [];
    const alloc = allocateHangmanTeamWords(
      poolRef.current,
      settings.askDirection,
      settings.maxWrongGuesses,
      teamCountRef.current,
      { avoidWordIds: avoid },
    );
    if (!alloc) {
      flashNote("Need more words in the lesson to pick a new fair set.");
      return;
    }
    const progress = {
      ...newTeamHangmanProgress(alloc.states),
      turn: turnRef.current as TeamId,
    };
    teamHangmanProgressRef.current = progress;
    setTeamHangmanProgress(progress);
    const used = new Set(alloc.usedWordIds);
    usedWordIdsRef.current = used;
    setUsedWordIds(used);
  }, []);

  const finishHangmanBeat = useCallback(() => {
    const progress = teamHangmanProgressRef.current;
    const beat = hangmanBeat;
    if (!progress) return;
    const matchWinner = beat?.matchWinner;
    setHangmanBeat(null);
    if (matchWinner != null) {
      finishHangmanMatch(matchWinner);
      return;
    }
    returnHangmanToWheel(progress.turn as TeamId);
  }, [finishHangmanMatch, hangmanBeat]);

  const playAgain = () => startGame();

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      /* unsupported or denied */
    }
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (panelOpen && document.fullscreenElement) {
      void exitFullscreenIfActive();
    }
  }, [panelOpen]);

  function leaveMatch(to: "/home" | "/create") {
    stopMatch();
    void exitFullscreenIfActive();
    navigate({ to });
  }

  function exitGame() {
    setScoresOpen(false);
    void exitFullscreenIfActive();
    stopMatch();
  }

  keyboardActionsRef.current = {
    spin,
    nextAfterShow,
    playLanded,
    skipLanded,
    skipQuestion,
    skipHangmanTurnFromLanded,
    revealHint,
    unlockAnswer,
    markCorrect,
    markMiss,
    toggleFullscreen,
    exitGame,
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
      const startedNow = startedRef.current;
      const panelOpenNow = panelOpenRef.current;
      const sceneNow = sceneRef.current;
      const answerOpenNow = answerOpenRef.current;
      const act = keyboardActionsRef.current;
      if (e.code === "Space") {
        e.preventDefault();
        if (startedNow && !panelOpenNow && sceneNow === "wheel") act.spin();
        if (startedNow && !panelOpenNow && sceneNow === "show") act.nextAfterShow();
      }
      if (sceneNow === "landed") {
        if (e.key === "p" || e.key === "P") act.playLanded();
        if (e.key === "s" || e.key === "S") act.skipLanded();
      }
      if (sceneNow === "question") {
        if ((e.key === "s" || e.key === "S") && !answerOpenNow) act.skipQuestion();
        if ((e.key === "r" || e.key === "R") && !answerOpenNow) act.revealHint();
        if (e.key === "Enter" && !answerOpenNow) act.unlockAnswer();
        if (e.key === "1" || e.key === "y" || e.key === "Y") act.markCorrect();
        if (e.key === "2" || e.key === "n" || e.key === "N") act.markMiss();
      }
      if (sceneNow === "show") {
        if (e.key === "Enter" || e.key === "n" || e.key === "N") act.nextAfterShow();
      }
      if ((e.key === "f" || e.key === "F") && startedNow && !panelOpenNow) {
        e.preventDefault();
        void act.toggleFullscreen();
      }
      if (e.key === "Escape" && startedNow && sceneNow !== "winner") {
        e.preventDefault();
        act.exitGame();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function openSetup() {
    setScoresOpen(false);
    setPanelOpen(true);
  }

  function openScores() {
    setScoresOpen(true);
  }

  function closeScores() {
    setScoresOpen(false);
  }

  const questionOpen = scene === "question";
  const boardScores = timeBankMatch
    ? banks.map((b, i) =>
        displayBankSeconds({
          storedBank: b,
          eliminated: Boolean(teamEliminated[i]),
          isActive: Boolean(picked && teamsOn && picked.team === i),
          questionOpen,
          roundLeft: fuseLeft,
        }),
      )
    : scores;
  const boardPlayerScores = timeBankMatch
    ? Object.fromEntries(
        players.map((p) => [
          p.name,
          displayBankSeconds({
            storedBank: playerBanks[p.name] ?? 0,
            eliminated: Boolean(playerEliminated[p.name]),
            isActive: picked?.name === p.name,
            questionOpen,
            roundLeft: fuseLeft,
          }),
        ]),
      )
    : playerScores;
  const boardPlayers = players;
  /** Count the turn on screen now so a miss shows up faded before Next is pressed. */
  const missOnScreen = scene === "show" && showKind === "miss" && picked != null;
  const boardPlayerTurns =
    missOnScreen && !teamsOn
      ? { ...playerSpins, [picked.name]: (playerSpins[picked.name] ?? 0) + 1 }
      : playerSpins;
  const boardTeamTurns =
    missOnScreen && teamsOn
      ? teamSpins.map((n, i) => (i === picked.team ? n + 1 : n))
      : teamSpins;
  /** Time bank: eliminated contestants stay on the board, greyed at the bottom in the order they went out. */
  const boardOutIds = timeBankMatch ? eliminationOrder : undefined;
  const hangmanProjector =
    hangmanMatch &&
    playing &&
    (scene === "hangmanIntro" || scene === "hangman" || scene === "hangmanBeat");
  const showScoreRail =
    started && scene !== "toss" && !deskOpen && !hangmanProjector;
  const teamCorners = teamsOn && teamCount === 2 && !hangmanProjector;

  return (
    <div
      className={[
        "vocablab-wheel-play relative h-dvh overflow-hidden bg-background text-foreground",
        hangmanProjector ? "is-hangman-projector" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {showScoreRail ? (
        <div className="max-[40rem]:hidden">
          {teamCorners ? (
            <PlayLeaderboard
              teamsOn={teamsOn}
              teamCount={teamCount}
              scores={boardScores}
              playerScores={boardPlayerScores}
              players={boardPlayers}
              palettes={palettes}
              playerScoredAt={playerScoredAt}
              teamScoredAt={teamScoredAt}
              burst={scoreBurst}
              plusFly={scoreFly?.target ?? null}
              plusValue={scoreFly?.value ?? 0}
              activePlayer={scoreFly?.player ?? activeName}
              unit={timeBankMatch ? "s" : "pts"}
              outIds={boardOutIds}
              playerTurns={boardPlayerTurns}
              teamTurns={boardTeamTurns}
            />
          ) : (
            <aside
              className={`vocablab-score-rail pointer-events-none absolute bottom-28 left-0 z-30 w-[min(15rem,32vw)] overflow-x-hidden overflow-y-auto overscroll-contain ${
                deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
              }`}
              aria-label="Scores"
            >
              <PlayLeaderboard
                teamsOn={teamsOn}
                teamCount={teamCount}
                scores={boardScores}
                playerScores={boardPlayerScores}
                players={boardPlayers}
                palettes={palettes}
                playerScoredAt={playerScoredAt}
                teamScoredAt={teamScoredAt}
                burst={scoreBurst}
                plusFly={scoreFly?.target ?? null}
                plusValue={scoreFly?.value ?? 0}
                activePlayer={scoreFly?.player ?? activeName}
                unit={timeBankMatch ? "s" : "pts"}
              outIds={boardOutIds}
              playerTurns={boardPlayerTurns}
              teamTurns={boardTeamTurns}
              />
            </aside>
          )}
        </div>
      ) : null}

      {showScoreRail &&
      playing &&
      scene !== "wheel" &&
      scene !== "spinning" &&
      scene !== "landed" ? (
        <button
          type="button"
          onClick={openScores}
          disabled={deskOpen}
          className="vocablab-mobile-scores-btn absolute z-[60] rounded-full bg-secondary px-4 py-2.5 font-kids text-sm font-semibold text-secondary-foreground shadow-lg ring-1 ring-border disabled:opacity-40 min-[40.01rem]:hidden"
          aria-label="Show scores"
        >
          Scores
        </button>
      ) : null}

      <div
        className={`flex h-full min-w-0 flex-col items-center overflow-hidden bg-[radial-gradient(ellipse_at_center,oklch(0.97_0.02_220)_0%,var(--background)_70%)] transition-[margin,background] duration-500 ${
          !started || panelOpen ? "lg:mr-[32rem]" : "lg:mr-0"
        }`}
        style={
          {
            ["--setup-shift"]: !started || panelOpen ? "32rem" : "0px",
            ["--score-rail-width"]:
              showScoreRail && !teamCorners ? "min(15rem, 32vw)" : "0px",
            ...(scene === "question" || scene === "show"
              ? picked && !deskOpen
                ? {
                    background: `radial-gradient(ellipse at center, color-mix(in oklch, ${nameColor} 18%, white) 0%, var(--background) 72%)`,
                  }
                : {}
              : {}),
          } as CSSProperties
        }
      >
        {!playing && scene !== "winner" ? (
          <Link
            to="/create"
            className="absolute left-4 top-4 z-20 rounded-lg px-2 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground hover:bg-muted/60 hover:text-foreground sm:text-[11px] sm:tracking-[0.2em]"
            style={{ top: "max(1rem, env(safe-area-inset-top))" }}
          >
            Close Activity
          </Link>
        ) : null}

        {started && scene !== "winner" ? (
          <button
            type="button"
            onClick={exitGame}
            className="vocablab-exit-game-btn absolute z-[70] rounded-full bg-surface/60 px-2.5 py-1 font-kids text-xs font-semibold text-muted-foreground opacity-70 ring-1 ring-border/60 transition hover:bg-surface hover:text-foreground hover:opacity-100 focus-visible:opacity-100"
            aria-label="Exit game"
          >
            Exit Game
          </button>
        ) : null}

        {started && !panelOpen ? (
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="vocablab-fullscreen-btn absolute z-[60] flex items-center gap-1 rounded-full bg-surface/60 px-2.5 py-1 font-kids text-xs font-semibold text-muted-foreground opacity-70 ring-1 ring-border/60 transition hover:bg-surface hover:text-foreground hover:opacity-100 focus-visible:opacity-100"
            aria-label={fullscreen ? "Exit full screen" : "Enter full screen"}
            title={fullscreen ? "Exit full screen (F)" : "Full screen (F)"}
          >
            {fullscreen ? <Minimize2 className="size-3" aria-hidden /> : <Maximize2 className="size-3" aria-hidden />}
            <span className="hidden min-[30rem]:inline">{fullscreen ? "Exit" : "Full screen"}</span>
          </button>
        ) : null}

        <div
          className={`relative flex w-full min-h-0 flex-1 flex-col items-center justify-center self-stretch px-2 pt-1 ${
            playing && onDisc
              ? "pb-[7.75rem] sm:pb-24"
              : "pb-4"
          }`}
        >
          {showWheel ? (
            <div
              onPointerEnter={() => setWheelHover(true)}
              onPointerLeave={() => setWheelHover(false)}
            >
              <NameWheel
                slices={wheelSlices}
                angle={angle}
                clickerDeg={clickerDeg}
                motion={wheelMotion}
                namesVisible={namesVisible}
                hotGlow={playing && namesVisible}
              />
            </div>
          ) : null}
          {turnGreeting && picked ? (
            <div
              className={`absolute z-10 flex max-w-[92vw] flex-col items-center text-balance text-center font-kids font-semibold tracking-tight text-foreground ${
                deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
              }`}
              style={{
                animation:
                  deskOpen || scene === "exiting"
                    ? undefined
                    : "vocablab-name-spot 0.55s cubic-bezier(0.2, 1.4, 0.3, 1) both",
              }}
              role="status"
              aria-live="polite"
            >
              <p
                style={{
                  fontSize:
                    picked.name.length > 20
                      ? "clamp(2.5rem, 6vw, 5rem)"
                      : picked.name.length > 14
                        ? "clamp(3rem, 7.5vw, 6rem)"
                        : "clamp(3.5rem, 9.5vw, 8rem)",
                  lineHeight: 1.05,
                  color: nameColor,
                  textShadow: "0 10px 28px oklch(0.2 0.05 80 / 25%)",
                }}
              >
                {picked.name}
              </p>
              <p style={{ fontSize: "clamp(2rem, 5vw, 4rem)", lineHeight: 1.1 }}>your turn!</p>
            </div>
          ) : null}
          {started && scene === "question" ? (
            <div
              className={`absolute inset-0 z-10 flex ${
                deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
              }`}
            >
              <QuestionStage
                name={picked?.name ?? ""}
                teamColor={nameColor}
                teamInk={teamsOn ? activePalette.ink : "oklch(0.99 0 0)"}
                askLabel={askLabel}
                askFrench={Boolean(prompt?.askFrench)}
                promptText={promptText}
                answerText={answerText}
                imageSrc={prompt?.word.image ? resolveImageSrc(prompt.word.image) : undefined}
                revealStep={revealStep}
                answerOpen={answerOpen}
                hintAvailable={hintAvailable}
                fuseEnabled={timeBankMatch || fuse.enabled}
                fuseSeconds={fuse.seconds}
                fuseLeft={fuseLeft}
                timeBank={timeBankMatch}
                fusePaused={panelOpen || answerOpen}
                onUnlock={unlockAnswer}
                onHint={revealHint}
                onCorrect={markCorrect}
                onMiss={markMiss}
                onSkip={skipQuestion}
              />
            </div>
          ) : null}
          {started && scene === "show" ? (
            <div
              className={`absolute inset-0 z-10 flex ${
                deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
              }`}
            >
              <ResultShow
                name={picked?.name ?? ""}
                teamColor={nameColor}
                askFrench={Boolean(prompt?.askFrench)}
                englishText={prompt?.word.english ?? null}
                frenchText={prompt?.word.french ?? null}
                kind={showKind}
                points={showPts}
                hideNext={matchEnding}
                onNext={nextAfterShow}
              />
            </div>
          ) : null}
          {started && scene === "toss" ? (
            <div
              className={`absolute inset-0 z-10 flex items-center justify-center ${
                deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
              }`}
            >
              <TeamToss teams={palettes.slice(0, teamCount)} winner={tossWinner} onDone={finishToss} />
            </div>
          ) : null}

          {started && scene === "hangmanIntro" && teamHangmanProgress ? (
            <div
              className={`vocablab-hangman-stage vocablab-hangman-play absolute inset-0 z-10 flex ${
                deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
              }`}
            >
              <HangmanMatchIntro
                teams={palettes.slice(0, teamCount).map((p) => ({ label: p.label, fill: p.fill }))}
                states={teamHangmanProgress.states}
                onDone={finishHangmanIntro}
                onRegenerateWords={regenerateHangmanWords}
              />
            </div>
          ) : null}

          {started && scene === "hangman" && teamHangmanProgress && picked ? (
            <div className="vocablab-hangman-stage vocablab-hangman-play absolute inset-0 z-10 flex flex-col">
              <HangmanMatchPlay
                progress={teamHangmanProgress}
                teams={palettes.slice(0, teamCount).map((p) => ({ label: p.label, fill: p.fill }))}
                activeTeam={picked.team}
                playerName={picked.name}
                teamColor={(palettes[picked.team] ?? palettes[0])!.fill}
                gallowsStyle={settings.hangmanGallowsStyle}
                popKey={hangmanPopKey}
                shake={hangmanShake}
                onGuess={onHangmanGuess}
                inputLocked={hangmanPendingWinner != null || hangmanAdvancing}
              />
              {hangmanPendingWinner != null ? (
                <div className="vocablab-hangman-teacher-gate">
                  <div className="vocablab-hangman-teacher-gate-card font-kids">
                    <p className="vocablab-hangman-teacher-gate-title">
                      {hangmanPendingWinner === "draw"
                        ? `${joinLabels(
                            hangmanTeamPlaces(teamHangmanProgress, "draw")
                              .filter((p) => p.place === 1)
                              .map((p) => (palettes[p.team] ?? palettes[0])!.label),
                          )} share 1st place!`
                        : `${(palettes[hangmanPendingWinner] ?? palettes[0])!.label} wins the match`}
                    </p>
                    <p className="vocablab-hangman-teacher-gate-sub">Word complete — tap when the class is ready</p>
                    <button
                      type="button"
                      onClick={continueHangmanMatchWinner}
                      className="vocablab-hangman-continue-btn mt-5 rounded-full bg-primary px-12 py-4 font-kids text-2xl font-semibold text-primary-foreground shadow-lg sm:px-16 sm:py-5 sm:text-3xl"
                    >
                      Continue
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {started && scene === "hangmanBeat" && teamHangmanProgress && hangmanBeat ? (
            <div className="vocablab-hangman-stage vocablab-hangman-play absolute inset-0 z-10 flex flex-col">
              <HangmanTurnBeat
                teams={palettes.slice(0, teamCount).map((p) => ({ label: p.label, fill: p.fill }))}
                states={teamHangmanProgress.states}
                activeTeam={hangmanBeat.team}
                playerName={hangmanBeat.playerName}
                letter={hangmanBeat.letter}
                wrongCount={hangmanBeat.wrongCount}
                maxWrong={hangmanBeat.maxWrong}
                lost={hangmanBeat.lost}
                solved={hangmanBeat.solved ?? false}
                nextTeam={hangmanBeat.nextTurn}
                gallowsStyle={settings.hangmanGallowsStyle}
                matchWinner={hangmanBeat.matchWinner ?? null}
                winnerLabel={
                  typeof hangmanBeat.matchWinner === "number"
                    ? (palettes[hangmanBeat.matchWinner] ?? palettes[0])!.label
                    : hangmanBeat.matchWinner === "draw"
                      ? "Draw"
                      : undefined
                }
                onDone={finishHangmanBeat}
              />
            </div>
          ) : null}
        </div>

        {started && scene === "landed" && picked ? (
          <div
            className={`vocablab-play-dock ${
              deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
            }`}
          >
            <button
              type="button"
              onClick={skipLanded}
              disabled={deskOpen}
              className="rounded-full bg-surface px-7 py-3.5 font-kids text-lg font-semibold shadow-lg ring-1 ring-border disabled:opacity-40 sm:px-12 sm:py-5 sm:text-2xl"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={playLanded}
              disabled={deskOpen}
              className="rounded-full bg-primary px-7 py-3.5 font-kids text-lg font-semibold text-primary-foreground shadow-lg disabled:opacity-40 sm:px-12 sm:py-5 sm:text-2xl"
            >
              Play
            </button>
            <button
              type="button"
              onClick={openSetup}
              disabled={deskOpen}
              className="vocablab-play-dock-setup rounded-full bg-secondary px-5 py-3.5 font-kids text-base font-semibold text-secondary-foreground shadow-md ring-1 ring-border"
            >
              Set up
            </button>
            <button
              type="button"
              onClick={openScores}
              disabled={deskOpen}
              className="vocablab-play-dock-scores rounded-full bg-surface px-5 py-3.5 font-kids text-base font-semibold shadow-md ring-1 ring-border disabled:opacity-40 min-[40.01rem]:hidden"
            >
              Scores
            </button>
          </div>
        ) : null}

        {started && (scene === "wheel" || scene === "spinning") ? (
          <div
            className={`vocablab-play-dock ${
              deskOpen ? "vocablab-play-layer is-away" : "vocablab-play-layer"
            }`}
          >
            <button
              type="button"
              onClick={spin}
              disabled={scene === "spinning" || deskOpen}
              className="vocablab-play-dock-spin rounded-full bg-primary px-10 py-4 font-kids text-2xl font-semibold uppercase tracking-wide text-primary-foreground shadow-lg disabled:opacity-40 sm:w-auto sm:px-16 sm:py-5 sm:text-3xl"
            >
              {scene === "spinning" ? "…" : "Spin"}
            </button>
            <button
              type="button"
              onClick={openSetup}
              disabled={deskOpen || scene === "spinning"}
              className="vocablab-play-dock-setup rounded-full bg-secondary px-5 py-3.5 font-kids text-base font-semibold text-secondary-foreground shadow-md ring-1 ring-border disabled:opacity-40"
            >
              Set up
            </button>
            <button
              type="button"
              onClick={openScores}
              disabled={deskOpen || scene === "spinning"}
              className="vocablab-play-dock-scores rounded-full bg-surface px-5 py-3.5 font-kids text-base font-semibold shadow-md ring-1 ring-border disabled:opacity-40 min-[40.01rem]:hidden"
            >
              Scores
            </button>
          </div>
        ) : null}
      </div>

      {scoresOpen && showScoreRail ? (
        <div
          className="fixed inset-0 z-[70] flex flex-col justify-end bg-foreground/35 min-[40.01rem]:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-scores-title"
          onClick={closeScores}
        >
          <div
            className="max-h-[min(70dvh,32rem)] overflow-y-auto rounded-t-3xl bg-card px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 shadow-2xl ring-1 ring-border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="mobile-scores-title" className="font-kids text-xl font-semibold tracking-tight">
                Scores
              </h2>
              <button
                type="button"
                onClick={closeScores}
                className="rounded-full px-3 py-2 text-sm font-semibold text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground"
              >
                Close
              </button>
            </div>
            <PlayLeaderboard
              teamsOn={teamsOn}
              teamCount={teamCount}
              scores={boardScores}
              playerScores={boardPlayerScores}
              players={boardPlayers}
              palettes={palettes}
              playerScoredAt={playerScoredAt}
              teamScoredAt={teamScoredAt}
              burst={scoreBurst}
              plusFly={scoreFly?.target ?? null}
              plusValue={scoreFly?.value ?? 0}
              activePlayer={scoreFly?.player ?? activeName}
              unit={timeBankMatch ? "s" : "pts"}
              outIds={boardOutIds}
              playerTurns={boardPlayerTurns}
              teamTurns={boardTeamTurns}
              variant="sheet"
            />
          </div>
        </div>
      ) : null}

      {started && !panelOpen ? (
        <button
          ref={tabRef}
          type="button"
          onClick={openSetup}
          className="absolute bottom-7 right-0 z-[60] hidden rounded-l-2xl bg-primary px-2 py-8 font-kids text-sm font-semibold tracking-wide text-primary-foreground shadow-lg sm:block"
        >
          Set up
        </button>
      ) : null}

      {started && !panelOpen && scene !== "wheel" && scene !== "spinning" && scene !== "landed" ? (
        <button
          type="button"
          onClick={openSetup}
          className="absolute right-3 z-[60] rounded-full bg-primary px-4 py-2.5 font-kids text-sm font-semibold text-primary-foreground shadow-lg sm:hidden"
          style={{ top: "max(0.75rem, env(safe-area-inset-top, 0px))" }}
          aria-label="Open set up"
        >
          Set up
        </button>
      ) : null}

      {!started || panelOpen ? (
        <aside
          ref={panelRef}
          className="absolute inset-y-0 right-0 z-40 flex w-[min(32rem,_100%)] flex-col overflow-y-auto border-l border-border bg-card shadow-2xl"
        >
          <SetupPanel
            namesText={namesText}
            onNames={handleNames}
            allNames={allNames}
            teamsOn={teamsOn}
            teamCount={teamCount}
            setTeamCount={changeTeamCount}
            onToggleTeams={toggleTeams}
            roster={roster}
            colorIds={colorIds}
            setColorId={setColorId}
            onDropName={dropName}
            onTeamPaste={pasteTeam}
            onSplit={() => syncNamesIntoTeams(namesText)}
            canStart={canStart}
            startHint={startHint}
            started={started}
            showRestart={started && teamsOn !== matchTeamsOn}
            onStart={startGame}
            onResume={resumeGame}
            onReset={resetDesk}
            poolCount={pool.length}
            lessons={lessons}
            otherModeLessonCount={otherModeLessonCount}
            activeLesson={activeLesson}
            onLoadLesson={loadLesson}
            saveNote={saveNote}
            playMode={settings.gameMode}
            teamsRequired={hangmanMatch}
            playModeOpts={{
              winMode: settings.winMode,
              scoreToWin: settings.scoreToWin,
              secondsPerTeam: settings.secondsPerTeam,
              askDirection: settings.askDirection,
            }}
          />
        </aside>
      ) : null}

      {scene === "winner" && (winner !== null || soloPodium) ? (
        <WinOverlay
          winner={winner}
          soloPodium={soloPodium}
          scores={timeBankMatch ? boardScores : scores}
          players={players}
          palettes={palettes}
          teamCount={teamCount}
          onAgain={playAgain}
          onHome={() => leaveMatch("/home")}
          onExit={() => leaveMatch("/create")}
          away={deskOpen}
          timeBank={timeBankMatch}
          hangmanWin={hangmanMatch}
          hangmanSubtitle={
            hangmanMatch && teamHangmanProgress
              ? hangmanMatchWinSubtitle(
                  teamHangmanProgress,
                  winner,
                  (t) => (palettes[t] ?? palettes[0])!.label,
                )
              : null
          }
          hangmanStandings={
            hangmanMatch && teamHangmanProgress
              ? hangmanTeamStandings(teamHangmanProgress, players)
              : null
          }
          hangmanPlaces={
            hangmanMatch && teamHangmanProgress
              ? hangmanTeamPlaces(teamHangmanProgress, winner)
              : null
          }
          hangmanWords={
            hangmanMatch && teamHangmanProgress
              ? Object.fromEntries(
                  Object.entries(teamHangmanProgress.states).map(([team, state]) => [
                    Number(team),
                    { word: revealedWord(state), clue: state.clue },
                  ]),
                )
              : null
          }
        />
      ) : null}
    </div>
  );
}

function QuestionStage({
  name,
  teamColor,
  askLabel,
  askFrench,
  promptText,
  answerText,
  imageSrc,
  revealStep,
  answerOpen,
  hintAvailable,
  fuseEnabled,
  fuseSeconds,
  fuseLeft,
  timeBank = false,
  fusePaused,
  onUnlock,
  onHint,
  onCorrect,
  onMiss,
  onSkip,
}: {
  name: string;
  teamColor: string;
  teamInk: string;
  askLabel: string | null;
  askFrench: boolean;
  promptText: string | null;
  answerText: string | null;
  imageSrc?: string;
  revealStep: number;
  answerOpen: boolean;
  hintAvailable: boolean;
  fuseEnabled: boolean;
  fuseSeconds: number;
  fuseLeft: number | null;
  timeBank?: boolean;
  fusePaused: boolean;
  onUnlock: () => void;
  onHint: () => void;
  onCorrect: () => void;
  onMiss: () => void;
  onSkip: () => void;
}) {
  const HINT_AMBER = "oklch(0.74 0.16 58)";
  const questionLang: "en" | "fr" = askFrench ? "fr" : "en";
  const answerLang: "en" | "fr" = askFrench ? "en" : "fr";

  return (
    <div className={`vocablab-result-stage vocablab-ask-stage${imageSrc ? " has-vocab-image" : ""}`}>
      {imageSrc ? (
        <figure className="vocablab-ask-image">
          <img src={imageSrc} alt="" decoding="async" />
        </figure>
      ) : null}

      <div className="vocablab-result-composition">
        <p className="vocablab-result-copy vocablab-result-congrats vocablab-result-line font-kids font-semibold leading-[1.12] tracking-tight">
          <span style={{ color: teamColor }}>{name}</span>
          {askLabel ? (
            <>
              <span style={{ color: ASK_NAVY }}>, {askLabel}</span>
            </>
          ) : null}
        </p>
        {promptText ? (
          <p
            className="vocablab-result-copy vocablab-result-question vocablab-result-word vocablab-result-pair font-kids font-semibold leading-[1.12] tracking-tight"
            style={{ color: WORD_AZURE }}
          >
            <LangFlag lang={questionLang} />
            <span>{promptText}</span>
          </p>
        ) : null}
        <AnswerRevealer
          answerText={answerText}
          revealStep={revealStep}
          accent={ANSWER_GREEN}
          answerLang={answerLang}
          unlocked={answerOpen}
          onUnlock={onUnlock}
        />
      </div>

      <div className="vocablab-ask-controls">
        <div className="vocablab-ask-actions">
          {answerOpen ? (
            <>
              <button
                type="button"
                onClick={onCorrect}
                className="vocablab-round-act bg-success text-success-foreground"
              >
                Got it
              </button>
              <button
                type="button"
                onClick={onMiss}
                className="vocablab-round-act text-white"
                style={{ background: "oklch(0.68 0.19 32)" }}
              >
                Miss it
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onSkip}
                className="vocablab-round-act bg-surface text-foreground ring-1 ring-border"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={onUnlock}
                className="vocablab-round-act"
                style={{ background: ANSWER_GREEN, color: "oklch(0.995 0 0)" }}
              >
                Reveal
              </button>
              {hintAvailable ? (
                <button
                  type="button"
                  onClick={onHint}
                  className="vocablab-round-act"
                  style={{ background: HINT_AMBER, color: "oklch(0.995 0 0)" }}
                >
                  Hint
                </button>
              ) : null}
            </>
          )}
        </div>

        {fuseEnabled ? (
          <div className="vocablab-ask-fuse">
            <RoundTimerBar
              totalSeconds={fuseSeconds}
              remainingSeconds={fuseLeft ?? fuseSeconds}
              color={teamColor}
              paused={fusePaused}
              hint={timeBank ? "Bank left" : "Time left"}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ResultShow({
  name,
  teamColor,
  askFrench,
  englishText,
  frenchText,
  kind,
  points,
  hideNext = false,
  onNext,
}: {
  name: string;
  teamColor: string;
  askFrench: boolean;
  englishText: string | null;
  frenchText: string | null;
  kind: ShowKind | null;
  points: number;
  hideNext?: boolean;
  onNext: () => void;
}) {
  const ptsBit = points > 0 ? ` and got ${points} pts` : "";
  const questionText = askFrench ? frenchText : englishText;
  const answerText = askFrench ? englishText : frenchText;
  const questionLang: "en" | "fr" = askFrench ? "fr" : "en";
  const answerLang: "en" | "fr" = askFrench ? "en" : "fr";

  return (
    <div className="vocablab-result-stage vocablab-ask-stage vocablab-show-stage">
      <div className="vocablab-result-composition">
        <p className="vocablab-result-copy vocablab-result-congrats vocablab-result-line font-kids font-semibold leading-[1.12] tracking-tight">
          {kind === "timeout" ? (
            <>
              <span style={{ color: ASK_NAVY }}>Time is up, </span>
              <span style={{ color: teamColor }}>{name}</span>
            </>
          ) : kind === "got" ? (
            <>
              <span style={{ color: teamColor }}>{name}</span>
              <span style={{ color: ASK_NAVY }}>, you answered correctly{ptsBit}</span>
            </>
          ) : (
            <>
              <span style={{ color: teamColor }}>{name}</span>
              <span style={{ color: ASK_NAVY }}>, missed this question</span>
            </>
          )}
        </p>
        {questionText ? (
          <p
            className="vocablab-result-copy vocablab-result-question vocablab-result-word vocablab-result-pair font-kids font-semibold leading-[1.12] tracking-tight"
            style={{ color: WORD_AZURE }}
          >
            <LangFlag lang={questionLang} />
            <span>{questionText}</span>
          </p>
        ) : null}
        {answerText ? (
          <p
            className="vocablab-result-copy vocablab-result-answer vocablab-result-pair font-kids font-semibold leading-[1.12] tracking-tight"
            style={{ color: ANSWER_GREEN }}
          >
            <LangFlag lang={answerLang} />
            <span>{answerText}</span>
          </p>
        ) : null}
      </div>
      {!hideNext ? (
        <div className="vocablab-result-next">
          <button
            type="button"
            onClick={onNext}
            className="rounded-full bg-primary px-12 py-4 font-kids text-2xl font-semibold text-primary-foreground shadow-lg sm:px-16 sm:py-5 sm:text-3xl"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
}

function WinOverlay({
  winner,
  soloPodium,
  scores,
  players,
  palettes,
  teamCount = 2,
  onAgain,
  onHome,
  onExit,
  away = false,
  timeBank = false,
  hangmanWin = false,
  hangmanSubtitle = null,
  hangmanStandings = null,
  hangmanPlaces = null,
  hangmanWords = null,
}: {
  winner: TeamId | "draw" | null;
  soloPodium: RankedEntry[] | null;
  scores: number[];
  players: { name: string; team: number }[];
  palettes: ReturnType<typeof colorById>[];
  teamCount?: number;
  onAgain: () => void;
  onHome: () => void;
  onExit: () => void;
  away?: boolean | undefined;
  timeBank?: boolean;
  hangmanWin?: boolean;
  hangmanSubtitle?: string | null;
  hangmanStandings?: Record<number, HangmanStandingRow[]> | null;
  hangmanPlaces?: HangmanTeamPlace[] | null;
  hangmanWords?: Record<number, { word: string; clue: string }> | null;
}) {
  const solo = Boolean(soloPodium?.length);
  const firstSolo = soloPodium?.[0];
  const nameIndex = new Map(players.map((p, i) => [p.name, i]));
  const soloPaint = firstSolo ? rainbowPaint(nameIndex.get(firstSolo.id) ?? 0) : null;
  const isDraw = !solo && winner === "draw";
  const winTeam = !solo && typeof winner === "number" ? winner : null;
  const winPalette = solo
    ? soloPaint
    : winTeam != null
      ? (palettes[winTeam] ?? palettes[0] ?? null)
      : null;

  const title = solo
    ? firstSolo && soloPodium!.filter((p) => p.place === 1).length > 1
      ? "It’s a tie for 1st"
      : `${firstSolo?.id ?? "Player"} wins`
    : isDraw
      ? hangmanWin && hangmanPlaces && hangmanPlaces.filter((p) => p.place === 1).length > 1
        ? `${joinLabels(
            hangmanPlaces
              .filter((p) => p.place === 1)
              .map((p) => palettes[p.team]?.label ?? "Team"),
          )} share 1st place`
        : "It’s a draw"
      : `${(winTeam != null ? palettes[winTeam]?.label : null) ?? "Team"} wins`;

  const accent = (winPalette && "fill" in winPalette ? winPalette.fill : null) ?? "oklch(0.84 0.14 88)";
  const ink = "oklch(0.99 0.01 95)";
  const fireworkColors = useMemo(() => {
    if (solo && soloPodium) {
      return [
        ...soloPodium.slice(0, 3).map((row) => rainbowPaint(nameIndex.get(row.id) ?? 0).fill),
        "oklch(0.92 0.04 95)",
        "#fff",
      ];
    }
    if (isDraw) {
      return [
        ...palettes.slice(0, teamCount).map((p) => p.fill),
        "oklch(0.84 0.14 88)",
        "#fff",
      ];
    }
    return [accent, "oklch(0.92 0.04 95)", "#fff", "oklch(0.78 0.12 55)"];
  }, [accent, isDraw, nameIndex, palettes, solo, soloPodium, teamCount]);

  useEffect(() => {
    if (away) return;
    void playFanfare();
    const id = window.setTimeout(() => {
      void playFireworks();
    }, 180);
    return () => window.clearTimeout(id);
  }, [away]);

  const hangmanMaxPlayers = hangmanStandings
    ? Math.max(1, ...Object.values(hangmanStandings).map((rows) => rows.length))
    : 1;
  const hangmanTeamRows = (hangmanPlaces?.length ?? 0) > 3 ? 2 : 1;
  const hangmanListCols = hangmanMaxPlayers > 10 ? 2 : 1;
  const hangmanListRows = Math.max(
    hangmanTeamRows > 1 ? 4 : 6,
    Math.ceil(hangmanMaxPlayers / hangmanListCols),
  );

  const scoreLine = solo
    ? null
    : palettes
        .slice(0, teamCount)
        .map((_, i) => scores[i] ?? 0)
        .join(" — ");

  return (
    <div
      className={`vocablab-win-overlay absolute inset-0 z-50 flex flex-col items-center justify-center ${
        away ? "vocablab-play-layer is-away" : "vocablab-play-layer"
      }`}
      style={
        {
          color: ink,
          ["--win-accent"]: accent,
        } as CSSProperties
      }
    >
      <div className="vocablab-win-glow" aria-hidden />
      <Fireworks colors={fireworkColors} />
      <div
        className={`vocablab-win-copy relative z-10 flex flex-col items-center px-6 text-center${
          hangmanWin ? " is-hangman" : ""
        }`}
      >
        <p className="vocablab-win-kicker font-kids font-semibold uppercase tracking-[0.28em]">
          {solo ? "Final results" : hangmanWin ? "Hangman" : isDraw ? "Match complete" : "Winner"}
        </p>
        <p className="vocablab-win-title font-kids font-semibold tracking-tight">{title}</p>
        {solo && soloPodium ? (
          <ul className="vocablab-win-podium mt-8 flex max-h-[42vh] w-full max-w-lg flex-col gap-2.5 overflow-auto">
            {soloPodium.map((row) => {
              const paint = rainbowPaint(nameIndex.get(row.id) ?? 0);
              const placeLabel =
                row.place === 1
                  ? "1st"
                  : row.place === 2
                    ? "2nd"
                    : row.place === 3
                      ? "3rd"
                      : `${row.place}th`;
              return (
                <li key={row.id} className="vocablab-win-row font-kids font-semibold">
                  <span className="vocablab-win-place tabular-nums">{placeLabel}</span>
                  <span className="vocablab-win-name" style={{ color: paint.fill }}>
                    {row.id}
                  </span>
                  <span className="vocablab-win-pts tabular-nums">
                    {row.score} {timeBank ? "s" : "pts"}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : hangmanWin ? (
          <>
            <p className="vocablab-win-hangman-sub font-kids font-semibold">
              {hangmanSubtitle ?? "First team to complete their word wins."}
            </p>
            {winTeam != null && hangmanWords?.[winTeam]?.word ? (
              <p
                className="vocablab-win-hangman-word font-kids font-bold"
                style={{ ["--team-color"]: palettes[winTeam]?.fill } as CSSProperties}
              >
                {hangmanWords[winTeam]!.word}
              </p>
            ) : null}
            {hangmanStandings && hangmanPlaces ? (
              <div
                className={`vocablab-win-teams${hangmanTeamRows > 1 ? " is-two-rows" : ""}`}
                style={
                  {
                    ["--win-team-cols"]: Math.min(hangmanPlaces.length, 3),
                    ["--win-list-cols"]: hangmanListCols,
                    ["--win-rows"]: hangmanListRows,
                  } as CSSProperties
                }
              >
                {hangmanPlaces.map(({ team, place }) => {
                    const palette = palettes[team] ?? palettes[0]!;
                    const rows = hangmanStandings[team] ?? [];
                    const first = place === 1;
                    return (
                      <section
                        key={team}
                        className={`vocablab-win-team font-kids${first ? " is-first" : ""}`}
                        style={{ ["--team-color"]: palette.fill } as CSSProperties}
                      >
                        <header className="vocablab-win-team-head">
                          <span className="vocablab-win-team-name">{palette.label}</span>
                          <span className={`vocablab-win-team-badge is-place-${Math.min(place, 4)}`}>
                            {ordinal(place)} place
                          </span>
                        </header>
                        {hangmanWords?.[team]?.word ? (
                          <p className="vocablab-win-team-word">
                            <span className="vocablab-win-team-word-text">{hangmanWords[team]!.word}</span>
                            <span className="vocablab-win-team-word-clue">{hangmanWords[team]!.clue}</span>
                          </p>
                        ) : null}
                        <ol className="vocablab-win-team-list">
                          {rows.map((row, idx) => (
                            <li
                              key={row.name}
                              className={`vocablab-win-team-row${
                                idx < 3 && row.correct > 0 ? ` is-top is-top-${idx + 1}` : ""
                              }`}
                            >
                              <span className="vocablab-win-team-place tabular-nums">{idx + 1}</span>
                              <span className="vocablab-win-team-player">{row.name}</span>
                              <span className="vocablab-win-team-pts tabular-nums">
                                {row.correct} {row.correct === 1 ? "letter" : "letters"}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </section>
                    );
                  })}
              </div>
            ) : null}
          </>
        ) : (
          <p className="vocablab-win-score mt-5 font-kids font-semibold tabular-nums">{scoreLine}</p>
        )}
        <div className="vocablab-win-actions">
          <button type="button" onClick={onAgain} className="vocablab-win-again font-kids font-semibold">
            Play again
          </button>
          <div className="vocablab-win-exit-row">
            <button type="button" onClick={onExit} className="vocablab-win-exit font-kids font-semibold">
              Activity
            </button>
            <button type="button" onClick={onHome} className="vocablab-win-exit font-kids font-semibold">
              Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
