import type { TAgentConversation, TAgentMessage } from "./types";

export const LEGACY_AGENT_HISTORY_KEY = "whale-learning-agent-conversations-v1";

export type TAgentHistoryState = {
  openid: string;
  conversations: TAgentConversation[];
  activeConversationId: string;
};

const DATABASE_NAME = "whale-learning-agent";
const DATABASE_VERSION = 1;
const STORE_NAME = "history";
const LEGACY_INDEXEDDB_HISTORY_KEY = "conversations";

const getUserHistoryKey = (openid: string) => `conversations:${openid}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const normalizeMessage = (value: unknown): TAgentMessage | null => {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    (value.role !== "user" && value.role !== "assistant") ||
    typeof value.content !== "string"
  ) {
    return null;
  }

  const status =
    value.status === "streaming"
      ? "stopped"
      : value.status === "error" ||
          value.status === "stopped" ||
          value.status === "done"
        ? value.status
        : "done";

  return {
    ...value,
    id: value.id,
    role: value.role,
    content: value.content,
    status,
  } as TAgentMessage;
};

export const normalizeAgentHistoryState = (
  value: unknown,
  expectedOpenid?: string,
): TAgentHistoryState | null => {
  if (!isRecord(value) || !Array.isArray(value.conversations)) return null;

  const storedOpenid =
    typeof value.openid === "string" ? value.openid.trim() : "";
  const normalizedExpectedOpenid = expectedOpenid?.trim() ?? "";
  if (
    normalizedExpectedOpenid &&
    storedOpenid &&
    storedOpenid !== normalizedExpectedOpenid
  ) {
    return null;
  }

  const openid = normalizedExpectedOpenid || storedOpenid;
  if (!openid) return null;

  const conversations = value.conversations.flatMap((conversation) => {
    if (
      !isRecord(conversation) ||
      typeof conversation.id !== "string" ||
      typeof conversation.title !== "string" ||
      typeof conversation.createdAt !== "number" ||
      typeof conversation.updatedAt !== "number" ||
      !Array.isArray(conversation.messages)
    ) {
      return [];
    }

    const messages = conversation.messages.flatMap((message) => {
      const normalized = normalizeMessage(message);
      return normalized ? [normalized] : [];
    });

    return [
      {
        ...conversation,
        id: conversation.id,
        title: conversation.title,
        messages,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
      } as TAgentConversation,
    ];
  });

  if (conversations.length === 0) return null;

  const activeConversationId =
    typeof value.activeConversationId === "string" &&
    conversations.some(
      (conversation) => conversation.id === value.activeConversationId,
    )
      ? value.activeConversationId
      : conversations[0].id;

  return { openid, conversations, activeConversationId };
};

let databasePromise: Promise<IDBDatabase> | null = null;
let writeQueue = Promise.resolve();

const openDatabase = () => {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB 不可用"));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("无法打开 IndexedDB"));
    request.onblocked = () => reject(new Error("IndexedDB 被其他页面阻塞"));
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
};

const readIndexedDbHistory = async (recordKey: string) => {
  const database = await openDatabase();
  return new Promise<unknown>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(recordKey);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("读取聊天记录失败"));
  });
};

const readLegacyHistory = (openid: string) => {
  try {
    const raw = globalThis.localStorage.getItem(LEGACY_AGENT_HISTORY_KEY);
    return raw ? normalizeAgentHistoryState(JSON.parse(raw), openid) : null;
  } catch {
    return null;
  }
};

const removeLegacyHistory = () => {
  try {
    globalThis.localStorage.removeItem(LEGACY_AGENT_HISTORY_KEY);
  } catch {
    // localStorage 不可用或已被清理时无需处理。
  }
};

const writeIndexedDbHistory = async (state: TAgentHistoryState) => {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("保存聊天记录失败"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("保存聊天记录被中止"));
    transaction
      .objectStore(STORE_NAME)
      .put(state, getUserHistoryKey(state.openid));
  });
};

const migrateLegacyIndexedDbHistory = async (state: TAgentHistoryState) => {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("迁移聊天记录失败"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("迁移聊天记录被中止"));
    transaction
      .objectStore(STORE_NAME)
      .put(state, getUserHistoryKey(state.openid));
    transaction.objectStore(STORE_NAME).delete(LEGACY_INDEXEDDB_HISTORY_KEY);
  });
};

export const loadAgentHistory = async (
  openid: string,
): Promise<TAgentHistoryState | null> => {
  const normalizedOpenid = openid.trim();
  if (!normalizedOpenid) return null;

  try {
    const stored = normalizeAgentHistoryState(
      await readIndexedDbHistory(getUserHistoryKey(normalizedOpenid)),
      normalizedOpenid,
    );
    if (stored) {
      removeLegacyHistory();
      return stored;
    }
  } catch {
    // IndexedDB 不可用时尝试读取旧数据，至少保证本次访问仍可恢复会话。
  }

  let legacyIndexedDb: TAgentHistoryState | null = null;
  try {
    legacyIndexedDb = normalizeAgentHistoryState(
      await readIndexedDbHistory(LEGACY_INDEXEDDB_HISTORY_KEY),
      normalizedOpenid,
    );
  } catch {
    // 读取旧的 IndexedDB 数据失败时继续尝试 localStorage。
  }

  if (legacyIndexedDb) {
    try {
      await migrateLegacyIndexedDbHistory(legacyIndexedDb);
      removeLegacyHistory();
    } catch {
      // 迁移失败时仍返回本次读取到的记录，等待下次访问重试。
    }
    return legacyIndexedDb;
  }

  const legacy = readLegacyHistory(normalizedOpenid);
  if (!legacy) return null;

  const legacyWithOpenid = {
    ...legacy,
    openid: normalizedOpenid,
  };
  try {
    await saveAgentHistory(legacyWithOpenid);
    removeLegacyHistory();
  } catch {
    // 迁移失败时保留 localStorage 原数据，等待下次访问重试。
  }
  return legacyWithOpenid;
};

export const saveAgentHistory = (state: TAgentHistoryState) => {
  const normalizedOpenid = state.openid.trim();
  if (!normalizedOpenid) {
    return Promise.reject(new Error("缺少用户 openid"));
  }

  const snapshot: TAgentHistoryState = {
    openid: normalizedOpenid,
    conversations: state.conversations,
    activeConversationId: state.activeConversationId,
  };
  const write = writeQueue
    .catch(() => undefined)
    .then(() => writeIndexedDbHistory(snapshot));
  writeQueue = write;
  return write;
};
