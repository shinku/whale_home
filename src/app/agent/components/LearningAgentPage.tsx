"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import {
  AddOutline,
  CloseOutline,
  DeleteOutline,
  PictureOutline,
} from "antd-mobile-icons";
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Image,
  Tooltip,
  Upload,
  message as antdMessage,
} from "antd";
import { Bubble, Conversations, Sender } from "@ant-design/x";

import { GradientButton } from "@/components/GradientButton";
import { DEFAULT_USER_AVATAR, useUser } from "@/components/UserProvider";
import { cn } from "@/utils/cn";

import {
  MAX_AGENT_HISTORY_LENGTH,
  MAX_AGENT_MESSAGE_LENGTH,
  streamAgentChat,
} from "../sse";
import { loadAgentHistory, saveAgentHistory } from "../historyStorage";
import { imageFileToBase64 } from "../imageBase64";
import {
  getSpeechRecognitionConstructor,
  getSpeechRecognitionTranscript,
  isSpeechRecognitionSupported,
  type TSpeechRecognition,
} from "../speechRecognition";
import type { TAgentConversation, TAgentEvent, TAgentMessage } from "../types";
import { AgentHeader } from "./AgentHeader";
import { AssistantMessage } from "./AssistantMessage";
import { findRecentQuestion } from "./agentExportHtml";

const INITIAL_CONVERSATION_ID = "conversation-initial";
const SPEECH_LONG_PRESS_DELAY_MS = 400;
const VOICE_WAVE_PATH_A =
  "M2 18 C10 6 18 30 26 18 C34 6 42 30 50 18 C58 6 66 30 74 18 C82 6 90 30 98 18 C106 6 114 30 122 18 C130 6 138 30 146 18 C150 12 154 24 158 18";
const VOICE_WAVE_PATH_B =
  "M2 18 C10 28 18 8 26 18 C34 28 42 8 50 18 C58 28 66 8 74 18 C82 28 90 8 98 18 C106 28 114 8 122 18 C130 28 138 8 146 18 C150 24 154 12 158 18";
const VOICE_WAVE_PATH_C =
  "M2 18 C10 10 18 26 26 18 C34 10 42 26 50 18 C58 10 66 26 74 18 C82 10 90 26 98 18 C106 10 114 26 122 18 C130 10 138 26 146 18 C150 14 154 22 158 18";

// TODO(style): 当前使用 Ant Design / Ant Design X 默认视觉，后续按品牌规范统一细化。
const makeId = (prefix: string) => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
};

const createConversation = (): TAgentConversation => {
  const now = Date.now();
  return {
    id: makeId("conversation"),
    title: "新对话",
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
};

const initialConversation = (): TAgentConversation => ({
  id: INITIAL_CONVERSATION_ID,
  title: "新对话",
  messages: [],
  createdAt: 0,
  updatedAt: 0,
});

const titleFromMessage = (message: string) => {
  const compact = message.replace(/\s+/g, " ").trim();
  return compact.length > 24 ? `${compact.slice(0, 24)}…` : compact;
};

const isAbortError = (error: unknown) =>
  error instanceof Error && error.name === "AbortError";

const historyFrom = (messages: TAgentMessage[]) =>
  messages
    .filter(
      (message) =>
        message.content.trim() &&
        (message.role === "user" || message.role === "assistant"),
    )
    .slice(-MAX_AGENT_HISTORY_LENGTH)
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, MAX_AGENT_MESSAGE_LENGTH),
    }));

const AgentHero = () => (
  <section className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 px-4 py-4 text-white!">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -right-7 -bottom-9 h-20 w-28 rounded-[50%] bg-white/10"
    />
    <h2 className="relative mt-1.5 text-lg font-[18px] font-bold">
      你好，我是鲸鱼AI
    </h2>
    <p className="relative mt-1 text-[14px]">
      学习问题随时问我 · 拍题讲解 / 错题解析 / 学习规划
    </p>
  </section>
);

const UserBubbleAvatar = ({ src, alt }: { src: string; alt: string }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <span className="block h-[30px] w-[30px] overflow-hidden rounded-[10px] bg-slate-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={failed ? DEFAULT_USER_AVATAR : src}
        alt={alt}
        referrerPolicy="no-referrer"
        className="block h-full w-full object-cover"
        onError={() => setFailed(true)}
      />
    </span>
  );
};

const VoiceRecognitionWave = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 160 36"
    className="h-9 w-32 shrink-0 overflow-visible"
  >
    <defs>
      <linearGradient
        id="agent-voice-wave-gradient"
        x1="0%"
        y1="0%"
        x2="100%"
        y2="0%"
      >
        <stop offset="0%" stopColor="#2563eb" />
        <stop offset="100%" stopColor="#9333ea" />
      </linearGradient>
    </defs>
    <path
      d={VOICE_WAVE_PATH_A}
      fill="none"
      stroke="url(#agent-voice-wave-gradient)"
      strokeLinecap="round"
      strokeWidth="3"
    >
      <animate
        attributeName="d"
        dur="1.1s"
        repeatCount="indefinite"
        values={`${VOICE_WAVE_PATH_A};${VOICE_WAVE_PATH_B};${VOICE_WAVE_PATH_C};${VOICE_WAVE_PATH_A}`}
      />
    </path>
  </svg>
);

export function LearningAgentPage() {
  const { openid, user, avatarUrl } = useUser();
  const [conversations, setConversations] = useState<TAgentConversation[]>([
    initialConversation(),
  ]);
  const [activeConversationId, setActiveConversationId] = useState(
    INITIAL_CONVERSATION_ID,
  );
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [pendingImage, setPendingImage] = useState("");
  const [isHydrated, setIsHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isRecognizingSpeech, setIsRecognizingSpeech] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const speechRecognitionRef = useRef<TSpeechRecognition | null>(null);
  const speechLongPressTimerRef = useRef<ReturnType<
    typeof globalThis.setTimeout
  > | null>(null);
  const speechBaseInputRef = useRef("");
  const speechLongPressTriggeredRef = useRef(false);

  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId,
    ) ?? conversations[0];
  const remainingMessageLength = MAX_AGENT_MESSAGE_LENGTH - input.length;

  useEffect(() => {
    setSpeechSupported(isSpeechRecognitionSupported());
  }, []);

  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const stored = await loadAgentHistory();
        if (!cancelled && stored) {
          setConversations(stored.conversations);
          setActiveConversationId(stored.activeConversationId);
        }
      } catch {
        // IndexedDB 不可用或历史数据损坏时，直接从新会话开始。
      } finally {
        if (!cancelled) setIsHydrated(true);
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;

    const timeoutId = globalThis.setTimeout(() => {
      void saveAgentHistory({
        conversations,
        activeConversationId,
      }).catch(() => {
        // IndexedDB 不可用时不影响当前会话继续使用。
      });
    }, 150);

    return () => globalThis.clearTimeout(timeoutId);
  }, [activeConversationId, conversations, isHydrated]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (speechLongPressTimerRef.current) {
        globalThis.clearTimeout(speechLongPressTimerRef.current);
        speechLongPressTimerRef.current = null;
      }
      const recognition = speechRecognitionRef.current;
      speechRecognitionRef.current = null;
      recognition?.abort();
      speechLongPressTriggeredRef.current = false;
    },
    [],
  );

  const updateConversation = (
    conversationId: string,
    updater: (conversation: TAgentConversation) => TAgentConversation,
  ) => {
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId
          ? updater(conversation)
          : conversation,
      ),
    );
  };

  const updateMessage = (
    conversationId: string,
    messageId: string,
    updater: (message: TAgentMessage) => TAgentMessage,
  ) => {
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      updatedAt: Date.now(),
      messages: conversation.messages.map((message) =>
        message.id === messageId ? updater(message) : message,
      ),
    }));
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
  };

  const createNewConversation = () => {
    stopGeneration();
    const conversation = createConversation();
    setConversations((current) => [conversation, ...current]);
    setActiveConversationId(conversation.id);
    setDrawerOpen(false);
    setInput("");
  };

  const switchConversation = (conversationId: string) => {
    if (conversationId === activeConversationId) {
      setDrawerOpen(false);
      return;
    }
    stopGeneration();
    setActiveConversationId(conversationId);
    setDrawerOpen(false);
  };

  const removeConversation = (conversationId: string) => {
    if (isLoading && conversationId === activeConversationId) {
      stopGeneration();
    }

    const remaining = conversations.filter(
      (conversation) => conversation.id !== conversationId,
    );
    const nextConversations =
      remaining.length > 0 ? remaining : [createConversation()];
    setConversations(nextConversations);

    if (conversationId === activeConversationId) {
      setActiveConversationId(nextConversations[0].id);
    }
  };

  const handleImageUpload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      antdMessage.error("只支持上传图片文件");
      return Upload.LIST_IGNORE;
    }

    setIsProcessingImage(true);
    try {
      setPendingImage(await imageFileToBase64(file));
    } catch (error) {
      antdMessage.error(
        error instanceof Error ? error.message : "图片处理失败，请重新选择",
      );
    } finally {
      setIsProcessingImage(false);
    }

    return Upload.LIST_IGNORE;
  };

  const clearSpeechLongPressTimer = () => {
    if (!speechLongPressTimerRef.current) return;
    globalThis.clearTimeout(speechLongPressTimerRef.current);
    speechLongPressTimerRef.current = null;
  };

  const startSpeechRecognition = () => {
    const SpeechRecognitionApi = getSpeechRecognitionConstructor();
    if (!SpeechRecognitionApi || speechRecognitionRef.current) return;

    const recognition = new SpeechRecognitionApi();
    recognition.lang = "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    speechBaseInputRef.current = input;
    speechRecognitionRef.current = recognition;
    setIsRecognizingSpeech(true);

    recognition.onresult = (event) => {
      const transcript = getSpeechRecognitionTranscript(event.results);
      if (!transcript) return;

      const baseInput = speechBaseInputRef.current;
      const separator = baseInput && !/\s$/.test(baseInput) ? " " : "";
      setInput(`${baseInput}${separator}${transcript}`);
    };
    recognition.onerror = (event) => {
      if (event.error === "aborted") return;

      antdMessage.error(
        event.error === "not-allowed"
          ? "请允许使用麦克风后重试"
          : event.error === "no-speech"
            ? "未识别到语音，请重试"
            : "语音识别失败，请重试",
      );
    };
    recognition.onend = () => {
      if (speechRecognitionRef.current !== recognition) return;
      speechRecognitionRef.current = null;
      setIsRecognizingSpeech(false);
    };

    try {
      recognition.start();
    } catch {
      speechRecognitionRef.current = null;
      setIsRecognizingSpeech(false);
      antdMessage.error("语音识别启动失败，请重试");
    }
  };

  const handleSpeechPointerDown = (
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    const target = event.target;
    if (
      event.button !== 0 ||
      !speechSupported ||
      speechRecognitionRef.current ||
      !openid ||
      isLoading ||
      isProcessingImage ||
      (target instanceof Element && target.closest("button"))
    ) {
      return;
    }

    event.preventDefault();
    speechLongPressTriggeredRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    clearSpeechLongPressTimer();
    speechLongPressTimerRef.current = globalThis.setTimeout(() => {
      speechLongPressTimerRef.current = null;
      speechLongPressTriggeredRef.current = true;
      startSpeechRecognition();
    }, SPEECH_LONG_PRESS_DELAY_MS);
  };

  const finishSpeechPress = (
    event: ReactPointerEvent<HTMLElement>,
    abort: boolean,
  ) => {
    const longPressTriggered = speechLongPressTriggeredRef.current;
    speechLongPressTriggeredRef.current = false;
    clearSpeechLongPressTimer();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const recognition = speechRecognitionRef.current;
    if (!recognition) {
      if (!abort && !longPressTriggered) {
        event.currentTarget.querySelector("textarea")?.focus();
      }
      return;
    }

    try {
      if (abort) {
        recognition.abort();
      } else {
        recognition.stop();
      }
    } catch {
      recognition.abort();
      if (speechRecognitionRef.current === recognition) {
        speechRecognitionRef.current = null;
        setIsRecognizingSpeech(false);
      }
    }
  };

  const send = async (rawMessage: string) => {
    if (rawMessage.length > MAX_AGENT_MESSAGE_LENGTH) return;

    const message = rawMessage.trim();
    const imageBase64 = pendingImage;
    if (
      (!message && !imageBase64) ||
      isLoading ||
      isProcessingImage ||
      !openid ||
      !activeConversation
    ) {
      return;
    }

    const conversationId = activeConversation.id;
    const userMessages: TAgentMessage[] = [];
    if (imageBase64) {
      userMessages.push({
        id: makeId("user-image"),
        role: "user",
        content: "",
        imageBase64,
        status: "done",
      });
    }
    if (message) {
      userMessages.push({
        id: makeId("user"),
        role: "user",
        content: message,
        status: "done",
      });
    }
    const assistantId = makeId("assistant");
    const assistantMessage: TAgentMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      status: "streaming",
    };
    const history = historyFrom(activeConversation.messages);
    const serverConversationId =
      activeConversation.serverConversationId || activeConversation.id;

    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      title:
        conversation.messages.length === 0
          ? titleFromMessage(message || "图片问答")
          : conversation.title,
      messages: [...conversation.messages, ...userMessages, assistantMessage],
      updatedAt: Date.now(),
    }));

    setInput("");
    setPendingImage("");
    setIsLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let failed = false;

    try {
      await streamAgentChat({
        openid,
        message: message || "请分析这张图片",
        imageBase64: imageBase64 || undefined,
        conversationId: serverConversationId,
        history,
        signal: controller.signal,
        onEvent(event: TAgentEvent) {
          if (event.type === "session") {
            updateConversation(conversationId, (conversation) => ({
              ...conversation,
              serverConversationId: event.conversationId,
            }));
            return;
          }

          if (failed) return;

          if (event.type === "answer") {
            updateMessage(conversationId, assistantId, (current) => ({
              ...current,
              content: current.content + event.content,
            }));
            return;
          }

          if (event.type === "done") {
            updateMessage(conversationId, assistantId, (current) => ({
              ...current,
              status: "done",
              requestId: event.requestId || current.requestId,
              durationMs: event.durationMs,
            }));
            return;
          }

          if (event.type === "error") {
            failed = true;
            updateMessage(conversationId, assistantId, (current) => ({
              ...current,
              status: "error",
              error: event.message,
            }));
          }
        },
      });

      if (!failed) {
        updateMessage(conversationId, assistantId, (current) =>
          current.status === "streaming"
            ? { ...current, status: "done" }
            : current,
        );
      }
    } catch (error) {
      if (isAbortError(error)) {
        updateMessage(conversationId, assistantId, (current) => ({
          ...current,
          status: "stopped",
        }));
      } else {
        updateMessage(conversationId, assistantId, (current) => ({
          ...current,
          status: "error",
          error:
            error instanceof Error
              ? error.message
              : "学习助手连接失败，请稍后重试",
        }));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const conversationItems = conversations.map((conversation) => ({
    key: conversation.id,
    label: conversation.title,
    // icon: <RobotOutlined />,
  }));

  const ConversationPanel = (
    <div className="flex h-full flex-col gap-4 bg-[#f6f7fb]!">
      <GradientButton
        text="新建对话"
        className="h-[36px]! rounded-[8px]! text-[14px]! font-[600]"
        icon={<AddOutline />}
        onClick={createNewConversation}
      />
      <div className="text-xs font-semibold tracking-wide text-gray-400 uppercase">
        最近会话
      </div>
      {conversationItems.length > 0 ? (
        <Conversations
          items={conversationItems}
          activeKey={activeConversationId}
          classNames={{ item: "!rounded-md !text-[10px]" }}
          onActiveChange={switchConversation}
          menu={(conversation) => ({
            items: [
              {
                key: "delete",
                label: "删除会话",
                icon: <DeleteOutline />,
                danger: true,
              },
            ],
            onClick: ({ key }) => {
              if (key === "delete") {
                removeConversation(String(conversation.key));
              }
            },
          })}
          className="min-h-0 flex-1 overflow-y-auto !p-3"
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无会话" />
      )}
    </div>
  );

  const conversationMessages = activeConversation?.messages ?? [];
  const bubbleItems = conversationMessages.map((message, index) => ({
    key: message.id,
    role: message.role,
    variant: message.imageBase64 ? ("borderless" as const) : undefined,
    content: message.imageBase64 ? (
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={message.imageBase64}
          alt="用户上传的图片"
          className="block h-auto max-h-[360px] w-full max-w-[280px] object-contain"
        />
      </div>
    ) : message.role === "assistant" ? (
      <AssistantMessage
        message={message}
        question={findRecentQuestion(conversationMessages, index)}
        userId={openid}
      />
    ) : (
      message.content
    ),
  }));

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#f6f7fb]!">
      <div className="mx-auto flex h-[calc(100dvh-64px)] min-h-[640px] max-w-[1440px] overflow-hidden">
        <aside className="hidden w-[280px] shrink-0 border-r border-gray-200 bg-gray-50 p-2">
          {ConversationPanel}
        </aside>

        <main className="flex min-w-0 flex-1 flex-col">
          <AgentHeader onOpenMenu={() => setDrawerOpen(true)} />

          {!openid ? (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 sm:px-6">
              <Alert showIcon type="warning" message="请在先在客户端完成登录" />
            </div>
          ) : null}

          <div className="flex min-h-0 flex-1 flex-col bg-[#f6f7fb]!">
            <div
              className={cn(
                "flex w-full flex-col transition-all duration-200 ease-out",
                bubbleItems.length === 0
                  ? "flex-1 items-center justify-center px-4 py-6"
                  : "shrink-0 justify-center px-3 pt-3 sm:px-6",
              )}
            >
              <div
                className={cn(
                  "w-full transition-[max-width] duration-200 ease-out",
                  bubbleItems.length === 0 ? "max-w-2xl" : "max-w-none",
                )}
              >
                <AgentHero />
              </div>
            </div>

            {bubbleItems.length > 0 ? (
              <Bubble.List
                autoScroll
                className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 sm:px-6"
                items={bubbleItems}
                roles={{
                  user: {
                    placement: "end",
                    variant: "filled",
                    shape: "corner",
                    avatar: (
                      <UserBubbleAvatar
                        src={avatarUrl}
                        alt={user?.user_name || "用户头像"}
                      />
                    ),
                    classNames: {
                      content:
                        "!max-w-[74%] !rounded-[14px] !rounded-tr-[4px] !bg-blue-600 !p-2.5 !text-[16px] !text-white !shadow-none flex items-center",
                    },
                  },
                  assistant: {
                    placement: "start",
                    variant: "borderless",
                    avatar: <UserBubbleAvatar src="/logo.svg" alt="system" />,
                    classNames: {
                      content:
                        "!w-full !max-w-full !rounded-[12px] !p-0 font-[13px]",
                    },
                  },
                }}
              />
            ) : null}

            <div className="border-t border-gray-200 bg-white px-2.5 py-2">
              {pendingImage ? (
                <div className="mb-3 flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 p-2">
                  <Image
                    src={pendingImage}
                    alt="待发送图片"
                    width={64}
                    height={64}
                    className="rounded-lg object-cover"
                  />
                  <Button
                    type="text"
                    icon={<CloseOutline />}
                    aria-label="移除待发送图片"
                    onClick={() => setPendingImage("")}
                  />
                </div>
              ) : null}
              <div
                className="relative touch-none select-none [-webkit-touch-callout:none]"
                onPointerDown={handleSpeechPointerDown}
                onPointerUp={(event) => finishSpeechPress(event, false)}
                onPointerCancel={(event) => finishSpeechPress(event, true)}
                onContextMenu={(event) => event.preventDefault()}
              >
                <Sender
                  value={input}
                  onChange={setInput}
                  onSubmit={(message) => {
                    void send(message);
                  }}
                  loading={isLoading}
                  onCancel={stopGeneration}
                  disabled={!openid || isProcessingImage}
                  submitType="enter"
                  autoSize={{ minRows: 1, maxRows: 5 }}
                  className="!rounded-[18px] !border !border-[#e2e6ef] !bg-[#f6f7fb] !shadow-none focus-within:!border-[#93c5fd] focus-within:!bg-white [&_textarea]:!text-[15px] [&_textarea::placeholder]:!text-[15px] [&:after]:!border-0"
                  classNames={{
                    content: "!min-h-9 !p-2",
                    input: "!text-[15px]",
                    footer:
                      "!h-4 overflow-hidden !min-h-0 !pt-[3px] !pb-0 px-4 mt-[-12px] flex justify-end",
                  }}
                  prefix={
                    <Upload
                      accept="image/*"
                      showUploadList={false}
                      disabled={!openid || isLoading || isProcessingImage}
                      beforeUpload={handleImageUpload}
                    >
                      <Tooltip title="上传图片">
                        <Button
                          type="text"
                          // icon={<PictureOutlined />}
                          icon={<PictureOutline />}
                          loading={isProcessingImage}
                          disabled={!openid || isLoading}
                          aria-label="上传图片"
                        />
                      </Tooltip>
                    </Upload>
                  }
                  actions={(_, { components }) =>
                    isLoading ? (
                      <components.LoadingButton />
                    ) : (
                      <Button
                        type="primary"
                        shape="circle"
                        icon={<span className="text-[15px]">➤</span>}
                        className="!h-9 !w-9 !border-0 !bg-gradient-to-br !from-blue-600 !to-purple-600 !text-white !shadow-none"
                        disabled={
                          !openid ||
                          isProcessingImage ||
                          remainingMessageLength < 0 ||
                          (!input.trim() && !pendingImage)
                        }
                        aria-label="发送消息"
                        onPointerDown={(event) => event.stopPropagation()}
                        onMouseDown={(event) => event.stopPropagation()}
                        onTouchStart={(event) => event.stopPropagation()}
                        onClick={() => {
                          void send(input);
                        }}
                      />
                    )
                  }
                  placeholder={
                    isProcessingImage
                      ? "正在处理图片..."
                      : openid
                        ? speechSupported
                          ? "问我任何学习问题… · 长按识别语音"
                          : "问我任何学习问题…"
                        : "缺少用户身份，暂时无法发送"
                  }
                  footer={
                    <>
                      {remainingMessageLength < 10 && (
                        <div
                          className={cn(
                            "px-0 text-[10px] font-medium",
                            remainingMessageLength < 0
                              ? "text-red-500"
                              : "text-gray-400",
                          )}
                          aria-live="polite"
                        >
                          {remainingMessageLength}
                        </div>
                      )}
                    </>
                  }
                />
                {isRecognizingSpeech ? (
                  <div
                    role="status"
                    aria-live="assertive"
                    className="absolute inset-0 z-20 flex items-center justify-center gap-3 rounded-[18px] border border-[#93c5fd] bg-[#f6f7fb] px-4"
                  >
                    <VoiceRecognitionWave />
                    <span className="text-[15px] font-medium text-gray-700">
                      正在识别语音
                    </span>
                  </div>
                ) : null}
              </div>
              <div className="mt-2 block text-center text-[10px] text-gray-400">
                AI 回答可能存在错误，请结合教材和老师讲解核验。
              </div>
            </div>
          </div>
        </main>
      </div>

      <Drawer
        title={
          <div className="flex items-center gap-2">
            <Image src="/logo.svg" width={24} height={24} alt="" />
            鲸鱼AI
          </div>
        }
        placement="left"
        width={300}
        open={drawerOpen}
        styles={{
          header: {
            padding: "12px ",
          },
          body: {
            padding: "12px ",
          },
        }}
        onClose={() => setDrawerOpen(false)}
      >
        {ConversationPanel}
      </Drawer>
    </div>
  );
}
