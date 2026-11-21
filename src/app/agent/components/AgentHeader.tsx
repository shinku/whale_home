"use client";

import { MoreOutline } from "antd-mobile-icons";
import { Button } from "antd";

export const AgentHeader = ({ onOpenMenu }: { onOpenMenu: () => void }) => (
  <header className="absolute top-4 left-4 flex min-h-16 items-center gap-3 border-b border-gray-200 bg-white px-2 py-3 sm:px-6">
    <Button
      className="lg:hidden"
      icon={<MoreOutline />}
      aria-label="打开会话列表"
      onClick={onOpenMenu}
    />
  </header>
);
