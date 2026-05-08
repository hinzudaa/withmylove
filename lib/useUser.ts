import useSWR from "swr";

export const USER_KEY = "couple-user";

const fetcher = () =>
  typeof window !== "undefined" ? localStorage.getItem(USER_KEY) : null;

export function useUser() {
  const { data } = useSWR<string | null>(USER_KEY, fetcher, {
    revalidateOnFocus: false,
  });
  return data ?? null;
}
