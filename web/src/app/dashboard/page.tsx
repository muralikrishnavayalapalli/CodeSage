import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const metadata: Metadata = {
  title: "Dashboard | CodeSage",
  description: "Projects, queue and health of CodeSage.",
};

export default function DashboardPage() {
  return <DashboardView />;
}
