"use client";

import LocationShare from "@/components/LocationShare";
import { useUser } from "@/lib/useUser";

export default function LocationPage() {
  const user = useUser();
  if (!user) return null;
  return <LocationShare user={user} />;
}
