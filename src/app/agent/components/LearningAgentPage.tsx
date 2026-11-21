"use client";

import { useEffect, useRef, useState } from "react";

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
import { imageFileToBase64 } from "../imageBase64";
import type { TAgentConversation, TAgentEvent, TAgentMessage } from "../types";
import { AgentHeader } from "./AgentHeader";
import { AssistantMessage } from "./AssistantMessage";
import { findRecentQuestion } from "./agentExportHtml";

const STORAGE_KEY = "whale-learning-agent-conversations-v1";
const INITIAL_CONVERSATION_ID = "conversation-initial";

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
  const abortRef = useRef<AbortController | null>(null);

  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId,
    ) ?? conversations[0];

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const stored = JSON.parse(raw) as {
          conversations?: TAgentConversation[];
          activeConversationId?: string;
        };
        if (stored.conversations?.length) {
          const restored = stored.conversations.map((conversation) => ({
            ...conversation,
            messages: conversation.messages.map((message) =>
              message.status === "streaming"
                ? { ...message, status: "stopped" as const }
                : message,
            ),
          }));
          setConversations(restored);
          const activeExists = restored.some(
            (conversation) => conversation.id === stored.activeConversationId,
          );
          setActiveConversationId(
            activeExists ? String(stored.activeConversationId) : restored[0].id,
          );
        }
      }
    } catch {
      // 本地历史损坏时直接从新会话开始，不阻塞聊天。
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ conversations, activeConversationId }),
      );
    } catch {
      // 存储空间不足或浏览器禁用 localStorage 时，不影响当前会话继续使用。
    }
  }, [activeConversationId, conversations, isHydrated]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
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

  const send = async (rawMessage: string) => {
    const message = rawMessage.trim().slice(0, MAX_AGENT_MESSAGE_LENGTH);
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
                        "!max-w-[74%] !rounded-[14px] !rounded-tr-[4px] !bg-blue-600 !p-2.5 !text-[13px] !text-white !shadow-none flex items-center",
                    },
                  },
                  assistant: {
                    placement: "start",
                    variant: "borderless",
                    avatar: <UserBubbleAvatar src="/logo.svg" alt="system" />,
                    classNames: {
                      content: "!w-full !max-w-full !p-0 font-[13px]",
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
              <Sender
                value={input}
                onChange={(value) =>
                  setInput(value.slice(0, MAX_AGENT_MESSAGE_LENGTH))
                }
                onSubmit={(message) => {
                  void send(message);
                }}
                loading={isLoading}
                onCancel={stopGeneration}
                disabled={!openid || isProcessingImage}
                submitType="enter"
                autoSize={{ minRows: 1, maxRows: 5 }}
                className="!rounded-[18px] !border !border-[#e2e6ef] !bg-[#f6f7fb] !shadow-none focus-within:!border-[#93c5fd] focus-within:!bg-white [&_textarea]:!text-[13px] [&_textarea::placeholder]:!text-[13px] [&:after]:!border-0"
                classNames={{
                  content: "!min-h-9 !p-2",
                  input: "!text-[13px]",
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
                      ? "问我任何学习问题…"
                      : "缺少用户身份，暂时无法发送"
                }
                footer={
                  <div className="px-1 pt-2 text-xs text-gray-400">
                    {input.length}/{MAX_AGENT_MESSAGE_LENGTH}
                  </div>
                }
              />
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
