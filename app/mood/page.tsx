"use client";

import MoodTracker from "@/components/MoodTracker";
import { useUser } from "@/lib/useUser";

export default function MoodPage() {
  const user = useUser();
  if (!user) return null;
  return <MoodTracker user={user} key={user} />;
}
