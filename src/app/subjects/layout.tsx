import { headers } from "next/headers";

import { WxScript } from "@/components/WxScript";
import { UserProvider } from "@/components/UserProvider";

export default async function SubjectsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const requestHeaders = await headers();
  const openid =
    requestHeaders.get("x-openid")?.trim() ||
    requestHeaders.get("x-user-id")?.trim() ||
    requestHeaders.get("x-page-openid")?.trim() ||
    "";

  return (
    <UserProvider openid={openid}>
      <WxScript />
      {children}
    </UserProvider>
  );
}
