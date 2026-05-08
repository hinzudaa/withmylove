"use client";

import Journal from "@/components/Journal";
import { useUser } from "@/lib/useUser";

export default function JournalPage() {
  const user = useUser();
  if (!user) return null;
  return <Journal user={user} />;
}
