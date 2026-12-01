import type { Metadata } from "next";
import { InspectorScreen } from "@/components/inspector/inspector-screen";

export const metadata: Metadata = {
  title: "MCP 인스펙터",
  description: "MCP 서버를 추가하고 tools, resources, prompts를 살펴보는 화면입니다.",
};

export default function InspectorPage() {
  return <InspectorScreen />;
}
