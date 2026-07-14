import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  ArrowLeft,
  FastForward,
  ListMusic,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Settings2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  CircleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";

type TimerMode = "stopwatch" | "pomodoro";
type PomodoroPhase = "focus" | "shortBreak" | "longBreak";
type PomodoroStatView = "sessionCount" | "todayCount" | "totalCount" | "sessionFocus" | "todayFocus" | "totalFocus";
type AmbientPlayMode = "manual" | "timerRunning" | "pomodoroFocus";
type AudioPlaybackMode = "sequential" | "singleLoop" | "shuffle" | "listLoop" | "listSingleLoop" | "listShuffle";
type SystemSoundId = "pink" | "white" | "brown" | "wind";
type AudioSourceKind = "system" | "track" | "collection" | "radio";
type AddMenuStep = "root" | "package" | "collection" | "radio";
type SourceView =
  | { type: "grid" }
  | { type: "add" }
  | { type: "sourceSettings"; sourceId: string }
  | { type: "collection"; collectionId: string }
  | { type: "libraryPicker"; collectionId?: string }
  | { type: "packBuilder" };

interface TimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  autoStartNext: boolean;
  soundEnabled: boolean;
  fullscreenEffect: boolean;
}

interface TimerState {
  mode: TimerMode;
  running: boolean;
  stopwatchAccumulated: number;
  stopwatchStartedAt: number | null;
  phase: PomodoroPhase;
  pomodoroStartedAt: number | null;
  pomodoroDeadlineAt: number | null;
  pomodoroRemainingSeconds: number;
  completedFocusCount: number;
  completedFocusCountToday: number;
  completedFocusCountTotal: number;
  completedFocusDate: string;
  cycleFocusCount: number;
  sessionFocusCount: number;
  sessionFocusSeconds: number;
  focusSecondsToday: number;
  totalFocusSeconds: number;
  statsResetVersion: number;
  focusCompletionCounts: boolean;
  settings: TimerSettings;
  showCompletionOverlay: boolean;
  lastCompletedPhase: PomodoroPhase | null;
}

interface TrackPackageRecord {
  packageId: string;
  name: string;
  artist?: string;
  version: number;
  audioFileName: string;
  audioBlob: Blob;
  coverFileName?: string;
  coverBlob?: Blob;
  duration?: number;
  importedAt: number;
  updatedAt: number;
  status: "ready" | "invalid";
}

interface AmbientCoverRecord {
  coverId: string;
  fileName: string;
  blob: Blob;
  updatedAt: number;
}

interface TrackSource {
  id: string;
  kind: "track";
  packageId: string;
}

interface CollectionSource {
  id: string;
  kind: "collection";
  collectionId: string;
}

interface RadioSource {
  id: string;
  kind: "radio";
  name: string;
  url: string;
  coverFileName?: string;
  status: "ready" | "invalid";
}

type UserAudioSource = TrackSource | CollectionSource | RadioSource;

interface SystemAudioSource {
  id: string;
  kind: "system";
  systemId: SystemSoundId;
  name: string;
}

type AudioSource = SystemAudioSource | UserAudioSource;

interface AudioCollection {
  id: string;
  name: string;
  trackPackageIds: string[];
  coverFileName?: string;
  createdAt: number;
  updatedAt: number;
}

type PlaybackContext =
  | { type: "system"; sourceId: string }
  | { type: "radio"; sourceId: string }
  | { type: "track"; sourceId: string; packageId: string }
  | { type: "collection"; sourceId: string; collectionId: string; packageId: string };

interface AmbientLibraryState {
  enabled: boolean;
  selectedSourceId: string;
  volume: number;
  playMode: AmbientPlayMode;
  playbackMode: AudioPlaybackMode;
  customSources: UserAudioSource[];
  collections: Record<string, AudioCollection>;
}

interface NoiseNodes {
  context: AudioContext;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface PackBuilderState {
  packageId: string;
  manualPackageId: boolean;
  name: string;
  artist: string;
  version: number;
  audioFile: File | null;
  coverFile: File | null;
}

type SettingKey = keyof Pick<
  TimerSettings,
  "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes" | "longBreakEvery"
>;

const TIMER_STORAGE_KEY = "moereview-study-timer-v2";
const LEGACY_TIMER_STORAGE_KEY = "examforge-study-timer";
const TIMER_STATS_RESET_VERSION = 1;
const AMBIENT_STORAGE_KEY = "moereview-ambient-audio-v1";
const AUDIO_DB_NAME = "moereview-audio-library";
const AUDIO_DB_VERSION = 3;
const PACKAGE_STORE = "trackPackages";
const COLLECTION_COVER_STORE = "collectionCovers";
const AMBIENT_COVER_STORE = "ambientCovers";

const SYSTEM_SOURCES: SystemAudioSource[] = [
  { id: "system:pink", kind: "system", systemId: "pink", name: "粉噪音" },
  { id: "system:white", kind: "system", systemId: "white", name: "白噪音" },
  { id: "system:brown", kind: "system", systemId: "brown", name: "棕噪音" },
  { id: "system:wind", kind: "system", systemId: "wind", name: "柔和风声" },
];

const DEFAULT_SETTINGS: TimerSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  autoStartNext: false,
  soundEnabled: false,
  fullscreenEffect: true,
};

const DEFAULT_STATE: TimerState = {
  mode: "stopwatch",
  running: false,
  stopwatchAccumulated: 0,
  stopwatchStartedAt: null,
  phase: "focus",
  pomodoroStartedAt: null,
  pomodoroDeadlineAt: null,
  pomodoroRemainingSeconds: DEFAULT_SETTINGS.focusMinutes * 60,
  completedFocusCount: 0,
  completedFocusCountToday: 0,
  completedFocusCountTotal: 0,
  completedFocusDate: todayKey(),
  cycleFocusCount: 0,
  sessionFocusCount: 0,
  sessionFocusSeconds: 0,
  focusSecondsToday: 0,
  totalFocusSeconds: 0,
  statsResetVersion: TIMER_STATS_RESET_VERSION,
  focusCompletionCounts: true,
  settings: DEFAULT_SETTINGS,
  showCompletionOverlay: false,
  lastCompletedPhase: null,
};

const DEFAULT_AMBIENT_STATE: AmbientLibraryState = {
  enabled: false,
  selectedSourceId: "system:pink",
  volume: 28,
  playMode: "pomodoroFocus",
  playbackMode: "singleLoop",
  customSources: [],
  collections: {},
};

const DEFAULT_PACK_BUILDER: PackBuilderState = {
  packageId: "",
  manualPackageId: false,
  name: "",
  artist: "",
  version: 1,
  audioFile: null,
  coverFile: null,
};

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: "专注",
  shortBreak: "短休",
  longBreak: "长休",
};

const PLAY_MODE_LABELS: Record<AmbientPlayMode, string> = {
  manual: "手动控制",
  timerRunning: "跟随计时",
  pomodoroFocus: "仅专注时",
};

const AUDIO_PLAYBACK_MODE_LABELS: Record<AudioPlaybackMode, string> = {
  sequential: "顺序播放",
  singleLoop: "单曲循环",
  shuffle: "随机播放",
  listLoop: "列表循环",
  listSingleLoop: "列表单曲循环",
  listShuffle: "列表随机播放",
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function phaseDurationSeconds(phase: PomodoroPhase, settings: TimerSettings): number {
  if (phase === "focus") return settings.focusMinutes * 60;
  if (phase === "shortBreak") return settings.shortBreakMinutes * 60;
  return settings.longBreakMinutes * 60;
}

function formatClock(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const rest = safeSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function todayKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function isInterruptedPlayError(error: unknown): boolean {
  if (!(error instanceof DOMException)) return false;
  return error.name === "AbortError" || error.message.toLowerCase().includes("interrupted");
}

function extensionOf(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

async function fileToBytes(file: File | Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy], { type });
}

function mimeFromExtension(fileName: string): string {
  const ext = extensionOf(fileName);
  if (ext === "mp3") return "audio/mpeg";
  if (ext === "ogg") return "audio/ogg";
  if (ext === "wav") return "audio/wav";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  return "application/octet-stream";
}

function safeFileName(name: string, fallback: string): string {
  const clean = name.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-");
  return clean || fallback;
}

function simpleHash(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 6);
}

function autoPackageId(builder: Pick<PackBuilderState, "name" | "artist" | "audioFile">): string {
  const baseName = builder.name.trim() || builder.audioFile?.name.replace(/\.[^.]+$/, "") || "track";
  const artist = builder.artist.trim();
  const seed = `${artist}|${baseName}|${builder.audioFile?.name ?? ""}`;
  const slug = safeFileName(`${artist ? `${artist}-` : ""}${baseName}`.toLowerCase(), "track");
  return `user.${slug}.${simpleHash(seed)}`;
}

function sanitizeSettings(raw: Partial<TimerSettings> | undefined): TimerSettings {
  return {
    focusMinutes: clampNumber(raw?.focusMinutes, 1, 180, DEFAULT_SETTINGS.focusMinutes),
    shortBreakMinutes: clampNumber(raw?.shortBreakMinutes, 1, 60, DEFAULT_SETTINGS.shortBreakMinutes),
    longBreakMinutes: clampNumber(raw?.longBreakMinutes, 1, 120, DEFAULT_SETTINGS.longBreakMinutes),
    longBreakEvery: clampNumber(raw?.longBreakEvery, 1, 12, DEFAULT_SETTINGS.longBreakEvery),
    autoStartNext: Boolean(raw?.autoStartNext),
    soundEnabled: Boolean(raw?.soundEnabled),
    fullscreenEffect: raw?.fullscreenEffect ?? DEFAULT_SETTINGS.fullscreenEffect,
  };
}

function loadTimerState(): TimerState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TimerState>;
      const settings = sanitizeSettings(parsed.settings);
      const phase = parsed.phase === "shortBreak" || parsed.phase === "longBreak" ? parsed.phase : "focus";
      const currentDate = todayKey();
      const savedDate = typeof parsed.completedFocusDate === "string" ? parsed.completedFocusDate : currentDate;
      const sameDay = savedDate === currentDate;
      const legacyCompletedCount = Math.max(0, Number(parsed.completedFocusCount) || 0);
      const shouldResetStats = Math.max(0, Number(parsed.statsResetVersion) || 0) < TIMER_STATS_RESET_VERSION;
      const completedFocusCountTotal = shouldResetStats ? 0 : Math.max(0, Number(parsed.completedFocusCountTotal) || legacyCompletedCount);
      const totalFocusSeconds = shouldResetStats ? 0 : Math.max(0, Number(parsed.totalFocusSeconds) || 0);
      return {
        ...DEFAULT_STATE,
        ...parsed,
        mode: parsed.mode === "pomodoro" ? "pomodoro" : "stopwatch",
        running: Boolean(parsed.running),
        stopwatchAccumulated: Math.max(0, Number(parsed.stopwatchAccumulated) || 0),
        stopwatchStartedAt: parsed.stopwatchStartedAt ?? null,
        phase,
        pomodoroStartedAt: parsed.pomodoroStartedAt ?? null,
        pomodoroDeadlineAt: parsed.pomodoroDeadlineAt ?? null,
        pomodoroRemainingSeconds: Math.max(
          0,
          Number(parsed.pomodoroRemainingSeconds) || phaseDurationSeconds(phase, settings),
        ),
        completedFocusCount: shouldResetStats || !sameDay ? 0 : Math.max(0, Number(parsed.completedFocusCountToday) || legacyCompletedCount),
        completedFocusCountToday: shouldResetStats || !sameDay ? 0 : Math.max(0, Number(parsed.completedFocusCountToday) || legacyCompletedCount),
        completedFocusCountTotal,
        completedFocusDate: currentDate,
        cycleFocusCount: shouldResetStats ? 0 : Math.max(0, Number(parsed.cycleFocusCount) || 0),
        sessionFocusCount: shouldResetStats ? 0 : Math.max(0, Number(parsed.sessionFocusCount) || 0),
        sessionFocusSeconds: shouldResetStats ? 0 : Math.max(0, Number(parsed.sessionFocusSeconds) || 0),
        focusSecondsToday: shouldResetStats || !sameDay ? 0 : Math.max(0, Number(parsed.focusSecondsToday) || 0),
        totalFocusSeconds,
        statsResetVersion: TIMER_STATS_RESET_VERSION,
        focusCompletionCounts: typeof parsed.focusCompletionCounts === "boolean" ? parsed.focusCompletionCounts : DEFAULT_STATE.focusCompletionCounts,
        settings,
        showCompletionOverlay: false,
        lastCompletedPhase: null,
      };
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_TIMER_STORAGE_KEY);
    if (!legacyRaw) return DEFAULT_STATE;
    const legacy = JSON.parse(legacyRaw) as { running?: boolean; accumulated?: number; startTime?: number | null };
    return {
      ...DEFAULT_STATE,
      mode: "stopwatch",
      running: Boolean(legacy.running),
      stopwatchAccumulated: Math.max(0, Number(legacy.accumulated) || 0),
      stopwatchStartedAt: legacy.running ? legacy.startTime ?? Date.now() : null,
    };
  } catch (error) {
    console.warn("Failed to load study timer state", error);
    return DEFAULT_STATE;
  }
}

function sanitizeAmbientState(raw: Partial<AmbientLibraryState> | undefined): AmbientLibraryState {
  const customSources = Array.isArray(raw?.customSources)
    ? raw.customSources.filter((source): source is UserAudioSource => {
      if (!source || typeof source !== "object") return false;
      if (source.kind === "track") return typeof source.id === "string" && typeof source.packageId === "string";
      if (source.kind === "collection") return typeof source.id === "string" && typeof source.collectionId === "string";
      if (source.kind === "radio") return typeof source.id === "string" && typeof source.name === "string" && typeof source.url === "string";
      return false;
    })
    : [];
  const playMode = raw?.playMode === "manual" || raw?.playMode === "timerRunning" || raw?.playMode === "pomodoroFocus"
    ? raw.playMode
    : DEFAULT_AMBIENT_STATE.playMode;
  const playbackMode: AudioPlaybackMode =
    raw?.playbackMode === "sequential"
    || raw?.playbackMode === "singleLoop"
    || raw?.playbackMode === "shuffle"
    || raw?.playbackMode === "listLoop"
    || raw?.playbackMode === "listSingleLoop"
    || raw?.playbackMode === "listShuffle"
      ? raw.playbackMode
      : DEFAULT_AMBIENT_STATE.playbackMode;
  const rawCollections = raw?.collections && typeof raw.collections === "object" ? raw.collections : {};
  const collections = Object.fromEntries(Object.entries(rawCollections).map(([id, collection]) => {
    const item = collection as Partial<AudioCollection>;
    return [id, {
      id: item.id ?? id,
      name: item.name ?? "未命名集合",
      trackPackageIds: Array.isArray(item.trackPackageIds) ? item.trackPackageIds.filter((value): value is string => typeof value === "string") : [],
      coverFileName: typeof item.coverFileName === "string" ? item.coverFileName : undefined,
      createdAt: Number(item.createdAt) || Date.now(),
      updatedAt: Number(item.updatedAt) || Date.now(),
    } satisfies AudioCollection];
  }));
  return {
    enabled: Boolean(raw?.enabled),
    selectedSourceId: typeof raw?.selectedSourceId === "string" ? raw.selectedSourceId : DEFAULT_AMBIENT_STATE.selectedSourceId,
    volume: clampNumber(raw?.volume, 0, 100, DEFAULT_AMBIENT_STATE.volume),
    playMode,
    playbackMode,
    customSources,
    collections,
  };
}

function loadAmbientState(): AmbientLibraryState {
  if (typeof window === "undefined") return DEFAULT_AMBIENT_STATE;
  try {
    const raw = window.localStorage.getItem(AMBIENT_STORAGE_KEY);
    return raw ? sanitizeAmbientState(JSON.parse(raw) as Partial<AmbientLibraryState>) : DEFAULT_AMBIENT_STATE;
  } catch (error) {
    console.warn("Failed to load ambient audio state", error);
    return DEFAULT_AMBIENT_STATE;
  }
}

function remainingPomodoroSeconds(state: TimerState, now = Date.now()): number {
  if (state.mode !== "pomodoro" || !state.running || state.pomodoroDeadlineAt === null) return state.pomodoroRemainingSeconds;
  return Math.max(0, Math.ceil((state.pomodoroDeadlineAt - now) / 1000));
}

function runningFocusElapsedSeconds(state: TimerState, now = Date.now()): number {
  if (state.mode !== "pomodoro" || !state.running || state.phase !== "focus" || state.pomodoroStartedAt === null) return 0;
  const endAt = state.pomodoroDeadlineAt === null ? now : Math.min(now, state.pomodoroDeadlineAt);
  return Math.max(0, (endAt - state.pomodoroStartedAt) / 1000);
}

function settleRunningFocusTime(state: TimerState, now = Date.now()): TimerState {
  const elapsedSeconds = runningFocusElapsedSeconds(state, now);
  if (elapsedSeconds <= 0) return state;
  const currentDate = todayKey(new Date(now));
  const sameDay = state.completedFocusDate === currentDate;
  return {
    ...state,
    completedFocusDate: currentDate,
    sessionFocusSeconds: state.sessionFocusSeconds + elapsedSeconds,
    focusSecondsToday: (sameDay ? state.focusSecondsToday : 0) + elapsedSeconds,
    totalFocusSeconds: state.totalFocusSeconds + elapsedSeconds,
  };
}

function stopwatchSeconds(state: TimerState, now = Date.now()): number {
  if (state.mode !== "stopwatch" || !state.running || state.stopwatchStartedAt === null) return state.stopwatchAccumulated;
  return state.stopwatchAccumulated + (now - state.stopwatchStartedAt) / 1000;
}

function nextPhaseAfter(state: TimerState): PomodoroPhase {
  if (state.phase !== "focus") return "focus";
  const completed = state.cycleFocusCount + 1;
  return completed % state.settings.longBreakEvery === 0 ? "longBreak" : "shortBreak";
}

function breakPhaseAfterCompletedFocusCount(state: TimerState): PomodoroPhase {
  if (state.cycleFocusCount > 0 && state.cycleFocusCount % state.settings.longBreakEvery === 0) return "longBreak";
  return "shortBreak";
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PACKAGE_STORE)) db.createObjectStore(PACKAGE_STORE, { keyPath: "packageId" });
      if (!db.objectStoreNames.contains(COLLECTION_COVER_STORE)) db.createObjectStore(COLLECTION_COVER_STORE, { keyPath: "collectionId" });
      if (!db.objectStoreNames.contains(AMBIENT_COVER_STORE)) db.createObjectStore(AMBIENT_COVER_STORE, { keyPath: "coverId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

async function idbGetAllPackages(): Promise<TrackPackageRecord[]> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PACKAGE_STORE, "readonly");
    const request = tx.objectStore(PACKAGE_STORE).getAll();
    request.onsuccess = () => resolve(request.result as TrackPackageRecord[]);
    request.onerror = () => reject(request.error ?? new Error("Failed to read packages"));
    tx.oncomplete = () => db.close();
  });
}

async function idbGetPackage(packageId: string): Promise<TrackPackageRecord | undefined> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PACKAGE_STORE, "readonly");
    const request = tx.objectStore(PACKAGE_STORE).get(packageId);
    request.onsuccess = () => resolve(request.result as TrackPackageRecord | undefined);
    request.onerror = () => reject(request.error ?? new Error("Failed to read package"));
    tx.oncomplete = () => db.close();
  });
}

async function idbPutPackage(record: TrackPackageRecord): Promise<void> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PACKAGE_STORE, "readwrite");
    tx.objectStore(PACKAGE_STORE).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to save package"));
    };
  });
}

async function idbGetAllAmbientCovers(): Promise<AmbientCoverRecord[]> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const storeNames = Array.from(db.objectStoreNames);
    const tx = db.transaction(storeNames.includes(COLLECTION_COVER_STORE) ? [AMBIENT_COVER_STORE, COLLECTION_COVER_STORE] : [AMBIENT_COVER_STORE], "readonly");
    const ambientRequest = tx.objectStore(AMBIENT_COVER_STORE).getAll();
    let legacyRequest: IDBRequest<any[]> | null = null;
    if (storeNames.includes(COLLECTION_COVER_STORE)) legacyRequest = tx.objectStore(COLLECTION_COVER_STORE).getAll();
    tx.oncomplete = () => {
      const ambientRecords = (ambientRequest.result as AmbientCoverRecord[]) ?? [];
      const legacyRecords = ((legacyRequest?.result as Array<{ collectionId: string; fileName: string; blob: Blob; updatedAt: number }> | undefined) ?? [])
        .map((record) => ({ coverId: `collection:${record.collectionId}`, fileName: record.fileName, blob: record.blob, updatedAt: record.updatedAt }));
      db.close();
      resolve([...legacyRecords, ...ambientRecords]);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to read ambient covers"));
    };
  });
}

async function idbPutAmbientCover(record: AmbientCoverRecord): Promise<void> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AMBIENT_COVER_STORE, "readwrite");
    tx.objectStore(AMBIENT_COVER_STORE).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to save ambient cover"));
    };
  });
}

async function idbDeleteAmbientCover(coverId: string): Promise<void> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(AMBIENT_COVER_STORE, "readwrite");
    tx.objectStore(AMBIENT_COVER_STORE).delete(coverId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to delete ambient cover"));
    };
  });
}

function playSoftBeep(): void {
  try {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return;
    const context = new AudioContextCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(660, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(880, context.currentTime + 0.16);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.28);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.3);
    window.setTimeout(() => void context.close(), 420);
  } catch (error) {
    console.warn("Failed to play timer sound", error);
  }
}

function createNoiseSource(systemId: SystemSoundId, volume: number): NoiseNodes | null {
  try {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return null;
    const context = new AudioContextCtor();
    const bufferSize = context.sampleRate * 2;
    const buffer = context.createBuffer(1, bufferSize, context.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      if (systemId === "white") {
        b0 = b0 * 0.92 + white * 0.08;
        data[i] = b0 * 0.55 + white * 0.12;
      } else if (systemId === "pink") {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.075;
        b6 = white * 0.115926;
      } else {
        brown = (brown + 0.02 * white) / 1.02;
        data[i] = brown * (systemId === "wind" ? 1.8 : 2.4);
      }
    }

    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = Math.min(0.14, Math.max(0, volume / 100) * 0.14);
    if (systemId !== "brown") {
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = systemId === "white" ? 1200 : systemId === "pink" ? 1500 : 850;
      filter.Q.value = 0.35;
      source.connect(filter);
      filter.connect(gain);
    } else {
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 620;
      filter.Q.value = 0.25;
      source.connect(filter);
      filter.connect(gain);
    }
    gain.connect(context.destination);
    source.start();
    return { context, source, gain };
  } catch (error) {
    console.warn("Failed to start ambient noise", error);
    return null;
  }
}

function stopNoise(nodes: NoiseNodes | null): void {
  if (!nodes) return;
  try {
    nodes.source.stop();
    nodes.source.disconnect();
    nodes.gain.disconnect();
    void nodes.context.close();
  } catch (error) {
    console.warn("Failed to stop ambient noise", error);
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export function PomodoroTimer() {
  const initial = useRef<TimerState>(loadTimerState());
  const initialAmbient = useRef<AmbientLibraryState>(loadAmbientState());
  const [state, setState] = useState<TimerState>(initial.current);
  const [ambient, setAmbient] = useState<AmbientLibraryState>(initialAmbient.current);
  const [packages, setPackages] = useState<Record<string, TrackPackageRecord>>({});
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [ambientCoverUrls, setAmbientCoverUrls] = useState<Record<string, string>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<"timer" | "audio">("timer");
  const [sourceView, setSourceView] = useState<SourceView>({ type: "grid" });
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [addMenuStep, setAddMenuStep] = useState<AddMenuStep>("root");
  const [addPopoverPosition, setAddPopoverPosition] = useState({ left: 0, top: 0 });
  const [audioStatus, setAudioStatus] = useState("未播放");
  const [dragSourceId, setDragSourceId] = useState<string | null>(null);
  const [dragTrackId, setDragTrackId] = useState<string | null>(null);
  const [importTarget, setImportTarget] = useState<{ collectionId?: string } | null>(null);
  const [radioDraft, setRadioDraft] = useState({ name: "", url: "" });
  const [collectionDraft, setCollectionDraft] = useState("");
  const [editingName, setEditingName] = useState("");
  const [packBuilder, setPackBuilder] = useState<PackBuilderState>(DEFAULT_PACK_BUILDER);
  const [playbackContext, setPlaybackContext] = useState<PlaybackContext | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState({ current: 0, duration: 0 });
  const [playModeMenuOpen, setPlayModeMenuOpen] = useState(false);
  const [pomodoroStatView, setPomodoroStatView] = useState<PomodoroStatView>("sessionCount");
  const [pomodoroStatMenuOpen, setPomodoroStatMenuOpen] = useState(false);
  const [, setTick] = useState(0);
  const rootRef = useRef<HTMLSpanElement>(null);
  const sourceSectionRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const addPopoverRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ambientCoverInputRef = useRef<HTMLInputElement>(null);
  const ambientCoverTargetRef = useRef<{ type: "collection"; collectionId: string } | { type: "radio"; sourceId: string } | null>(null);
  const builderAudioInputRef = useRef<HTMLInputElement>(null);
  const builderCoverInputRef = useRef<HTMLInputElement>(null);
  const lastCompletionKeyRef = useRef<string | null>(null);
  const noiseRef = useRef<NoiseNodes | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const playbackKeyRef = useRef<string>("");
  const suppressAudioErrorRef = useRef(false);
  const audioRequestIdRef = useRef(0);
  const ambientRef = useRef(ambient);
  const packagesRef = useRef(packages);

  const now = Date.now();
  const displaySeconds = state.mode === "pomodoro" ? remainingPomodoroSeconds(state, now) : stopwatchSeconds(state, now);
  const liveFocusSeconds = runningFocusElapsedSeconds(state, now);
  const displayedFocusDate = todayKey(new Date(now));
  const displayedSessionFocusSeconds = state.sessionFocusSeconds + liveFocusSeconds;
  const displayedTodayFocusSeconds = (state.completedFocusDate === displayedFocusDate ? state.focusSecondsToday : 0) + liveFocusSeconds;
  const displayedTotalFocusSeconds = state.totalFocusSeconds + liveFocusSeconds;
  const phaseLabel = PHASE_LABELS[state.phase];
  const modeLabel = state.mode === "pomodoro" ? phaseLabel : "秒表";
  const timerRunning = state.running;
  const selectedSource = useMemo(() => {
    const allSources: AudioSource[] = [...SYSTEM_SOURCES, ...ambient.customSources];
    return allSources.find((source) => source.id === ambient.selectedSourceId) ?? SYSTEM_SOURCES[0];
  }, [ambient.customSources, ambient.selectedSourceId]);
  const title = state.mode === "pomodoro"
    ? `${phaseLabel}${state.running ? "中" : "已暂停"} · 本次完成 ${state.sessionFocusCount} 个番茄`
    : `学习时长 · ${state.running ? "计时中" : "已暂停"}`;

  useEffect(() => {
    void refreshPackages();
    return () => {
      Object.values(coverUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    if (!state.running) return undefined;
    const id = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [state.running]);

  useEffect(() => {
    if (state.statsResetVersion >= TIMER_STATS_RESET_VERSION) return;
    setState((current) => ({
      ...current,
      completedFocusCount: 0,
      completedFocusCountToday: 0,
      completedFocusCountTotal: 0,
      completedFocusDate: todayKey(),
      cycleFocusCount: 0,
      sessionFocusCount: 0,
      sessionFocusSeconds: 0,
      focusSecondsToday: 0,
      totalFocusSeconds: 0,
      statsResetVersion: TIMER_STATS_RESET_VERSION,
    }));
  }, [state.statsResetVersion]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn("Failed to persist study timer state", error);
    }
  }, [state]);

  useEffect(() => {
    const currentDate = todayKey();
    if (state.completedFocusDate === currentDate) return;
    setState((current) => ({
      ...current,
        completedFocusDate: currentDate,
        completedFocusCount: 0,
        completedFocusCountToday: 0,
        focusSecondsToday: 0,
    }));
  }, [state.completedFocusDate]);

  useEffect(() => {
    ambientRef.current = ambient;
    try {
      window.localStorage.setItem(AMBIENT_STORAGE_KEY, JSON.stringify(ambient));
    } catch (error) {
      console.warn("Failed to persist ambient audio state", error);
    }
  }, [ambient]);

  useEffect(() => {
    packagesRef.current = packages;
  }, [packages]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function handlePointerDown(event: PointerEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
        setPlayModeMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setAddMenuOpen(false);
        setPlayModeMenuOpen(false);
        setPomodoroStatMenuOpen(false);
        setState((current) => ({ ...current, showCompletionOverlay: false }));
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!addMenuOpen) return undefined;
    positionAddPopover(addMenuStep);
    function handlePointerDown(event: PointerEvent): void {
      const target = event.target as Node;
      if (addButtonRef.current?.contains(target) || addPopoverRef.current?.contains(target)) return;
      closeAddMenu();
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [addMenuOpen, addMenuStep]);

  useEffect(() => {
    if (state.mode !== "pomodoro" || !state.running || state.pomodoroDeadlineAt === null) return;
    if (remainingPomodoroSeconds(state) > 0) return;
    const completionKey = `${state.phase}-${state.pomodoroDeadlineAt}`;
    if (lastCompletionKeyRef.current === completionKey) return;
    lastCompletionKeyRef.current = completionKey;
    const completedPhase = state.phase;
    if (state.settings.soundEnabled) playSoftBeep();
    toast[completedPhase === "focus" ? "success" : "info"](completedPhase === "focus" ? "专注结束，休息一下" : "休息结束，开始下一轮");
    setState((current) => {
      const completedFocus = completedPhase === "focus";
      const shouldCountFocus = completedFocus && current.focusCompletionCounts;
      const nextPhase = completedFocus && !shouldCountFocus ? breakPhaseAfterCompletedFocusCount(current) : nextPhaseAfter(current);
      const nextDuration = phaseDurationSeconds(nextPhase, current.settings);
      const shouldRun = current.settings.autoStartNext;
      const currentTime = Date.now();
      const settled = settleRunningFocusTime(current, currentTime);
      const currentDate = todayKey();
      const sameDay = settled.completedFocusDate === currentDate;
      const completedFocusCountToday = shouldCountFocus
        ? (sameDay ? settled.completedFocusCountToday : 0) + 1
        : sameDay ? settled.completedFocusCountToday : 0;
      return {
        ...settled,
        running: shouldRun,
        phase: nextPhase,
        pomodoroStartedAt: shouldRun ? currentTime : null,
        pomodoroDeadlineAt: shouldRun ? currentTime + nextDuration * 1000 : null,
        pomodoroRemainingSeconds: nextDuration,
        completedFocusCount: completedFocusCountToday,
        completedFocusCountToday,
        completedFocusCountTotal: shouldCountFocus ? settled.completedFocusCountTotal + 1 : settled.completedFocusCountTotal,
        cycleFocusCount: shouldCountFocus ? settled.cycleFocusCount + 1 : settled.cycleFocusCount,
        sessionFocusCount: shouldCountFocus ? settled.sessionFocusCount + 1 : settled.sessionFocusCount,
        completedFocusDate: currentDate,
        focusSecondsToday: sameDay ? settled.focusSecondsToday : 0,
        totalFocusSeconds: settled.totalFocusSeconds,
        focusCompletionCounts: true,
        showCompletionOverlay: current.settings.fullscreenEffect,
        lastCompletedPhase: completedPhase,
      };
    });
  }, [state, displaySeconds]);

  useEffect(() => {
    if (!state.showCompletionOverlay) return undefined;
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") dismissOverlay();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [state.showCompletionOverlay]);

  useEffect(() => {
    const shouldPlay = ambient.enabled
      && (ambient.playMode === "manual"
        || (ambient.playMode === "timerRunning" && timerRunning)
        || (ambient.playMode === "pomodoroFocus" && state.mode === "pomodoro" && state.phase === "focus" && timerRunning));
    const playbackKey = shouldPlay ? ambient.selectedSourceId : "off";
    if (playbackKeyRef.current === playbackKey) return;
    playbackKeyRef.current = playbackKey;
    if (!shouldPlay) {
      stopAmbientPlayback();
      setAudioStatus(ambient.enabled ? "等待播放条件" : "未启用");
      return;
    }
    void startAmbientPlayback(selectedSource);
  }, [ambient.enabled, ambient.playMode, ambient.selectedSourceId, selectedSource, state.mode, state.phase, timerRunning]);

  useEffect(() => {
    const volume = Math.max(0, Math.min(1, ambient.volume / 100));
    if (htmlAudioRef.current) htmlAudioRef.current.volume = volume;
    if (noiseRef.current) {
      const gainValue = Math.min(0.14, volume * 0.14);
      noiseRef.current.gain.gain.setTargetAtTime(gainValue, noiseRef.current.context.currentTime, 0.03);
    }
  }, [ambient.volume]);

  useEffect(() => {
    return () => {
      stopAmbientPlayback();
      Object.values(coverUrls).forEach((url) => URL.revokeObjectURL(url));
      Object.values(ambientCoverUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  async function refreshPackages(): Promise<void> {
    try {
      const records = await idbGetAllPackages();
      setPackages(Object.fromEntries(records.map((record) => [record.packageId, record])));
      setCoverUrls((previous) => {
        Object.values(previous).forEach((url) => URL.revokeObjectURL(url));
        const next: Record<string, string> = {};
        for (const record of records) {
          if (record.coverBlob) next[record.packageId] = URL.createObjectURL(record.coverBlob);
        }
        return next;
      });
      const ambientCovers = await idbGetAllAmbientCovers();
      setAmbientCoverUrls((previous) => {
        Object.values(previous).forEach((url) => URL.revokeObjectURL(url));
        return Object.fromEntries(ambientCovers.map((record) => [record.coverId, URL.createObjectURL(record.blob)]));
      });
    } catch (error) {
      console.warn("Failed to load audio packages", error);
      toast.error("读取音源库失败");
    }
  }

  function stopAmbientPlayback(): void {
    audioRequestIdRef.current += 1;
    stopNoise(noiseRef.current);
    noiseRef.current = null;
    if (htmlAudioRef.current) {
      suppressAudioErrorRef.current = true;
      htmlAudioRef.current.onerror = null;
      htmlAudioRef.current.onended = null;
      htmlAudioRef.current.pause();
      htmlAudioRef.current.removeAttribute("src");
      htmlAudioRef.current.load();
      htmlAudioRef.current = null;
      window.setTimeout(() => {
        suppressAudioErrorRef.current = false;
      }, 0);
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setIsAudioPlaying(false);
    setPlaybackProgress({ current: 0, duration: 0 });
  }

  async function startAmbientPlayback(source: AudioSource): Promise<void> {
    try {
      if (source.kind === "system") {
        stopAmbientPlayback();
        noiseRef.current = createNoiseSource(source.systemId, ambient.volume);
        setPlaybackContext({ type: "system", sourceId: source.id });
        setIsAudioPlaying(Boolean(noiseRef.current));
        setAudioStatus(noiseRef.current ? `播放中 · ${source.name}` : "浏览器无法启动环境音");
        return;
      }

      if (source.kind === "radio") {
        await playRadioSource(source);
        return;
      }

      if (source.kind === "track") {
        await playTrackContext({ type: "track", sourceId: source.id, packageId: source.packageId }, true);
        return;
      }

      const collection = ambient.collections[source.collectionId];
      const packageId = collection?.trackPackageIds.find((id) => packages[id]?.status === "ready");
      if (!packageId) {
        setAudioStatus("集合没有可播放歌曲");
        toast.warning("集合里没有可播放的歌曲");
        return;
      }
      await playTrackContext({ type: "collection", sourceId: source.id, collectionId: source.collectionId, packageId }, true);
    } catch (error) {
      console.warn("Ambient playback failed", error);
      setAudioStatus("播放失败");
      toast.error(error instanceof Error ? error.message : "播放失败");
    }
  }

  async function playRadioSource(source: RadioSource): Promise<void> {
    stopAmbientPlayback();
    setPlaybackContext({ type: "radio", sourceId: source.id });
    await playAudioUrl(source.url, source.name, false);
  }

  async function playTrackContext(context: Extract<PlaybackContext, { type: "track" | "collection" }>, restart: boolean): Promise<void> {
    if (!restart && htmlAudioRef.current) {
      await htmlAudioRef.current.play();
      return;
    }
    stopAmbientPlayback();
    const record = packages[context.packageId] ?? await idbGetPackage(context.packageId);
    if (!record || record.status !== "ready") throw new Error(`曲包不可用：${context.packageId}`);
    const label = context.type === "collection"
      ? `${ambient.collections[context.collectionId]?.name ?? "集合"} · ${record.name}`
      : record.name;
    setPlaybackContext(context);
    const url = URL.createObjectURL(record.audioBlob);
    audioUrlRef.current = url;
    const loopCurrent = shouldLoopCurrentTrack();
    await playAudioUrl(url, label, true, loopCurrent, loopCurrent ? undefined : () => handleAudioEnded(context));
  }

  async function playAudioUrl(url: string, label: string, isObjectUrl: boolean, loop = true, onEnded?: () => void | Promise<void>): Promise<void> {
    const requestId = audioRequestIdRef.current + 1;
    audioRequestIdRef.current = requestId;
    suppressAudioErrorRef.current = false;
    const audio = new Audio(url);
    htmlAudioRef.current = audio;
    audio.loop = loop && !onEnded;
    audio.volume = Math.max(0, Math.min(1, ambient.volume / 100));
    audio.onloadedmetadata = () => {
      if (audioRequestIdRef.current !== requestId) return;
      setPlaybackProgress({ current: audio.currentTime || 0, duration: Number.isFinite(audio.duration) ? audio.duration : 0 });
    };
    audio.ontimeupdate = () => {
      if (audioRequestIdRef.current !== requestId) return;
      setPlaybackProgress({ current: audio.currentTime || 0, duration: Number.isFinite(audio.duration) ? audio.duration : 0 });
    };
    audio.onplay = () => {
      if (audioRequestIdRef.current === requestId) setIsAudioPlaying(true);
    };
    audio.onpause = () => {
      if (audioRequestIdRef.current === requestId) setIsAudioPlaying(false);
    };
    audio.onended = () => {
      if (audioRequestIdRef.current === requestId) void onEnded?.();
    };
    audio.onerror = () => {
      if (suppressAudioErrorRef.current || audioRequestIdRef.current !== requestId) return;
      setAudioStatus("播放失败");
      if (!isObjectUrl) markRadioInvalid(url);
      toast.error("浏览器无法播放此音源");
    };
    try {
      await audio.play();
    } catch (error) {
      if (audioRequestIdRef.current !== requestId || isInterruptedPlayError(error)) return;
      throw error;
    }
    if (audioRequestIdRef.current !== requestId) return;
    setAudioStatus(`播放中 · ${label}`);
  }

  function markRadioInvalid(url: string): void {
    setAmbient((current) => ({
      ...current,
      customSources: current.customSources.map((source) => source.kind === "radio" && source.url === url ? { ...source, status: "invalid" } : source),
    }));
  }

  function validCollectionIds(collection: AudioCollection): string[] {
    const currentPackages = packagesRef.current;
    return collection.trackPackageIds.filter((id) => currentPackages[id]?.status === "ready");
  }

  function userPlaybackQueue(): Extract<PlaybackContext, { type: "track" | "collection" }>[] {
    const currentAmbient = ambientRef.current;
    const currentPackages = packagesRef.current;
    const queue: Extract<PlaybackContext, { type: "track" | "collection" }>[] = [];
    for (const source of currentAmbient.customSources) {
      if (source.kind === "track" && currentPackages[source.packageId]?.status === "ready") {
        queue.push({ type: "track", sourceId: source.id, packageId: source.packageId });
      }
      if (source.kind === "collection") {
        const collection = currentAmbient.collections[source.collectionId];
        if (!collection) continue;
        for (const packageId of validCollectionIds(collection)) {
          queue.push({ type: "collection", sourceId: source.id, collectionId: source.collectionId, packageId });
        }
      }
    }
    return queue;
  }

  function currentListQueue(context: Extract<PlaybackContext, { type: "track" | "collection" }>): Extract<PlaybackContext, { type: "track" | "collection" }>[] {
    if (context.type !== "collection") return userPlaybackQueue();
    const collection = ambientRef.current.collections[context.collectionId];
    if (!collection) return [];
    return validCollectionIds(collection).map((packageId) => ({ type: "collection", sourceId: context.sourceId, collectionId: context.collectionId, packageId }));
  }

  function contextKey(context: Extract<PlaybackContext, { type: "track" | "collection" }>): string {
    return `${context.type}:${context.sourceId}:${context.type === "collection" ? `${context.collectionId}:` : ""}${context.packageId}`;
  }

  function shouldLoopCurrentTrack(): boolean {
    const mode = ambientRef.current.playbackMode;
    if (mode === "singleLoop" || mode === "listSingleLoop") return true;
    return false;
  }

  function nextPlaybackContext(direction: 1 | -1, baseContext = playbackContext): Extract<PlaybackContext, { type: "track" | "collection" }> | null {
    if (!baseContext || (baseContext.type !== "track" && baseContext.type !== "collection")) return null;
    const mode = ambientRef.current.playbackMode;
    const useList = mode === "listLoop" || mode === "listSingleLoop" || mode === "listShuffle";
    const queue = useList ? currentListQueue(baseContext) : userPlaybackQueue();
    if (queue.length === 0) return null;
    if (mode === "shuffle" || mode === "listShuffle") {
      if (queue.length === 1) return queue[0];
      const current = contextKey(baseContext);
      const candidates = queue.filter((item) => contextKey(item) !== current);
      return candidates[Math.floor(Math.random() * candidates.length)] ?? queue[0];
    }
    const currentIndex = queue.findIndex((item) => contextKey(item) === contextKey(baseContext));
    const nextIndex = currentIndex < 0 ? 0 : currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < queue.length) return queue[nextIndex];
    if (mode === "listLoop") return direction > 0 ? queue[0] : queue[queue.length - 1];
    return null;
  }

  async function handleAudioEnded(context: Extract<PlaybackContext, { type: "track" | "collection" }>): Promise<void> {
    const next = nextPlaybackContext(1, context);
    if (next) {
      await playTrackContext(next, true);
      return;
    }
    setIsAudioPlaying(false);
    setAudioStatus("播放结束");
  }

  function playAdjacentTrack(direction: 1 | -1): void {
    const next = nextPlaybackContext(direction);
    if (!next) {
      toast.info(direction > 0 ? "已经是最后一首" : "已经是第一首");
      return;
    }
    void playTrackContext(next, true);
    setAmbient((current) => ({ ...current, selectedSourceId: next.sourceId, enabled: true }));
    playbackKeyRef.current = next.sourceId;
  }

  function toggleAudioPlayback(): void {
    if (htmlAudioRef.current) {
      if (htmlAudioRef.current.paused) {
        void htmlAudioRef.current.play();
      } else {
        htmlAudioRef.current.pause();
      }
      return;
    }
    if (noiseRef.current) {
      stopAmbientPlayback();
      setAmbient((current) => ({ ...current, enabled: false }));
      playbackKeyRef.current = "off";
      return;
    }
    playbackKeyRef.current = selectedSource.id;
    void startAmbientPlayback(selectedSource);
    setAmbient((current) => ({ ...current, enabled: true }));
  }

  function seekAudio(value: string): void {
    if (!htmlAudioRef.current || !playbackProgress.duration) return;
    const nextTime = clampNumber(value, 0, Math.floor(playbackProgress.duration), 0);
    htmlAudioRef.current.currentTime = nextTime;
    setPlaybackProgress((current) => ({ ...current, current: nextTime }));
  }

  function closeAddMenu(): void {
    setAddMenuOpen(false);
    setAddMenuStep("root");
  }

  function positionAddPopover(step: AddMenuStep): void {
    const section = sourceSectionRef.current;
    const button = addButtonRef.current;
    if (!section || !button) return;
    const gap = 8;
    const popoverWidth = step === "collection" || step === "radio" ? 214 : 152;
    const sectionRect = section.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const buttonLeft = buttonRect.left - sectionRect.left;
    const buttonRight = buttonRect.right - sectionRect.left;
    let left = buttonRight + gap;
    if (left + popoverWidth > sectionRect.width) left = buttonLeft - popoverWidth - gap;
    if (left < 0) left = Math.max(0, sectionRect.width - popoverWidth);
    setAddPopoverPosition({
      left,
      top: Math.max(0, buttonRect.top - sectionRect.top),
    });
  }

  function pomodoroStatOptions(): Array<{ id: PomodoroStatView; label: string; value: string }> {
    return [
      { id: "sessionCount", label: "本次完成", value: `${state.sessionFocusCount} 个番茄` },
      { id: "todayCount", label: "今日完成", value: `${state.completedFocusCountToday} 个番茄` },
      { id: "totalCount", label: "累计完成", value: `${state.completedFocusCountTotal} 个番茄` },
      { id: "sessionFocus", label: "本次专注", value: formatClock(displayedSessionFocusSeconds) },
      { id: "todayFocus", label: "今日专注", value: formatClock(displayedTodayFocusSeconds) },
      { id: "totalFocus", label: "累计专注", value: formatClock(displayedTotalFocusSeconds) },
    ];
  }

  function selectedPomodoroStat() {
    return pomodoroStatOptions().find((option) => option.id === pomodoroStatView) ?? pomodoroStatOptions()[0];
  }

  const menuSummary = useMemo(() => (
    state.mode === "pomodoro"
      ? `${phaseLabel} ${formatClock(displaySeconds)} · 本次 ${state.sessionFocusCount} 个`
      : `本次 ${formatClock(displaySeconds)}`
  ), [displaySeconds, phaseLabel, state.mode, state.sessionFocusCount]);

  function toggle(): void {
    setState((current) => {
      const currentTime = Date.now();
      if (current.running) {
        if (current.mode === "stopwatch") {
          return { ...current, running: false, stopwatchAccumulated: stopwatchSeconds(current, currentTime), stopwatchStartedAt: null };
        }
        const settled = settleRunningFocusTime(current, currentTime);
        return {
          ...settled,
          running: false,
          pomodoroRemainingSeconds: remainingPomodoroSeconds(current, currentTime),
          pomodoroStartedAt: null,
          pomodoroDeadlineAt: null,
        };
      }
      if (current.mode === "stopwatch") return { ...current, running: true, stopwatchStartedAt: currentTime };
      const remaining = current.pomodoroRemainingSeconds > 0 ? current.pomodoroRemainingSeconds : phaseDurationSeconds(current.phase, current.settings);
      return {
        ...current,
        running: true,
        pomodoroStartedAt: currentTime,
        pomodoroDeadlineAt: currentTime + remaining * 1000,
        pomodoroRemainingSeconds: remaining,
        showCompletionOverlay: false,
      };
    });
  }

  function reset(): void {
    setState((current) => current.mode === "stopwatch"
      ? { ...current, running: false, stopwatchAccumulated: 0, stopwatchStartedAt: null }
      : (() => {
        const settled = settleRunningFocusTime(current);
        return {
          ...settled,
          running: false,
          phase: "focus",
          pomodoroStartedAt: null,
          pomodoroDeadlineAt: null,
          pomodoroRemainingSeconds: current.settings.focusMinutes * 60,
          cycleFocusCount: 0,
          sessionFocusCount: 0,
          sessionFocusSeconds: 0,
          focusCompletionCounts: true,
          showCompletionOverlay: false,
          lastCompletedPhase: null,
        };
      })());
  }

  function switchMode(mode: TimerMode): void {
    setState((current) => {
      const currentTime = Date.now();
      const paused = current.running && current.mode === "stopwatch"
        ? { ...current, stopwatchAccumulated: stopwatchSeconds(current, currentTime), stopwatchStartedAt: null }
        : current.running && current.mode === "pomodoro"
          ? { ...settleRunningFocusTime(current, currentTime), pomodoroRemainingSeconds: remainingPomodoroSeconds(current, currentTime), pomodoroStartedAt: null, pomodoroDeadlineAt: null }
          : current;
      return { ...paused, mode, running: false };
    });
  }

  function updateNumericSetting(key: SettingKey, value: string): void {
    setState((current) => {
      const nextSettings = sanitizeSettings({ ...current.settings, [key]: value });
      const shouldRefreshRemaining = current.mode === "pomodoro" && !current.running
        && ((current.phase === "focus" && key === "focusMinutes")
          || (current.phase === "shortBreak" && key === "shortBreakMinutes")
          || (current.phase === "longBreak" && key === "longBreakMinutes"));
      return {
        ...current,
        settings: nextSettings,
        pomodoroRemainingSeconds: shouldRefreshRemaining ? phaseDurationSeconds(current.phase, nextSettings) : current.pomodoroRemainingSeconds,
      };
    });
  }

  function toggleSetting(key: keyof Pick<TimerSettings, "autoStartNext" | "soundEnabled" | "fullscreenEffect">): void {
    setState((current) => ({ ...current, settings: { ...current.settings, [key]: !current.settings[key] } }));
  }

  function skipPhase(): void {
    setState((current) => {
      if (current.mode !== "pomodoro") return current;
      const nextPhase = nextPhaseAfter(current);
      const settled = settleRunningFocusTime(current);
      return {
        ...settled,
        running: false,
        phase: nextPhase,
        pomodoroStartedAt: null,
        pomodoroDeadlineAt: null,
        pomodoroRemainingSeconds: phaseDurationSeconds(nextPhase, current.settings),
        focusCompletionCounts: true,
        showCompletionOverlay: false,
      };
    });
  }

  function dismissOverlay(): void {
    setState((current) => ({ ...current, showCompletionOverlay: false }));
  }

  function startCurrentPhase(): void {
    setState((current) => {
      if (current.mode !== "pomodoro") return current;
      const currentTime = Date.now();
      const duration = current.pomodoroRemainingSeconds > 0 ? current.pomodoroRemainingSeconds : phaseDurationSeconds(current.phase, current.settings);
      return {
        ...current,
        running: true,
        pomodoroStartedAt: currentTime,
        pomodoroDeadlineAt: currentTime + duration * 1000,
        showCompletionOverlay: false,
      };
    });
  }

  function extendFocus(): void {
    setState((current) => {
      const currentTime = Date.now();
      const duration = 5 * 60;
      const settled = settleRunningFocusTime(current, currentTime);
      return {
        ...settled,
        mode: "pomodoro",
        running: true,
        phase: "focus",
        pomodoroStartedAt: currentTime,
        pomodoroDeadlineAt: currentTime + duration * 1000,
        pomodoroRemainingSeconds: duration,
        focusCompletionCounts: false,
        showCompletionOverlay: false,
      };
    });
  }

  function selectSource(source: AudioSource): void {
    if (source.kind === "track" && !packages[source.packageId]) {
      toast.error(`曲包资源丢失：${source.packageId}`);
      return;
    }
    if (source.kind === "collection" && !ambient.collections[source.collectionId]) {
      toast.error("集合已失效");
      return;
    }
    setAmbient((current) => ({ ...current, enabled: true, selectedSourceId: source.id }));
    playbackKeyRef.current = "";
  }

  function triggerImport(collectionId?: string): void {
    setImportTarget({ collectionId });
    fileInputRef.current?.click();
  }

  async function handlePackageFiles(files: FileList | null): Promise<void> {
    if (!files || files.length === 0) return;
    try {
      const selectedFiles = Array.from(files);
      const record = selectedFiles.length === 1 && extensionOf(selectedFiles[0].name) === "moepack"
        ? await parseMoePack(selectedFiles[0])
        : await parseTrackPackage(selectedFiles);
      await idbPutPackage(record);
      await refreshPackages();
      addPackageReference(record.packageId, importTarget?.collectionId);
      toast.success(`已导入：${record.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导入曲包失败");
    } finally {
      setImportTarget(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function triggerAmbientCover(target: { type: "collection"; collectionId: string } | { type: "radio"; sourceId: string }): void {
    ambientCoverTargetRef.current = target;
    ambientCoverInputRef.current?.click();
  }

  async function handleAmbientCoverFile(file: File | null): Promise<void> {
    const target = ambientCoverTargetRef.current;
    if (!target || !file) return;
    const ext = extensionOf(file.name);
    if (!["png", "jpg", "jpeg", "webp"].includes(ext)) {
      toast.error("封面暂只支持 png / jpg / jpeg / webp");
      return;
    }
    const coverId = target.type === "collection" ? `collection:${target.collectionId}` : `radio:${target.sourceId}`;
    try {
      await idbPutAmbientCover({ coverId, fileName: file.name, blob: file, updatedAt: Date.now() });
      setAmbient((current) => {
        if (target.type === "radio") {
          return {
            ...current,
            customSources: current.customSources.map((source) => source.kind === "radio" && source.id === target.sourceId
              ? { ...source, coverFileName: file.name }
              : source),
          };
        }
        const collection = current.collections[target.collectionId];
        if (!collection) return current;
        return {
          ...current,
          collections: {
            ...current.collections,
            [target.collectionId]: { ...collection, coverFileName: file.name, updatedAt: Date.now() },
          },
        };
      });
      await refreshPackages();
      toast.success("封面已更新");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存封面失败");
    } finally {
      ambientCoverTargetRef.current = null;
      if (ambientCoverInputRef.current) ambientCoverInputRef.current.value = "";
    }
  }

  async function removeAmbientCover(target: { type: "collection"; collectionId: string } | { type: "radio"; sourceId: string }): Promise<void> {
    const coverId = target.type === "collection" ? `collection:${target.collectionId}` : `radio:${target.sourceId}`;
    try {
      await idbDeleteAmbientCover(coverId);
      setAmbient((current) => {
        if (target.type === "radio") {
          return {
            ...current,
            customSources: current.customSources.map((source) => {
              if (source.kind !== "radio" || source.id !== target.sourceId) return source;
              const { coverFileName: _coverFileName, ...nextSource } = source;
              return nextSource;
            }),
          };
        }
        const collection = current.collections[target.collectionId];
        if (!collection) return current;
        const { coverFileName: _coverFileName, ...nextCollection } = collection;
        return {
          ...current,
          collections: {
            ...current.collections,
            [target.collectionId]: { ...nextCollection, updatedAt: Date.now() },
          },
        };
      });
      await refreshPackages();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除封面失败");
    }
  }

  async function parseMoePack(file: File): Promise<TrackPackageRecord> {
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(await fileToBytes(file));
    } catch {
      throw new Error("MoePack 解包失败，请确认文件格式正确");
    }

    const manifestEntry = entries["manifest.json"];
    if (!manifestEntry) throw new Error("MoePack 缺少 manifest.json");
    const manifest = JSON.parse(strFromU8(manifestEntry)) as {
      packageId?: string;
      name?: string;
      artist?: string;
      version?: number;
      audio?: string;
      cover?: string;
      loop?: boolean;
      duration?: number;
    };
    return buildTrackRecordFromManifest(manifest, entries);
  }

  async function parseTrackPackage(files: File[]): Promise<TrackPackageRecord> {
    const manifestFile = files.find((file) => extensionOf(file.name) === "json");
    if (!manifestFile) throw new Error("请选择曲包 manifest JSON");
    const manifest = JSON.parse(await manifestFile.text()) as {
      packageId?: string;
      name?: string;
      artist?: string;
      version?: number;
      audio?: string;
      cover?: string;
      loop?: boolean;
      duration?: number;
    };
    const entries: Record<string, Uint8Array> = {};
    for (const file of files) entries[file.name] = await fileToBytes(file);
    return buildTrackRecordFromManifest(manifest, entries, packages[manifest.packageId ?? ""]?.importedAt);
  }

  function buildTrackRecordFromManifest(
    manifest: {
      packageId?: string;
      name?: string;
      artist?: string;
      version?: number;
      audio?: string;
      cover?: string;
      loop?: boolean;
      duration?: number;
    },
    entries: Record<string, Uint8Array>,
    existingImportedAt?: number,
  ): TrackPackageRecord {
    if (!manifest.packageId?.trim()) throw new Error("manifest 缺少 packageId");
    if (!manifest.name?.trim()) throw new Error("manifest 缺少 name");
    if (!manifest.audio?.trim()) throw new Error("manifest 缺少 audio");
    const audioExt = extensionOf(manifest.audio);
    if (!["wav", "ogg", "mp3"].includes(audioExt)) throw new Error("暂只支持 wav / ogg / mp3");
    const audioEntry = entries[manifest.audio] ?? entries[`./${manifest.audio}`];
    if (!audioEntry) throw new Error(`缺少音频文件：${manifest.audio}`);
    let coverEntry: Uint8Array | undefined;
    if (manifest.cover) {
      const coverExt = extensionOf(manifest.cover);
      if (!["png", "jpg", "jpeg", "webp"].includes(coverExt)) throw new Error("封面暂只支持 png / jpg / jpeg / webp");
      coverEntry = entries[manifest.cover] ?? entries[`./${manifest.cover}`];
      if (!coverEntry) throw new Error(`缺少封面文件：${manifest.cover}`);
    }
    const nowTime = Date.now();
    return {
      packageId: manifest.packageId.trim(),
      name: manifest.name.trim(),
      artist: manifest.artist?.trim() || undefined,
      version: clampNumber(manifest.version, 1, 9999, 1),
      audioFileName: manifest.audio,
      audioBlob: bytesToBlob(audioEntry, mimeFromExtension(manifest.audio)),
      coverFileName: manifest.cover,
      coverBlob: coverEntry && manifest.cover ? bytesToBlob(coverEntry, mimeFromExtension(manifest.cover)) : undefined,
      duration: Number.isFinite(Number(manifest.duration)) ? Number(manifest.duration) : undefined,
      importedAt: existingImportedAt ?? packages[manifest.packageId.trim()]?.importedAt ?? nowTime,
      updatedAt: nowTime,
      status: "ready",
    };
  }

  function addPackageReference(packageId: string, collectionId?: string): void {
    setAmbient((current) => {
      if (collectionId) {
        const collection = current.collections[collectionId];
        if (!collection) return current;
        if (collection.trackPackageIds.includes(packageId)) {
          toast.warning("当前集合已包含这首歌");
          return current;
        }
        return {
          ...current,
          collections: {
            ...current.collections,
            [collectionId]: { ...collection, trackPackageIds: [...collection.trackPackageIds, packageId], updatedAt: Date.now() },
          },
        };
      }
      const exists = current.customSources.some((source) => source.kind === "track" && source.packageId === packageId);
      if (exists) {
        toast.warning("顶层列表已包含这首歌");
        return current;
      }
      const source: TrackSource = { id: uid("track"), kind: "track", packageId };
      return { ...current, customSources: [...current.customSources, source] };
    });
    if (!collectionId) setSourceView({ type: "grid" });
  }

  function createCollection(): void {
    const name = collectionDraft.trim() || "新建集合";
    const collectionId = uid("collection");
    const source: CollectionSource = { id: uid("source"), kind: "collection", collectionId };
    const nowTime = Date.now();
    setAmbient((current) => ({
      ...current,
      customSources: [...current.customSources, source],
      collections: {
        ...current.collections,
        [collectionId]: { id: collectionId, name, trackPackageIds: [], createdAt: nowTime, updatedAt: nowTime },
      },
    }));
    setCollectionDraft("");
    setAddMenuOpen(false);
    setAddMenuStep("root");
    setSourceView({ type: "collection", collectionId });
  }

  function createRadio(): void {
    const name = radioDraft.name.trim() || "URL 电台";
    const url = radioDraft.url.trim();
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("仅支持 http/https URL");
    } catch {
      toast.error("请输入有效的 http/https 音频 URL");
      return;
    }
    const source: RadioSource = { id: uid("radio"), kind: "radio", name, url, status: "ready" };
    setAmbient((current) => ({ ...current, customSources: [...current.customSources, source] }));
    setRadioDraft({ name: "", url: "" });
    setAddMenuOpen(false);
    setAddMenuStep("root");
    setSourceView({ type: "grid" });
  }

  function deleteSource(sourceId: string): void {
    const deletingSource = ambient.customSources.find((item) => item.id === sourceId);
    if (deletingSource?.kind === "collection") void idbDeleteAmbientCover(`collection:${deletingSource.collectionId}`);
    if (deletingSource?.kind === "radio") void idbDeleteAmbientCover(`radio:${deletingSource.id}`);
    setAmbient((current) => {
      const source = current.customSources.find((item) => item.id === sourceId);
      const collections = { ...current.collections };
      if (source?.kind === "collection") delete collections[source.collectionId];
      const customSources = current.customSources.filter((item) => item.id !== sourceId);
      return {
        ...current,
        customSources,
        collections,
        selectedSourceId: current.selectedSourceId === sourceId ? SYSTEM_SOURCES[0].id : current.selectedSourceId,
      };
    });
    setSourceView({ type: "grid" });
  }

  function renameSource(sourceId: string): void {
    const name = editingName.trim();
    if (!name) return;
    setAmbient((current) => {
      const source = current.customSources.find((item) => item.id === sourceId);
      if (!source) return current;
      if (source.kind === "radio") {
        return { ...current, customSources: current.customSources.map((item) => item.id === sourceId && item.kind === "radio" ? { ...item, name } : item) };
      }
      if (source.kind === "collection") {
        const collection = current.collections[source.collectionId];
        if (!collection) return current;
        return {
          ...current,
          collections: { ...current.collections, [collection.id]: { ...collection, name, updatedAt: Date.now() } },
        };
      }
      return current;
    });
    toast.success("已保存名称");
  }

  function updateRadio(sourceId: string, url: string): void {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("bad");
    } catch {
      toast.error("请输入有效的 http/https URL");
      return;
    }
    setAmbient((current) => ({
      ...current,
      customSources: current.customSources.map((source) => source.id === sourceId && source.kind === "radio" ? { ...source, url, status: "ready" } : source),
    }));
  }

  function reorderSources(targetId: string): void {
    if (!dragSourceId || dragSourceId === targetId) return;
    setAmbient((current) => {
      const from = current.customSources.findIndex((source) => source.id === dragSourceId);
      const to = current.customSources.findIndex((source) => source.id === targetId);
      if (from < 0 || to < 0) return current;
      const next = [...current.customSources];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...current, customSources: next };
    });
    setDragSourceId(null);
  }

  function reorderCollectionTrack(collectionId: string, targetPackageId: string): void {
    if (!dragTrackId || dragTrackId === targetPackageId) return;
    setAmbient((current) => {
      const collection = current.collections[collectionId];
      if (!collection) return current;
      const from = collection.trackPackageIds.indexOf(dragTrackId);
      const to = collection.trackPackageIds.indexOf(targetPackageId);
      if (from < 0 || to < 0) return current;
      const nextIds = [...collection.trackPackageIds];
      const [moved] = nextIds.splice(from, 1);
      nextIds.splice(to, 0, moved);
      return {
        ...current,
        collections: {
          ...current.collections,
          [collectionId]: { ...collection, trackPackageIds: nextIds, updatedAt: Date.now() },
        },
      };
    });
    setDragTrackId(null);
  }

  function removeCollectionTrack(collectionId: string, packageId: string): void {
    setAmbient((current) => {
      const collection = current.collections[collectionId];
      if (!collection) return current;
      return {
        ...current,
        collections: {
          ...current.collections,
          [collectionId]: { ...collection, trackPackageIds: collection.trackPackageIds.filter((id) => id !== packageId), updatedAt: Date.now() },
        },
      };
    });
  }

  function updateBuilderName(name: string): void {
    setPackBuilder((current) => {
      const next = { ...current, name };
      return { ...next, packageId: next.manualPackageId ? next.packageId : autoPackageId(next) };
    });
  }

  function updateBuilderArtist(artist: string): void {
    setPackBuilder((current) => {
      const next = { ...current, artist };
      return { ...next, packageId: next.manualPackageId ? next.packageId : autoPackageId(next) };
    });
  }

  function updateBuilderAudio(file: File | null): void {
    setPackBuilder((current) => {
      const next = {
        ...current,
        audioFile: file,
        name: current.name || file?.name.replace(/\.[^.]+$/, "") || "",
      };
      return { ...next, packageId: next.manualPackageId ? next.packageId : autoPackageId(next) };
    });
  }

  function toggleManualPackageId(): void {
    setPackBuilder((current) => {
      const manualPackageId = !current.manualPackageId;
      return {
        ...current,
        manualPackageId,
        packageId: manualPackageId ? current.packageId : autoPackageId(current),
      };
    });
  }

  async function buildMoePack(): Promise<void> {
    if (!packBuilder.name.trim()) {
      toast.error("请填写曲目名称");
      return;
    }
    if (!packBuilder.packageId.trim()) {
      toast.error("请填写 Package ID");
      return;
    }
    if (!packBuilder.audioFile) {
      toast.error("请选择音频文件");
      return;
    }
    const audioExt = extensionOf(packBuilder.audioFile.name);
    if (!["wav", "ogg", "mp3"].includes(audioExt)) {
      toast.error("音频暂只支持 wav / ogg / mp3");
      return;
    }
    if (packBuilder.coverFile && !["png", "jpg", "jpeg", "webp"].includes(extensionOf(packBuilder.coverFile.name))) {
      toast.error("封面暂只支持 png / jpg / jpeg / webp");
      return;
    }

    const audioName = `audio.${audioExt}`;
    const coverName = packBuilder.coverFile ? `cover.${extensionOf(packBuilder.coverFile.name)}` : undefined;
    const manifest = {
      packageId: packBuilder.packageId.trim(),
      name: packBuilder.name.trim(),
      artist: packBuilder.artist.trim() || undefined,
      version: packBuilder.version,
      audio: audioName,
      cover: coverName,
    };
    const files: Record<string, Uint8Array> = {
      "manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
      [audioName]: await fileToBytes(packBuilder.audioFile),
    };
    if (packBuilder.coverFile && coverName) files[coverName] = await fileToBytes(packBuilder.coverFile);
    const zipped = zipSync(files, { level: 6 });
    const blob = new Blob([zipped], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeFileName(packBuilder.name, "moereview-track")}.moepack`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("MoePack 已生成");
  }

  return (
    <span className="study-timer" ref={rootRef} data-mode={state.mode} data-phase={state.phase} title={title}>
      <button type="button" className="study-timer-btn" onClick={toggle} aria-label={state.running ? "暂停计时" : "开始计时"}>
        {state.running ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      </button>
      <button
        type="button"
        className="study-timer-time"
        onClick={() => setMenuOpen((open) => !open)}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        aria-label={`打开计时器菜单，${menuSummary}`}
      >
        {formatClock(displaySeconds)}
      </button>
      <button type="button" className="study-timer-btn study-timer-reset" onClick={reset} aria-label="重置计时" title="重置">
        <RotateCcw size={14} />
      </button>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".moepack,.json,.wav,.ogg,.mp3,.png,.jpg,.jpeg,.webp,application/zip,application/json,audio/wav,audio/ogg,audio/mpeg,image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => void handlePackageFiles(event.target.files)}
      />
      <input
        ref={builderAudioInputRef}
        type="file"
        accept=".wav,.ogg,.mp3,audio/wav,audio/ogg,audio/mpeg"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          updateBuilderAudio(file);
        }}
      />
      <input
        ref={builderCoverInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => setPackBuilder((current) => ({ ...current, coverFile: event.target.files?.[0] ?? null }))}
      />
      <input
        ref={ambientCoverInputRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => void handleAmbientCoverFile(event.target.files?.[0] ?? null)}
      />

      {menuOpen && (
        <div className="study-timer-menu study-timer-menu-wide" role="dialog" aria-label="计时器设置">
          <div className="study-timer-menu-head">
            <span>{activePanel === "timer" ? modeLabel : "声音"}</span>
            <strong>{activePanel === "timer" ? formatClock(displaySeconds) : selectedSourceName(selectedSource, ambient.collections, packages)}</strong>
          </div>
          <div className="study-timer-top-tabs" role="tablist" aria-label="菜单面板">
            <button type="button" className={activePanel === "timer" ? "active" : ""} onClick={() => setActivePanel("timer")}>计时</button>
            <button type="button" className={activePanel === "audio" ? "active" : ""} onClick={() => setActivePanel("audio")}>声音</button>
          </div>
          {activePanel === "timer" ? renderTimerPanel() : renderAudioPanel()}
        </div>
      )}

      {state.showCompletionOverlay && createPortal(
        <PomodoroCompletionOverlay completedPhase={state.lastCompletedPhase} nextPhase={state.phase} autoStarted={state.running} onDismiss={dismissOverlay} onStart={startCurrentPhase} onExtendFocus={extendFocus} />,
        getOverlayPortalTarget(),
      )}
    </span>
  );

  function renderTimerPanel() {
    return (
      <>
        <div className="study-timer-mode-pills" role="tablist" aria-label="计时模式">
          <button type="button" className={state.mode === "stopwatch" ? "active" : ""} onClick={() => switchMode("stopwatch")}>秒表</button>
          <button type="button" className={state.mode === "pomodoro" ? "active" : ""} onClick={() => switchMode("pomodoro")}>番茄钟</button>
        </div>
        {state.mode === "pomodoro" ? (
          <>
            <div className="study-timer-stat-picker">
              <button type="button" onClick={() => setPomodoroStatMenuOpen((open) => !open)}>
                <span>{selectedPomodoroStat().label}</span>
                <strong>{selectedPomodoroStat().value}</strong>
              </button>
              {pomodoroStatMenuOpen && (
                <div className="study-timer-stat-popover">
                  {pomodoroStatOptions().map((option) => (
                    <button key={option.id} type="button" className={pomodoroStatView === option.id ? "active" : ""} onClick={() => {
                      setPomodoroStatView(option.id);
                      setPomodoroStatMenuOpen(false);
                    }}>
                      <span>{option.label}</span>
                      <strong>{option.value}</strong>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="study-timer-fields">
              <TimerNumberField label="专注" value={state.settings.focusMinutes} onChange={(value) => updateNumericSetting("focusMinutes", value)} />
              <TimerNumberField label="短休" value={state.settings.shortBreakMinutes} onChange={(value) => updateNumericSetting("shortBreakMinutes", value)} />
              <TimerNumberField label="长休" value={state.settings.longBreakMinutes} onChange={(value) => updateNumericSetting("longBreakMinutes", value)} />
              <TimerNumberField label="长休间隔" value={state.settings.longBreakEvery} suffix="个" onChange={(value) => updateNumericSetting("longBreakEvery", value)} />
            </div>
            <TimerSwitch label="自动进入下一阶段" checked={state.settings.autoStartNext} onClick={() => toggleSetting("autoStartNext")} />
            <TimerSwitch label="声音提醒" checked={state.settings.soundEnabled} onClick={() => toggleSetting("soundEnabled")} />
            <TimerSwitch label="完成动画" checked={state.settings.fullscreenEffect} onClick={() => toggleSetting("fullscreenEffect")} />
            <button type="button" className="study-timer-menu-action" onClick={skipPhase}><FastForward size={14} />跳过当前阶段</button>
          </>
        ) : (
          <>
            <div className="study-timer-stats"><span>本次学习</span><strong>{formatClock(displaySeconds)}</strong></div>
            <div className="study-timer-stats"><span>累计专注</span><strong>{formatClock(state.totalFocusSeconds)}</strong></div>
          </>
        )}
      </>
    );
  }

  function renderAudioPanel() {
    if (sourceView.type === "add") return renderAddView();
    if (sourceView.type === "sourceSettings") return renderSourceSettings(sourceView.sourceId);
    if (sourceView.type === "collection") return renderCollectionView(sourceView.collectionId);
    if (sourceView.type === "libraryPicker") return renderLibraryPicker(sourceView.collectionId);
    if (sourceView.type === "packBuilder") return renderPackBuilder();
    const allSources: AudioSource[] = [...SYSTEM_SOURCES, ...ambient.customSources];
    return (
      <>
        <div className="ambient-toolbar">
          <TimerSwitch label="环境音" checked={ambient.enabled} onClick={() => {
            setAmbient((current) => ({ ...current, enabled: !current.enabled }));
            playbackKeyRef.current = "";
          }} />
        </div>
        <div className="ambient-source-section" ref={sourceSectionRef}>
          <div className="ambient-source-grid">
            {allSources.map((source) => renderSourceTile(source))}
            <button type="button" ref={addButtonRef} className="ambient-source-tile ambient-add-tile" onClick={() => {
              if (addMenuOpen) {
                closeAddMenu();
                return;
              }
              setAddMenuStep("root");
              setAddMenuOpen(true);
              window.requestAnimationFrame(() => positionAddPopover("root"));
            }} title="添加音源">
              <Plus size={20} />
            </button>
          </div>
          {addMenuOpen && renderAddPopover()}
        </div>
        {renderAudioTransport()}
        <label className="study-timer-volume">
          <span>音量</span>
          <input type="range" min="0" max="100" value={ambient.volume} onChange={(event) => {
            setAmbient((current) => ({ ...current, volume: clampNumber(event.target.value, 0, 100, current.volume) }));
            playbackKeyRef.current = "";
          }} />
          <output>{ambient.volume}%</output>
        </label>
        <div className="study-timer-segmented ambient-play-mode" role="tablist" aria-label="播放方式">
          {(["manual", "timerRunning", "pomodoroFocus"] as AmbientPlayMode[]).map((mode) => (
            <button key={mode} type="button" className={ambient.playMode === mode ? "active" : ""} onClick={() => {
              setAmbient((current) => ({ ...current, playMode: mode }));
              playbackKeyRef.current = "";
            }}>{PLAY_MODE_LABELS[mode]}</button>
          ))}
        </div>
        <div className="study-timer-stats"><span>状态</span><strong>{audioStatus}</strong></div>
        <button type="button" className="study-timer-menu-action" onClick={() => {
          setAmbient((current) => ({ ...current, enabled: !current.enabled }));
          playbackKeyRef.current = "";
        }}>
          {ambient.enabled ? <Pause size={14} /> : <Play size={14} />}
          {ambient.enabled ? "暂停环境音" : "播放环境音"}
        </button>
      </>
    );
  }

  function renderAudioTransport() {
    const hasTimedAudio = playbackContext?.type === "track" || playbackContext?.type === "collection" || playbackContext?.type === "radio";
    const canTraverse = playbackContext?.type === "track" || playbackContext?.type === "collection";
    const progressMax = Math.max(1, Math.floor(playbackProgress.duration || 0));
    const progressValue = Math.min(progressMax, Math.floor(playbackProgress.current || 0));
    return (
      <div className="ambient-player">
        <div className="ambient-player-main">
          <button type="button" title="上一首" disabled={!canTraverse} onClick={() => playAdjacentTrack(-1)}><SkipBack size={14} /></button>
          <button type="button" title={isAudioPlaying ? "暂停" : "播放"} onClick={toggleAudioPlayback}>{isAudioPlaying ? <Pause size={14} /> : <Play size={14} />}</button>
          <button type="button" title="下一首" disabled={!canTraverse} onClick={() => playAdjacentTrack(1)}><SkipForward size={14} /></button>
          <div className="ambient-player-title">
            <span>{selectedSourceName(selectedSource, ambient.collections, packages)}</span>
            <small>{playbackContext?.type === "system" ? "系统环境音" : playbackContext?.type === "radio" ? "URL 电台" : audioStatus}</small>
          </div>
          <div className="ambient-play-mode-menu">
            <button type="button" onClick={() => setPlayModeMenuOpen((open) => !open)}><Shuffle size={13} />{AUDIO_PLAYBACK_MODE_LABELS[ambient.playbackMode]}</button>
            {playModeMenuOpen && (
              <div className="ambient-play-mode-popover">
                {(Object.keys(AUDIO_PLAYBACK_MODE_LABELS) as AudioPlaybackMode[]).map((mode) => (
                  <button key={mode} type="button" className={ambient.playbackMode === mode ? "active" : ""} onClick={() => {
                    setAmbient((current) => ({ ...current, playbackMode: mode }));
                    setPlayModeMenuOpen(false);
                  }}>{AUDIO_PLAYBACK_MODE_LABELS[mode]}</button>
                ))}
              </div>
            )}
          </div>
        </div>
        <label className="ambient-progress">
          <input type="range" min="0" max={progressMax} value={progressValue} disabled={!hasTimedAudio || !playbackProgress.duration} onChange={(event) => seekAudio(event.target.value)} />
          <span>{formatClock(progressValue)} / {playbackProgress.duration ? formatClock(playbackProgress.duration) : "--:--"}</span>
        </label>
      </div>
    );
  }

  function renderAddPopover() {
    if (addMenuStep === "package") {
      return (
        <div className="ambient-add-popover" ref={addPopoverRef} style={addPopoverPosition}>
          <button type="button" onClick={() => { closeAddMenu(); setSourceView({ type: "libraryPicker" }); }}><Music size={14} />曲包库</button>
          <button type="button" onClick={() => { closeAddMenu(); triggerImport(); }}><Upload size={14} />导入</button>
          <button type="button" onClick={() => { closeAddMenu(); setSourceView({ type: "packBuilder" }); }}><Sparkles size={14} />制作曲包</button>
        </div>
      );
    }

    if (addMenuStep === "collection") {
      return (
        <div className="ambient-add-popover ambient-add-popover-form" ref={addPopoverRef} style={addPopoverPosition}>
          <label><span>集合名称</span><input value={collectionDraft} onChange={(event) => setCollectionDraft(event.target.value)} placeholder="新建集合" /></label>
          <button type="button" onClick={createCollection}><ListMusic size={14} />新建集合</button>
        </div>
      );
    }

    if (addMenuStep === "radio") {
      return (
        <div className="ambient-add-popover ambient-add-popover-form" ref={addPopoverRef} style={addPopoverPosition}>
          <label><span>电台名称</span><input value={radioDraft.name} onChange={(event) => setRadioDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="URL 电台" /></label>
          <label><span>电台 URL</span><input value={radioDraft.url} onChange={(event) => setRadioDraft((draft) => ({ ...draft, url: event.target.value }))} placeholder="https://..." /></label>
          <button type="button" onClick={createRadio}><Radio size={14} />添加 URL 电台</button>
        </div>
      );
    }

    return (
      <div className="ambient-add-popover" ref={addPopoverRef} style={addPopoverPosition}>
        <button type="button" onClick={() => setAddMenuStep("package")}><Music size={14} />添加曲包</button>
        <button type="button" onClick={() => setAddMenuStep("collection")}><ListMusic size={14} />新建集合</button>
        <button type="button" onClick={() => setAddMenuStep("radio")}><Radio size={14} />添加 URL 电台</button>
      </div>
    );
  }

  function renderSourceTile(source: AudioSource) {
    const name = selectedSourceName(source, ambient.collections, packages);
    const badge = source.kind === "system" ? "系统" : source.kind === "track" ? (packages[source.packageId] ? "单曲" : "失效") : source.kind === "collection" ? "集合" : source.status === "invalid" ? "失效" : "电台";
    const cover = source.kind === "track"
      ? coverUrls[source.packageId]
      : source.kind === "collection"
        ? ambientCoverUrls[`collection:${source.collectionId}`]
        : source.kind === "radio"
          ? ambientCoverUrls[`radio:${source.id}`]
          : undefined;
    const selected = ambient.selectedSourceId === source.id;
    const draggable = source.kind !== "system";
    const tileKind = badge === "失效" ? "invalid" : source.kind;
    return (
      <button
        type="button"
        key={source.id}
        className={`ambient-source-tile${selected ? " active" : ""}${badge === "失效" ? " invalid" : ""}`}
        data-kind={tileKind}
        title={name}
        draggable={draggable}
        onDragStart={() => draggable && setDragSourceId(source.id)}
        onDragOver={(event) => draggable && event.preventDefault()}
        onDrop={() => draggable && reorderSources(source.id)}
        onClick={() => selectSource(source)}
      >
        <span className="ambient-source-badge" aria-label={badge}><SourceBadgeIcon kind={tileKind} /></span>
        {source.kind !== "system" && (
          <span
            className="ambient-source-settings"
            role="button"
            tabIndex={0}
            onClick={(event) => {
              event.stopPropagation();
              setEditingName(name === "已失效" ? "" : name);
              setSourceView(source.kind === "collection" ? { type: "collection", collectionId: source.collectionId } : { type: "sourceSettings", sourceId: source.id });
            }}
          >
            <Settings2 size={13} />
          </span>
        )}
        {cover ? <img src={cover} alt="" /> : <DefaultAudioIcon kind={source.kind} />}
        <span className="ambient-source-name" style={{ fontSize: tileNameFontSize(name) }}>{name}</span>
      </button>
    );
  }

  function renderAddView() {
    return (
      <div className="ambient-subview">
        <SubviewBack title="添加音源" onBack={() => setSourceView({ type: "grid" })} />
        <button type="button" className="ambient-choice-row" onClick={() => setSourceView({ type: "packBuilder" })}><Sparkles size={15} />制作 MoePack 曲包</button>
        <label className="ambient-edit-field"><span>集合名称</span><input value={collectionDraft} onChange={(event) => setCollectionDraft(event.target.value)} placeholder="新建集合" /></label>
        <button type="button" className="ambient-choice-row" onClick={createCollection}><ListMusic size={15} />新建集合</button>
        <label className="ambient-edit-field"><span>电台名称</span><input value={radioDraft.name} onChange={(event) => setRadioDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="URL 电台" /></label>
        <label className="ambient-edit-field"><span>电台 URL</span><input value={radioDraft.url} onChange={(event) => setRadioDraft((draft) => ({ ...draft, url: event.target.value }))} placeholder="https://..." /></label>
        <button type="button" className="ambient-choice-row" onClick={createRadio}><Radio size={15} />添加 URL 电台</button>
      </div>
    );
  }

  function renderPackBuilder() {
    return (
      <div className="ambient-subview">
        <SubviewBack title="制作 MoePack 曲包" onBack={() => setSourceView({ type: "grid" })} />
        <label className="ambient-edit-field">
          <span>曲目名称</span>
          <input value={packBuilder.name} onChange={(event) => updateBuilderName(event.target.value)} placeholder="Rainy Study" />
        </label>
        <label className="ambient-edit-field">
          <span>作者</span>
          <input value={packBuilder.artist} onChange={(event) => updateBuilderArtist(event.target.value)} placeholder="可选" />
        </label>
        <TimerSwitch label="手动 Package ID" checked={packBuilder.manualPackageId} onClick={toggleManualPackageId} />
        <label className="ambient-edit-field">
          <span>Package ID</span>
          <input
            value={packBuilder.packageId}
            disabled={!packBuilder.manualPackageId}
            onChange={(event) => setPackBuilder((current) => ({ ...current, packageId: event.target.value }))}
            placeholder="user.track.unique-id"
          />
        </label>
        <label className="ambient-edit-field">
          <span>版本</span>
          <input type="number" value={packBuilder.version} min={1} onChange={(event) => setPackBuilder((current) => ({ ...current, version: clampNumber(event.target.value, 1, 9999, current.version) }))} />
        </label>
        <button type="button" className="ambient-choice-row" onClick={() => builderAudioInputRef.current?.click()}>
          <Upload size={15} />
          {packBuilder.audioFile ? `音频：${packBuilder.audioFile.name}` : "选择音频文件"}
        </button>
        <button type="button" className="ambient-choice-row" onClick={() => builderCoverInputRef.current?.click()}>
          <Upload size={15} />
          {packBuilder.coverFile ? `封面：${packBuilder.coverFile.name}` : "选择封面文件（可选）"}
        </button>
        <button type="button" className="ambient-choice-row" onClick={() => void buildMoePack()}>
          <Sparkles size={15} />
          生成 .moepack
        </button>
        <button type="button" className="ambient-choice-row" onClick={() => setPackBuilder(DEFAULT_PACK_BUILDER)}>
          <RotateCcw size={15} />
          清空表单
        </button>
      </div>
    );
  }

  function renderSourceSettings(sourceId: string) {
    const source = ambient.customSources.find((item) => item.id === sourceId);
    if (!source) return <SubviewBack title="音源已失效" onBack={() => setSourceView({ type: "grid" })} />;
    return (
      <div className="ambient-subview">
        <SubviewBack title="音源设置" onBack={() => setSourceView({ type: "grid" })} />
        {source.kind !== "track" && (
          <>
            <label className="ambient-edit-field"><span>名称</span><input value={editingName} onChange={(event) => setEditingName(event.target.value)} /></label>
            <button type="button" className="ambient-choice-row" onClick={() => renameSource(source.id)}>保存名称</button>
          </>
        )}
        {source.kind === "radio" && (
          <>
            <div className="ambient-collection-cover-editor">
              <button type="button" className="ambient-source-tile" onClick={() => triggerAmbientCover({ type: "radio", sourceId: source.id })} title="更换电台封面">
                {ambientCoverUrls[`radio:${source.id}`] ? <img src={ambientCoverUrls[`radio:${source.id}`]} alt="" /> : <DefaultAudioIcon kind="radio" />}
                <span className="ambient-source-name">更换封面</span>
              </button>
              <div>
                <button type="button" className="ambient-choice-row" onClick={() => triggerAmbientCover({ type: "radio", sourceId: source.id })}><Upload size={15} />更换封面</button>
                {ambientCoverUrls[`radio:${source.id}`] && <button type="button" className="ambient-choice-row danger" onClick={() => void removeAmbientCover({ type: "radio", sourceId: source.id })}><Trash2 size={15} />删除封面</button>}
              </div>
            </div>
            <label className="ambient-edit-field"><span>URL</span><input defaultValue={source.url} onBlur={(event) => updateRadio(source.id, event.target.value)} /></label>
            <button type="button" className="ambient-choice-row" onClick={() => selectSource(source)}><Play size={15} />播放测试</button>
          </>
        )}
        {source.kind === "track" && <button type="button" className="ambient-choice-row" onClick={() => triggerImport()}><Upload size={15} />重新导入曲包</button>}
        <button type="button" className="ambient-choice-row danger" onClick={() => deleteSource(source.id)}><Trash2 size={15} />删除音源</button>
      </div>
    );
  }

  function renderCollectionView(collectionId: string) {
    const collection = ambient.collections[collectionId];
    if (!collection) return <SubviewBack title="集合已失效" onBack={() => setSourceView({ type: "grid" })} />;
    return (
      <div className="ambient-subview">
        <SubviewBack title={collection.name} onBack={() => setSourceView({ type: "grid" })} />
        <div className="ambient-collection-cover-editor">
          <button type="button" className="ambient-source-tile" onClick={() => triggerAmbientCover({ type: "collection", collectionId })} title="更换集合封面">
            {ambientCoverUrls[`collection:${collectionId}`] ? <img src={ambientCoverUrls[`collection:${collectionId}`]} alt="" /> : <DefaultAudioIcon kind="collection" />}
            <span className="ambient-source-name">更换封面</span>
          </button>
          <div>
            <button type="button" className="ambient-choice-row" onClick={() => triggerAmbientCover({ type: "collection", collectionId })}><Upload size={15} />更换封面</button>
            {ambientCoverUrls[`collection:${collectionId}`] && <button type="button" className="ambient-choice-row danger" onClick={() => void removeAmbientCover({ type: "collection", collectionId })}><Trash2 size={15} />删除封面</button>}
          </div>
        </div>
        <label className="ambient-edit-field"><span>集合名称</span><input value={editingName || collection.name} onChange={(event) => setEditingName(event.target.value)} /></label>
        <button type="button" className="ambient-choice-row" onClick={() => {
          const source = ambient.customSources.find((item) => item.kind === "collection" && item.collectionId === collectionId);
          if (source) renameSource(source.id);
        }}>保存集合名称</button>
        <div className="ambient-source-grid ambient-track-grid">
          {collection.trackPackageIds.map((packageId) => {
            const record = packages[packageId];
            return (
              <button
                type="button"
                key={packageId}
                className={`ambient-source-tile${record ? "" : " invalid"}`}
                title={record?.name ?? `已失效 · ${packageId}`}
                draggable
                onDragStart={() => setDragTrackId(packageId)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => reorderCollectionTrack(collectionId, packageId)}
              >
                <span className="ambient-source-badge" aria-label={record ? "单曲" : "失效"}><SourceBadgeIcon kind={record ? "track" : "invalid"} /></span>
                <span className="ambient-source-delete" role="button" tabIndex={0} onClick={(event) => {
                  event.stopPropagation();
                  removeCollectionTrack(collectionId, packageId);
                }}><X size={13} /></span>
                {record && coverUrls[packageId] ? <img src={coverUrls[packageId]} alt="" /> : <DefaultAudioIcon kind="track" />}
                <span className="ambient-source-name" style={{ fontSize: tileNameFontSize(record?.name ?? "已失效") }}>{record?.name ?? "已失效"}</span>
              </button>
            );
          })}
          <button type="button" className="ambient-source-tile ambient-add-tile" onClick={() => setSourceView({ type: "libraryPicker", collectionId })} title="添加歌曲"><Plus size={22} /></button>
        </div>
        <button type="button" className="ambient-choice-row" onClick={() => triggerImport(collectionId)}><Upload size={15} />导入新曲包到集合</button>
        <button type="button" className="ambient-choice-row danger" onClick={() => {
          const source = ambient.customSources.find((item) => item.kind === "collection" && item.collectionId === collectionId);
          if (source) deleteSource(source.id);
        }}><Trash2 size={15} />删除集合</button>
      </div>
    );
  }

  function renderLibraryPicker(collectionId?: string) {
    const packageList = Object.values(packages).sort((a, b) => a.name.localeCompare(b.name));
    const collection = collectionId ? ambient.collections[collectionId] : undefined;
    return (
      <div className="ambient-subview">
        <SubviewBack title="曲包库" onBack={() => collectionId ? setSourceView({ type: "collection", collectionId }) : setSourceView({ type: "grid" })} />
        <div className="ambient-source-grid ambient-track-grid">
          {packageList.map((record) => {
            const already = collection
              ? collection.trackPackageIds.includes(record.packageId)
              : ambient.customSources.some((source) => source.kind === "track" && source.packageId === record.packageId);
            return (
              <button type="button" key={record.packageId} className={`ambient-source-tile${already ? " disabled" : ""}`} disabled={already} title={record.name} onClick={() => addPackageReference(record.packageId, collectionId)}>
                <span className="ambient-source-badge" aria-label={already ? "已添加" : "单曲"}><SourceBadgeIcon kind="track" /></span>
                {coverUrls[record.packageId] ? <img src={coverUrls[record.packageId]} alt="" /> : <DefaultAudioIcon kind="track" />}
                <span className="ambient-source-name" style={{ fontSize: tileNameFontSize(record.name) }}>{record.name}</span>
              </button>
            );
          })}
          <button type="button" className="ambient-source-tile ambient-add-tile" onClick={() => triggerImport(collectionId)} title="导入"><Plus size={22} /></button>
        </div>
      </div>
    );
  }
}

function selectedSourceName(source: AudioSource, collections: Record<string, AudioCollection>, packages: Record<string, TrackPackageRecord>): string {
  if (source.kind === "system") return source.name;
  if (source.kind === "radio") return source.name;
  if (source.kind === "collection") return collections[source.collectionId]?.name ?? "已失效";
  return packages[source.packageId]?.name ?? "已失效";
}

function TimerNumberField({ label, value, suffix = "min", onChange }: { label: string; value: number; suffix?: string; onChange: (value: string) => void }) {
  return (
    <label className="study-timer-field">
      <span>{label}</span>
      <span><input type="number" value={value} onChange={(event) => onChange(event.target.value)} /><small>{suffix}</small></span>
    </label>
  );
}

function TimerSwitch({ label, checked, onClick }: { label: string; checked: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`study-timer-switch${checked ? " on" : ""}`} onClick={onClick} role="switch" aria-checked={checked}>
      <span>{label}</span><i aria-hidden="true" />
    </button>
  );
}

function SubviewBack({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="ambient-subview-head">
      <button type="button" onClick={onBack} aria-label="返回"><ArrowLeft size={15} /></button>
      <strong>{title}</strong>
    </div>
  );
}

function DefaultAudioIcon({ kind }: { kind: AudioSourceKind }) {
  const Icon = kind === "collection" ? ListMusic : kind === "radio" ? Radio : Music;
  return <span className="ambient-default-icon"><Icon size={22} /></span>;
}

function tileNameFontSize(name: string): string {
  const length = Array.from(name.trim()).length;
  if (length > 24) return "8.5px";
  if (length > 16) return "9.5px";
  if (length > 10) return "10.5px";
  return "11.5px";
}

function SourceBadgeIcon({ kind }: { kind: AudioSourceKind | "invalid" }) {
  if (kind === "invalid") return <CircleAlert size={13} strokeWidth={2.2} />;
  if (kind === "system") return <Sparkles size={13} strokeWidth={2.2} />;
  if (kind === "collection") return <ListMusic size={13} strokeWidth={2.2} />;
  if (kind === "radio") return <Radio size={13} strokeWidth={2.2} />;
  return <Music size={13} strokeWidth={2.2} />;
}

function PomodoroCompletionOverlay({
  completedPhase,
  nextPhase,
  autoStarted,
  onDismiss,
  onStart,
  onExtendFocus,
}: {
  completedPhase: PomodoroPhase | null;
  nextPhase: PomodoroPhase;
  autoStarted: boolean;
  onDismiss: () => void;
  onStart: () => void;
  onExtendFocus: () => void;
}) {
  const focusCompleted = completedPhase === "focus";
  const title = focusCompleted ? "专注完成" : "休息结束";
  const nextLabel = PHASE_LABELS[nextPhase];

  return (
    <div className="study-timer-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="study-timer-moe-burst" aria-hidden="true"><span /><span /><span /></div>
      <section className="study-timer-overlay-panel">
        <button type="button" className="study-timer-overlay-close" onClick={onDismiss} aria-label="关闭提醒"><X size={18} /></button>
        <div className="study-timer-mascot" aria-hidden="true"><Sparkles size={34} /></div>
        <span className="study-timer-overlay-kicker">MoeReview Pomodoro</span>
        <h2>{title}</h2>
        <p>{autoStarted ? `${nextLabel}已经开始` : `下一阶段是${nextLabel}`}</p>
        <div className="study-timer-overlay-actions">
          {!autoStarted && <button type="button" className="study-timer-overlay-primary" onClick={onStart}>开始{nextLabel}</button>}
          {focusCompleted && <button type="button" className="study-timer-overlay-secondary" onClick={onExtendFocus}>再专注 5 分钟</button>}
          <button type="button" className="study-timer-overlay-secondary" onClick={onDismiss}>先收起</button>
        </div>
      </section>
    </div>
  );
}

function getOverlayPortalTarget(): Element {
  return document.fullscreenElement ?? document.body;
}
