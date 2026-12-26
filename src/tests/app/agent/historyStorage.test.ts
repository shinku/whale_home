import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

import {
  LEGACY_AGENT_HISTORY_KEY,
  loadAgentHistory,
  normalizeAgentHistoryState,
  saveAgentHistory,
  type TAgentHistoryState,
} from "@/app/agent/historyStorage";
import type { TAgentConversation } from "@/app/agent/types";

const records = new Map<string, unknown>();
const legacyRecords = new Map<string, string>();

const localStorageMock = {
  getItem: jest.fn((key: string) => legacyRecords.get(key) ?? null),
  removeItem: jest.fn((key: string) => {
    legacyRecords.delete(key);
  }),
};

const databaseMock = {
  objectStoreNames: {
    contains: () => true,
  },
  createObjectStore: jest.fn(),
  transaction: () => {
    const transaction = {
      error: null as DOMException | null,
      oncomplete: null as (() => void) | null,
      onerror: null as (() => void) | null,
      onabort: null as (() => void) | null,
      objectStore: () => ({
        get: (key: string) => {
          const request = {
            result: records.get(key),
            error: null as DOMException | null,
            onsuccess: null as (() => void) | null,
            onerror: null as (() => void) | null,
          };
          queueMicrotask(() => request.onsuccess?.());
          return request;
        },
        put: (value: unknown, key: string) => {
          const request = {
            error: null as DOMException | null,
            onsuccess: null as (() => void) | null,
            onerror: null as (() => void) | null,
          };
          queueMicrotask(() => {
            records.set(key, structuredClone(value));
            request.onsuccess?.();
            transaction.oncomplete?.();
          });
          return request;
        },
      }),
    };
    return transaction;
  },
};

const indexedDBMock = {
  open: jest.fn(() => {
    const request = {
      result: databaseMock,
      error: null as DOMException | null,
      onupgradeneeded: null as (() => void) | null,
      onsuccess: null as (() => void) | null,
      onerror: null as (() => void) | null,
      onblocked: null as (() => void) | null,
    };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  }),
};

const originalIndexedDB = Object.getOwnPropertyDescriptor(
  globalThis,
  "indexedDB",
);
const originalLocalStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  "localStorage",
);

Object.defineProperty(globalThis, "indexedDB", {
  configurable: true,
  value: indexedDBMock,
});
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: localStorageMock,
});

afterAll(() => {
  if (originalIndexedDB) {
    Object.defineProperty(globalThis, "indexedDB", originalIndexedDB);
  } else {
    Reflect.deleteProperty(globalThis, "indexedDB");
  }

  if (originalLocalStorage) {
    Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
  } else {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

const createConversation = (): TAgentConversation => ({
  id: "conversation-1",
  title: "测试会话",
  messages: [
    {
      id: "message-1",
      role: "assistant",
      content: "测试回答",
      status: "streaming",
    },
  ],
  createdAt: 1,
  updatedAt: 2,
});

describe("normalizeAgentHistoryState", () => {
  it("把中断的流式消息恢复为已停止状态", () => {
    const state = normalizeAgentHistoryState({
      conversations: [createConversation()],
      activeConversationId: "missing-conversation",
    });

    expect(state).toMatchObject({
      activeConversationId: "conversation-1",
      conversations: [
        {
          id: "conversation-1",
          messages: [{ status: "stopped" }],
        },
      ],
    });
  });

  it("忽略无效的历史记录", () => {
    expect(normalizeAgentHistoryState({ conversations: [{}] })).toBeNull();
  });
});

describe("agent history storage", () => {
  beforeEach(() => {
    records.clear();
    legacyRecords.clear();
    localStorageMock.getItem.mockClear();
    localStorageMock.removeItem.mockClear();
  });

  it("保存并读取 IndexedDB 中的聊天记录", async () => {
    const state: TAgentHistoryState = {
      conversations: [
        {
          ...createConversation(),
          messages: [
            {
              id: "message-1",
              role: "assistant",
              content: "测试回答",
              status: "done",
            },
          ],
        },
      ],
      activeConversationId: "conversation-1",
    };

    await saveAgentHistory(state);

    expect(records.size).toBe(1);
    await expect(loadAgentHistory()).resolves.toEqual(state);
  });

  it("优先使用 IndexedDB，并清理旧的 localStorage 数据", async () => {
    await saveAgentHistory({
      conversations: [createConversation()],
      activeConversationId: "conversation-1",
    });
    legacyRecords.set(
      LEGACY_AGENT_HISTORY_KEY,
      JSON.stringify({
        conversations: [
          {
            ...createConversation(),
            id: "legacy-conversation",
            title: "旧会话",
          },
        ],
        activeConversationId: "legacy-conversation",
      }),
    );

    const loaded = await loadAgentHistory();

    expect(loaded?.activeConversationId).toBe("conversation-1");
    expect(localStorageMock.removeItem).toHaveBeenCalledWith(
      LEGACY_AGENT_HISTORY_KEY,
    );
  });

  it("IndexedDB 为空时迁移 localStorage 聊天记录", async () => {
    legacyRecords.set(
      LEGACY_AGENT_HISTORY_KEY,
      JSON.stringify({
        conversations: [
          {
            ...createConversation(),
            id: "legacy-conversation",
            title: "旧会话",
          },
        ],
        activeConversationId: "legacy-conversation",
      }),
    );

    const loaded = await loadAgentHistory();

    expect(loaded).toMatchObject({
      activeConversationId: "legacy-conversation",
      conversations: [{ id: "legacy-conversation", title: "旧会话" }],
    });
    expect(records.size).toBe(1);
    expect(legacyRecords.has(LEGACY_AGENT_HISTORY_KEY)).toBe(false);
  });
});
