"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Clock, MapPin } from "lucide-react";
import useSWR from "swr";
import { format, isToday, isYesterday, differenceInMinutes } from "date-fns";
import { cn } from "@/lib/utils";

interface HistoryEntry {
  _id: string;
  user: string;
  placeName: string;
  placeEmoji: string;
  arrivedAt: string;
  leftAt: string | null;
  durationMinutes: number | null;
}

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const USER_LABELS: Record<string, string> = {
  tushig: "Түшиг",
  anujin: "Анужин",
};
const USER_COLOR: Record<string, string> = {
  tushig: "bg-rose-400",
  anujin: "bg-violet-400",
};

function formatDuration(mins: number | null, arrivedAt: string, leftAt: string | null) {
  const m = leftAt ? mins ?? 0 : differenceInMinutes(new Date(), new Date(arrivedAt));
  if (m < 1) return "1 минутаас бага";
  if (m < 60) return `${m} минут`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h} цаг ${rem} мин` : `${h} цаг`;
}

function dayLabel(dateStr: string) {
  const d = new Date(dateStr);
  if (isToday(d)) return "Өнөөдөр";
  if (isYesterday(d)) return "Өчигдөр";
  return format(d, "MMM d");
}

function groupByDay(entries: HistoryEntry[]) {
  const map = new Map<string, HistoryEntry[]>();
  for (const e of entries) {
    const key = format(new Date(e.arrivedAt), "yyyy-MM-dd");
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(e);
  }
  return map;
}

export default function LocationReport({ currentUser }: { currentUser: string }) {
  const [tab, setTab] = useState<"all" | "tushig" | "anujin">("all");

  const { data } = useSWR<HistoryEntry[]>("/api/location/history?days=7", fetcher, {
    refreshInterval: 30000,
  });

  const all: HistoryEntry[] = Array.isArray(data) ? data : [];
  const filtered = tab === "all" ? all : all.filter((e) => e.user === tab);
  const grouped = groupByDay(filtered);
  const days = Array.from(grouped.keys()).sort((a, b) => b.localeCompare(a));

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock size={14} className="text-violet-300" />
          <h3 className="text-[10px] font-black tracking-[0.2em] text-violet-400">БАЙРШЛЫН ТАЙЛАН</h3>
        </div>
        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100/80 rounded-2xl p-1">
          {(["all", "tushig", "anujin"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "text-[10px] font-black px-3 py-1 rounded-xl transition-all",
                tab === t ? "bg-white text-gray-700 shadow-sm" : "text-gray-400"
              )}
            >
              {t === "all" ? "Хоёулаа" : USER_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {all.length === 0 ? (
        <div className="glass-card rounded-[2rem] p-8 text-center space-y-2">
          <div className="text-4xl">📍</div>
          <p className="text-sm font-bold text-gray-400">
            Одоохондоо бүртгэл байхгүй байна
          </p>
          <p className="text-xs text-gray-300">Байршлаа хуваалцаж эхэлбэл энд харагдана</p>
        </div>
      ) : days.length === 0 ? (
        <div className="glass-card rounded-[2rem] p-6 text-center">
          <p className="text-sm font-bold text-gray-400">Энэ хэрэглэгчийн бүртгэл байхгүй</p>
        </div>
      ) : (
        <div className="space-y-5">
          {days.map((day, di) => {
            const entries = grouped.get(day)!;
            return (
              <motion.div
                key={day}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: di * 0.05 }}
                className="space-y-2"
              >
                {/* Day label */}
                <p className="text-[11px] font-black text-gray-400 tracking-wider px-1">
                  {dayLabel(entries[0].arrivedAt)} · {format(new Date(day), "yyyy/MM/dd")}
                </p>

                {/* Entries */}
                <div className="space-y-2">
                  {entries.map((entry, i) => {
                    const isStillThere = !entry.leftAt;
                    const isMe = entry.user === currentUser;
                    return (
                      <motion.div
                        key={entry._id}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: di * 0.05 + i * 0.04 }}
                        className="glass-card rounded-[1.8rem] p-4 flex items-center gap-4"
                      >
                        {/* Emoji */}
                        <div className="w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center text-2xl shrink-0 shadow-sm">
                          {entry.placeEmoji}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <p className="font-black text-gray-800 text-sm truncate">{entry.placeName}</p>
                            {tab === "all" && (
                              <span className={cn(
                                "shrink-0 w-2 h-2 rounded-full",
                                USER_COLOR[entry.user] ?? "bg-gray-300"
                              )} />
                            )}
                          </div>

                          {/* Time range */}
                          <p className="text-[11px] text-gray-500 font-bold">
                            {format(new Date(entry.arrivedAt), "HH:mm")}
                            {" → "}
                            {entry.leftAt
                              ? format(new Date(entry.leftAt), "HH:mm")
                              : <span className="text-green-500">Одоо байна</span>}
                          </p>
                        </div>

                        {/* Duration */}
                        <div className={cn(
                          "shrink-0 px-3 py-1.5 rounded-2xl text-[11px] font-black",
                          isStillThere
                            ? "bg-green-50 text-green-600 border border-green-100"
                            : isMe
                              ? "bg-rose-50 text-rose-500 border border-rose-100"
                              : "bg-violet-50 text-violet-500 border border-violet-100"
                        )}>
                          {formatDuration(entry.durationMinutes, entry.arrivedAt, entry.leftAt)}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
