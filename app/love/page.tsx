"use client";

import SurpriseMessage from "@/components/SurpriseMessage";
import { useUser } from "@/lib/useUser";

export default function LovePage() {
  const user = useUser();
  if (!user) return null;
  return <SurpriseMessage user={user} />;
}
