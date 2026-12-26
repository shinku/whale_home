"use client";

import { useRef, useState } from "react";

import { FileOutline } from "antd-mobile-icons";
import { Alert, Button, Card, Space, Spin, message as antdMessage } from "antd";

import { elementToExportHtml } from "@/app/subjects/components/paperToHtml";
import { useGlobalModal } from "@/components/GlobalModalProvider";

import type { TAgentMessage } from "../types";
import { AgentMarkdown } from "./AgentMarkdown";
import { prependQuestionHtml } from "./agentExportHtml";

export const AssistantMessage = ({
  message,
  question,
  userId,
}: {
  message: TAgentMessage;
  question: string;
  userId: string;
}) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const { showModal } = useGlobalModal();
  const canUseActions =
    Boolean(message.content) && message.status !== "streaming";

  const exportPdf = async () => {
    const content = contentRef.current;
    if (!content || exporting) return;
    if (!userId) {
      antdMessage.warning("缺少用户身份，暂时无法导出 PDF");
      return;
    }

    setExporting(true);
    try {
      const html = prependQuestionHtml(question, elementToExportHtml(content));
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-user-id": userId,
        },
        body: JSON.stringify({
          convertType: "html2pdf",
          html,
          printBackground: true,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        data?: string;
        error?: string;
      } | null;

      if (!response.ok || !body?.data) {
        throw new Error(body?.error || "PDF 生成失败，请稍后重试");
      }

      showModal(
        {
          title: "PDF 导出成功",
          content: "文件已保存到你的账号，请在小程序「我的文件」中查看和下载。",
        },
        "success",
      );
    } catch (error) {
      antdMessage.error(
        error instanceof Error ? error.message : "PDF 生成失败，请稍后重试",
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <Card
      size="small"
      className="w-[calc(100%)] overflow-hidden rounded-[12px]! shadow-none"
      classNames={{ body: "!p-3 bg-[white] rounded-[12px] overflow-hidden" }}
      actions={
        canUseActions
          ? [
              <Button
                key="export"
                type="text"
                size="small"
                icon={<FileOutline />}
                className="!text-[14px] font-[600]! !text-orange-600"
                loading={exporting}
                disabled={!userId}
                title={userId ? "导出为 PDF" : "缺少用户身份，无法导出"}
                onClick={() => void exportPdf()}
              >
                导出 PDF
              </Button>,
            ]
          : undefined
      }
    >
      <div ref={contentRef} className="overflow-hidden rounded-[12px]!">
        {message.content ? (
          <AgentMarkdown content={message.content} />
        ) : message.status === "streaming" ? (
          <Space className="py-2 text-gray-500">
            <Spin size="small" />
            <span>鲸鱼智能助手正在分析并组织回答...</span>
          </Space>
        ) : null}

        {message.error ? (
          <Alert
            className="mt-3"
            type="error"
            showIcon
            message="本次回答没有正常完成"
            description={message.error}
          />
        ) : null}
      </div>
    </Card>
  );
};
