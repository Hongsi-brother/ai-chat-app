import { MAX_STORED_SESSIONS } from "@/lib/chat/limits";
import {
  clearLocalLibrary,
  conversationTitle,
  loadLibrary,
  readLocalLibrary,
  saveLibrary,
  type StoredConversation,
  type StoredLibrary,
} from "@/lib/chat/session-storage";
import type { ChatMessage } from "@/lib/chat/types";

export type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type SessionSnapshot = {
  id: string;
  title: string;
  messages: ChatMessage[];
  sessions: ConversationSummary[];
  loadError: string | null;
  saveError: string | null;
};

const SERVER_SESSION: SessionSnapshot = {
  id: "",
  title: "새 대화",
  messages: [],
  sessions: [],
  loadError: null,
  saveError: null,
};

let library: StoredLibrary | null = null;
let snapshot: SessionSnapshot | null = null;
let loadError: string | null = null;
let saveError: string | null = null;
let hydrated = false;
let hydratePromise: Promise<void> | null = null;
let pending: StoredLibrary | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let writing = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function blankConversation(): StoredConversation {
  return {
    id: crypto.randomUUID(),
    title: "새 대화",
    updatedAt: new Date().toISOString(),
    messages: [],
  };
}

function hasContent(messages: ChatMessage[]) {
  return messages.some((message) => message.content.trim() || message.status === "error");
}

function toSnapshot(current: StoredLibrary): SessionSnapshot {
  const active =
    current.sessions.find((session) => session.id === current.activeId) ?? current.sessions[0];
  return {
    id: active.id,
    title: active.title,
    messages: active.messages,
    sessions: current.sessions.map(({ id, title, updatedAt }) => ({ id, title, updatedAt })),
    loadError,
    saveError,
  };
}

function publish() {
  snapshot = library ? toSnapshot(library) : { ...SERVER_SESSION, loadError, saveError };
  emit();
}

function schedulePersist(next: StoredLibrary) {
  if (!hydrated) return;
  pending = next;
  if (writing) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flush();
  }, 700);
}

async function flush() {
  if (writing) return;
  const target = pending;
  if (!target) return;
  pending = null;
  writing = true;
  try {
    await saveLibrary(target);
    if (saveError) {
      saveError = null;
      publish();
    }
  } catch {
    saveError = "대화를 저장하지 못했습니다.";
    publish();
  } finally {
    writing = false;
    if (pending) {
      persistTimer = setTimeout(() => {
        persistTimer = null;
        void flush();
      }, 200);
    }
  }
}

function commit(next: StoredLibrary) {
  library = next;
  publish();
  schedulePersist(next);
}

async function ensureHydrated() {
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    try {
      let stored = await loadLibrary();
      if (stored) {
        clearLocalLibrary();
      } else {
        stored = readLocalLibrary();
        if (stored) {
          await saveLibrary(stored);
          clearLocalLibrary();
        }
      }
      if (!stored) {
        const blank = blankConversation();
        stored = { activeId: blank.id, sessions: [blank] };
        await saveLibrary(stored);
      }
      library = stored;
      loadError = null;
      hydrated = true;
      publish();
    } catch {
      library = null;
      hydrated = false;
      loadError = "대화를 불러오지 못했습니다.";
      publish();
    }
  })();
  return hydratePromise;
}

export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  const onHide = () => {
    if (!pending) return;
    const target = pending;
    pending = null;
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    void saveLibrary(target, true).catch(() => undefined);
  };
  window.addEventListener("pagehide", onHide);
  void ensureHydrated();
  return () => {
    listeners.delete(listener);
    window.removeEventListener("pagehide", onHide);
  };
}

export function getSessionSnapshot(): SessionSnapshot {
  if (typeof window === "undefined") return SERVER_SESSION;
  return snapshot ?? SERVER_SESSION;
}

export function getServerSessionSnapshot(): SessionSnapshot {
  return SERVER_SESSION;
}

export function updateSession(updater: (current: SessionSnapshot) => SessionSnapshot) {
  if (!library || !hydrated || !snapshot) return;
  const current = snapshot;
  const next = updater(current);
  if (next === current) return;

  const source = library;
  const sessions = source.sessions.map((session) => {
    if (session.id !== source.activeId) return session;
    return {
      ...session,
      messages: next.messages,
      title: conversationTitle(next.messages),
      updatedAt: new Date().toISOString(),
    };
  });
  const active = sessions.find((session) => session.id === source.activeId) ?? sessions[0];
  const rest = sessions.filter((session) => session.id !== active.id);
  commit({
    activeId: active.id,
    sessions: [active, ...rest].slice(0, MAX_STORED_SESSIONS),
  });
}

export function createConversation() {
  if (!library || !hydrated) return;
  const current = library;
  const active = current.sessions.find((session) => session.id === current.activeId);
  if (active && !hasContent(active.messages)) return;

  const blank = blankConversation();
  commit({
    activeId: blank.id,
    sessions: [blank, ...current.sessions].slice(0, MAX_STORED_SESSIONS),
  });
}

export function selectConversation(id: string) {
  if (!library || !hydrated) return;
  const current = library;
  if (current.activeId === id) return;
  if (!current.sessions.some((session) => session.id === id)) return;
  commit({ ...current, activeId: id });
}

export function deleteConversation(id: string) {
  if (!library || !hydrated) return;
  const current = library;
  let sessions = current.sessions.filter((session) => session.id !== id);
  if (sessions.length === 0) sessions = [blankConversation()];
  const activeId = sessions.some((session) => session.id === current.activeId)
    ? current.activeId
    : sessions[0].id;
  commit({ activeId, sessions });
}

export function retryHydrate() {
  hydratePromise = null;
  hydrated = false;
  library = null;
  loadError = null;
  snapshot = null;
  emit();
  void ensureHydrated();
}

export function retrySave() {
  if (!library || !hydrated) return;
  pending = library;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  void flush();
}
