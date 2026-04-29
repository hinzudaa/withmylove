"use client";

import PeriodTracker from "@/components/PeriodTracker";
import useSWR from "swr";

const USER_KEY = "couple-user";

export default function PeriodPage() {
  const { data: user } = useSWR(USER_KEY);

  if (!user) return null;

  // Only tushig can access this page
  if (user !== "tushig") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center">
        <div className="text-6xl">🔒</div>
        <p className="font-bold text-gray-400">This page is private</p>
      </div>
    );
  }

  return <PeriodTracker />;
}
