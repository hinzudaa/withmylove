"use client";

import LocationShare from "@/components/LocationShare";
import useSWR from "swr";

const USER_KEY = "couple-user";

export default function LocationPage() {
  const { data: user } = useSWR(USER_KEY);

  if (!user) return null;

  return <LocationShare user={user as string} />;
}
