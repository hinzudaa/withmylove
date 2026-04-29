"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Droplets, ChevronLeft, ChevronRight, Plus, X, Check,
  Sparkles, Activity, Heart, Flower2
} from "lucide-react";
import { cn } from "@/lib/utils";
import useSWR from "swr";
import {
  format, addDays, differenceInDays, startOfMonth, endOfMonth,
  eachDayOfInterval, isSameDay, isBefore, isAfter, startOfDay, getDay, addMonths, subMonths
} from "date-fns";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Symptom { date: string; types: string[] }
interface PeriodCycle {
  _id: string;
  user: string;
  startDate: string;
  endDate: string | null;
  symptoms: Symptom[];
  flow: "spotting" | "light" | "medium" | "heavy";
  createdAt: string;
}

type DayPhase = "period" | "predicted" | "ovulation" | "fertile" | "today" | "none";

// ─── Constants ────────────────────────────────────────────────────────────────

const SYMPTOMS = [
  { id: "cramps", label: "Cramps", emoji: "🤕" },
  { id: "headache", label: "Headache", emoji: "💆" },
  { id: "bloating", label: "Bloating", emoji: "🫧" },
  { id: "mood_swings", label: "Mood swings", emoji: "🌪️" },
  { id: "fatigue", label: "Fatigue", emoji: "😴" },
  { id: "back_pain", label: "Back pain", emoji: "🔩" },
  { id: "nausea", label: "Nausea", emoji: "🤢" },
  { id: "breast_tenderness", label: "Tender", emoji: "💗" },
  { id: "acne", label: "Acne", emoji: "😤" },
  { id: "cravings", label: "Cravings", emoji: "🍫" },
];

const FLOW_LABELS: Record<string, string> = {
  spotting: "Spotting",
  light: "Light",
  medium: "Medium",
  heavy: "Heavy",
};

const fetcher = (url: string) => fetch(url).then((r) => r.json());

// ─── Helpers ──────────────────────────────────────────────────────────────────

function calcAvgCycleLength(cycles: PeriodCycle[]): number {
  if (cycles.length < 2) return 28;
  const lengths: number[] = [];
  for (let i = 0; i < cycles.length - 1; i++) {
    const diff = differenceInDays(
      new Date(cycles[i].startDate),
      new Date(cycles[i + 1].startDate)
    );
    if (diff > 15 && diff < 60) lengths.push(diff);
  }
  if (lengths.length === 0) return 28;
  return Math.round(lengths.reduce((a, b) => a + b) / lengths.length);
}

function calcAvgPeriodDays(cycles: PeriodCycle[]): number {
  const completed = cycles.filter((c) => c.endDate);
  if (completed.length === 0) return 5;
  const durations = completed.map((c) =>
    differenceInDays(new Date(c.endDate!), new Date(c.startDate)) + 1
  );
  return Math.round(durations.reduce((a, b) => a + b) / durations.length);
}

function getDayPhase(
  date: Date,
  cycles: PeriodCycle[],
  avgCycleLength: number,
  avgPeriodDays: number
): DayPhase {
  const d = startOfDay(date);
  const today = startOfDay(new Date());

  // Confirmed period days
  for (const cycle of cycles) {
    const start = startOfDay(new Date(cycle.startDate));
    const end = cycle.endDate
      ? startOfDay(new Date(cycle.endDate))
      : startOfDay(new Date()); // ongoing: up to today
    if (!isBefore(d, start) && !isAfter(d, end)) return "period";
  }

  if (cycles.length === 0) return isSameDay(d, today) ? "today" : "none";

  const lastStart = startOfDay(new Date(cycles[0].startDate));

  // Calculate which cycle iteration this date falls in
  const daysSince = differenceInDays(d, lastStart);
  if (daysSince < 0) return "none";

  const cycleNum = Math.floor(daysSince / avgCycleLength);
  const cycleDay = (daysSince % avgCycleLength) + 1; // 1-indexed

  if (cycleNum === 0) {
    // Current cycle — only show fertile/ovulation predictions
    const ovulationCycleDay = avgCycleLength - 14;
    if (cycleDay === ovulationCycleDay) return "ovulation";
    if (cycleDay >= ovulationCycleDay - 5 && cycleDay <= ovulationCycleDay + 1) return "fertile";
    return isSameDay(d, today) ? "today" : "none";
  } else {
    // Future cycles — show predictions
    if (cycleDay <= avgPeriodDays) return "predicted";
    const ovulationCycleDay = avgCycleLength - 14;
    if (cycleDay === ovulationCycleDay) return "ovulation";
    if (cycleDay >= ovulationCycleDay - 5 && cycleDay <= ovulationCycleDay + 1) return "fertile";
    return "none";
  }
}

function getPhaseInfo(cycleDay: number, avgCycleLength: number, avgPeriodDays: number) {
  const ovulationDay = avgCycleLength - 14;
  if (cycleDay <= avgPeriodDays) return { phase: "Menstrual", color: "rose", emoji: "🌹", description: "Period phase" };
  if (cycleDay < ovulationDay - 5) return { phase: "Follicular", color: "sky", emoji: "🌱", description: "Energy is rising" };
  if (cycleDay >= ovulationDay - 5 && cycleDay < ovulationDay) return { phase: "Fertile Window", color: "emerald", emoji: "✨", description: "Peak fertility" };
  if (cycleDay === ovulationDay) return { phase: "Ovulation", color: "violet", emoji: "🌸", description: "Ovulation day" };
  return { phase: "Luteal", color: "amber", emoji: "🍂", description: "Wind-down phase" };
}

// ─── Day Cell ─────────────────────────────────────────────────────────────────

const phaseStyles: Record<DayPhase, string> = {
  period: "bg-rose-400 text-white font-bold",
  predicted: "bg-rose-100 text-rose-500 border-2 border-dashed border-rose-300",
  ovulation: "bg-violet-400 text-white font-bold",
  fertile: "bg-emerald-100 text-emerald-700",
  today: "ring-2 ring-rose-400 ring-offset-1 font-semibold",
  none: "text-gray-500 hover:bg-gray-50",
};

function CalendarDay({
  date,
  phase,
  isCurrentMonth,
}: {
  date: Date;
  phase: DayPhase;
  isCurrentMonth: boolean;
}) {
  const today = startOfDay(new Date());
  const isToday = isSameDay(date, today);
  const base = phaseStyles[phase];
  const todayRing = isToday && phase !== "period" && phase !== "ovulation" ? "ring-2 ring-rose-400 ring-offset-1" : "";

  return (
    <div
      className={cn(
        "aspect-square rounded-xl flex items-center justify-center text-xs transition-all",
        !isCurrentMonth && "opacity-20",
        base,
        todayRing
      )}
    >
      {format(date, "d")}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function PeriodTracker() {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showLogModal, setShowLogModal] = useState<"period" | "symptoms" | null>(null);
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [selectedFlow, setSelectedFlow] = useState<string>("medium");
  const [isSaving, setIsSaving] = useState(false);

  const { data: rawCycles, isLoading, mutate } = useSWR<PeriodCycle[]>("/api/period", fetcher, {
    revalidateOnFocus: true,
  });

  const cycles: PeriodCycle[] = Array.isArray(rawCycles) ? rawCycles : [];

  const avgCycleLength = calcAvgCycleLength(cycles);
  const avgPeriodDays = calcAvgPeriodDays(cycles);
  const lastCycle = cycles[0] ?? null;
  const isInPeriod = !!(lastCycle && !lastCycle.endDate);

  const today = startOfDay(new Date());
  const cycleDay = lastCycle
    ? differenceInDays(today, startOfDay(new Date(lastCycle.startDate))) + 1
    : null;

  const nextPeriodDate = lastCycle
    ? addDays(startOfDay(new Date(lastCycle.startDate)), avgCycleLength)
    : null;
  const daysUntilNext = nextPeriodDate ? differenceInDays(nextPeriodDate, today) : null;

  const phaseInfo =
    cycleDay !== null
      ? getPhaseInfo(cycleDay, avgCycleLength, avgPeriodDays)
      : null;

  // Today's symptoms on the most recent cycle
  const todaySymptoms: string[] = (() => {
    if (!lastCycle) return [];
    const entry = lastCycle.symptoms.find((s) => {
      const d = startOfDay(new Date(s.date));
      return isSameDay(d, today);
    });
    return entry?.types ?? [];
  })();

  // Calendar
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startDow = getDay(monthStart); // 0=Sun
  const calendarCells: (Date | null)[] = [
    ...Array(startDow).fill(null),
    ...days,
  ];

  // Handlers
  async function handleStartPeriod() {
    setIsSaving(true);
    try {
      await fetch("/api/period", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", flow: selectedFlow }),
      });
      await mutate();
      setShowLogModal(null);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleEndPeriod() {
    if (!lastCycle) return;
    setIsSaving(true);
    try {
      await fetch("/api/period", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "end", cycleId: lastCycle._id }),
      });
      await mutate();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveSymptoms() {
    setIsSaving(true);
    try {
      await fetch("/api/period", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "symptoms", symptoms: selectedSymptoms }),
      });
      await mutate();
      setShowLogModal(null);
      setSelectedSymptoms([]);
    } finally {
      setIsSaving(false);
    }
  }

  const toggleSymptom = (id: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex flex-col gap-8 py-10 pb-36 max-w-lg mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-3"
      >
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-rose-50 rounded-full border border-rose-100">
          <Droplets size={14} className="text-rose-400" />
          <span className="text-[10px] font-black uppercase tracking-[0.3em] text-rose-400">Cycle Tracker</span>
        </div>
        <h1 className="text-5xl font-black tracking-tighter text-gray-800">Your Cycle</h1>
      </motion.div>

      {/* Phase Status Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
        className="glass-card rounded-[3rem] p-8 relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-rose-200/60 to-transparent" />

        {isLoading ? (
          <div className="h-32 flex items-center justify-center">
            <div className="w-12 h-12 border-4 border-rose-100 border-t-rose-300 rounded-full animate-spin" />
          </div>
        ) : cycles.length === 0 ? (
          <div className="text-center py-6 space-y-4">
            <div className="text-6xl">🌺</div>
            <p className="font-bold text-gray-400 text-sm">Start tracking your cycle</p>
            <button
              onClick={() => setShowLogModal("period")}
              className="btn-primary text-sm px-6 py-3"
            >
              Log First Period
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-6">
            <div className="relative shrink-0">
              <div className={cn(
                "w-24 h-24 rounded-[2rem] flex items-center justify-center text-5xl shadow-lg border-4 border-white",
                isInPeriod ? "bg-gradient-to-br from-rose-100 to-red-50"
                  : phaseInfo?.color === "violet" ? "bg-gradient-to-br from-violet-100 to-purple-50"
                    : phaseInfo?.color === "emerald" ? "bg-gradient-to-br from-emerald-100 to-green-50"
                      : phaseInfo?.color === "amber" ? "bg-gradient-to-br from-amber-100 to-yellow-50"
                        : "bg-gradient-to-br from-sky-100 to-blue-50"
              )}>
                {phaseInfo?.emoji ?? "🌙"}
              </div>
              {isInPeriod && (
                <div className="absolute -top-1 -right-1 w-6 h-6 bg-rose-500 rounded-full border-2 border-white flex items-center justify-center">
                  <div className="w-2 h-2 bg-white rounded-full animate-ping" />
                </div>
              )}
            </div>

            <div className="flex-1 space-y-1">
              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-400">
                {phaseInfo?.description}
              </p>
              <h2 className="text-3xl font-black tracking-tighter text-gradient leading-none pr-2">
                {phaseInfo?.phase}
              </h2>
              <p className="text-sm font-bold text-gray-500">
                {isInPeriod
                  ? `Day ${cycleDay} of your period`
                  : daysUntilNext !== null && daysUntilNext >= 0
                    ? daysUntilNext === 0
                      ? "Period expected today"
                      : `${daysUntilNext} days until next period`
                    : daysUntilNext !== null && daysUntilNext < 0
                      ? `Period is ${Math.abs(daysUntilNext)} days late`
                      : "—"}
              </p>
              {cycleDay !== null && (
                <div className="flex items-center gap-2 pt-1">
                  <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-rose-300 to-rose-400 rounded-full transition-all duration-700"
                      style={{ width: `${Math.min(100, (cycleDay / avgCycleLength) * 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-black text-gray-400 shrink-0">
                    Day {cycleDay}/{avgCycleLength}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </motion.div>

      {/* Action Buttons */}
      {cycles.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="flex gap-3"
        >
          {isInPeriod ? (
            <button
              onClick={handleEndPeriod}
              disabled={isSaving}
              className="flex-1 glass-button rounded-[1.5rem] py-4 flex items-center justify-center gap-2 font-bold text-sm text-rose-500 hover:bg-rose-50 border-rose-100 transition-colors"
            >
              <Check size={16} />
              End Period
            </button>
          ) : (
            <button
              onClick={() => setShowLogModal("period")}
              className="flex-1 btn-primary text-sm py-4 flex items-center justify-center gap-2"
            >
              <Droplets size={16} />
              Start Period
            </button>
          )}
          <button
            onClick={() => {
              setSelectedSymptoms(todaySymptoms);
              setShowLogModal("symptoms");
            }}
            className="flex-1 glass-button rounded-[1.5rem] py-4 flex items-center justify-center gap-2 font-bold text-sm text-gray-600 hover:bg-white/80 transition-colors"
          >
            <Plus size={16} />
            Log Symptoms
          </button>
        </motion.div>
      )}

      {/* Calendar */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="glass-card rounded-[2.5rem] p-6 space-y-4"
      >
        {/* Month navigation */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
            className="p-2 rounded-xl hover:bg-gray-100 text-gray-400 transition-colors"
          >
            <ChevronLeft size={20} />
          </button>
          <h3 className="font-black text-gray-700 tracking-tight">
            {format(currentMonth, "MMMM yyyy")}
          </h3>
          <button
            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
            className="p-2 rounded-xl hover:bg-gray-100 text-gray-400 transition-colors"
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Day of week headers */}
        <div className="grid grid-cols-7 gap-1 mb-1">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
            <div key={d} className="text-center text-[10px] font-black text-gray-300 uppercase tracking-wider py-1">
              {d}
            </div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((date, i) => {
            if (!date) return <div key={`empty-${i}`} />;
            const phase = cycles.length > 0
              ? getDayPhase(date, cycles, avgCycleLength, avgPeriodDays)
              : isSameDay(date, today) ? "today" : "none";
            const isCurrentMonth = date.getMonth() === currentMonth.getMonth();
            return (
              <CalendarDay
                key={date.toISOString()}
                date={date}
                phase={phase}
                isCurrentMonth={isCurrentMonth}
              />
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-x-4 gap-y-2 pt-2 border-t border-gray-50">
          {[
            { color: "bg-rose-400", label: "Period" },
            { color: "bg-rose-100 border-2 border-dashed border-rose-300", label: "Predicted" },
            { color: "bg-emerald-100", label: "Fertile" },
            { color: "bg-violet-400", label: "Ovulation" },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-1.5">
              <div className={cn("w-3 h-3 rounded-md", color)} />
              <span className="text-[10px] font-bold text-gray-400">{label}</span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Stats */}
      {cycles.length >= 1 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="grid grid-cols-3 gap-3"
        >
          {[
            { icon: Activity, label: "Avg Cycle", value: `${avgCycleLength}d` },
            { icon: Droplets, label: "Avg Period", value: `${avgPeriodDays}d` },
            { icon: Flower2, label: "Cycles", value: `${cycles.length}` },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="glass-card rounded-[2rem] p-4 text-center space-y-2">
              <Icon size={20} className="text-rose-300 mx-auto" />
              <p className="text-2xl font-black text-gray-800 tracking-tighter">{value}</p>
              <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">{label}</p>
            </div>
          ))}
        </motion.div>
      )}

      {/* Today's Symptoms */}
      {todaySymptoms.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="glass-card rounded-[2.5rem] p-6 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-rose-300" />
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-rose-400">Today&apos;s Symptoms</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {todaySymptoms.map((id) => {
              const s = SYMPTOMS.find((s) => s.id === id);
              return s ? (
                <span key={id} className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-50 rounded-full text-xs font-bold text-rose-600 border border-rose-100">
                  {s.emoji} {s.label}
                </span>
              ) : null;
            })}
          </div>
        </motion.div>
      )}

      {/* Cycle History */}
      {cycles.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="space-y-4"
        >
          <div className="flex items-center gap-2">
            <Heart size={14} className="text-rose-300" />
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-rose-400">Cycle History</h3>
          </div>
          <div className="space-y-3">
            {cycles.slice(0, 6).map((cycle, i) => {
              const start = new Date(cycle.startDate);
              const end = cycle.endDate ? new Date(cycle.endDate) : null;
              const duration = end ? differenceInDays(end, start) + 1 : null;
              const isActive = !cycle.endDate;
              return (
                <motion.div
                  key={cycle._id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.35 + i * 0.05 }}
                  className="glass-card rounded-[2rem] p-4 flex items-center gap-4"
                >
                  <div className={cn(
                    "w-12 h-12 rounded-2xl flex items-center justify-center text-xl shadow-sm shrink-0",
                    isActive ? "bg-rose-100" : "bg-gray-50"
                  )}>
                    {isActive ? "🩸" : "✅"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-gray-800 text-sm">
                      {format(start, "MMM d")}
                      {end ? ` — ${format(end, "MMM d")}` : " — ongoing"}
                    </p>
                    <p className="text-[11px] text-gray-400 font-bold mt-0.5">
                      {duration ? `${duration} days` : "In progress"} · {FLOW_LABELS[cycle.flow]}
                    </p>
                  </div>
                  {isActive && (
                    <span className="text-[9px] font-black uppercase tracking-wider px-2 py-1 bg-rose-100 text-rose-500 rounded-full border border-rose-200 shrink-0">
                      Active
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      )}

      {/* Log Period Modal */}
      <AnimatePresence>
        {showLogModal === "period" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/30 backdrop-blur-sm flex items-end justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setShowLogModal(null)}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="glass-card rounded-[3rem] p-8 w-full max-w-md space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-2xl font-black tracking-tighter text-gray-800">Start Period</h3>
                <button onClick={() => setShowLogModal(null)} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-black uppercase tracking-widest text-gray-400">Flow Intensity</p>
                <div className="grid grid-cols-4 gap-2">
                  {(["spotting", "light", "medium", "heavy"] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setSelectedFlow(f)}
                      className={cn(
                        "py-3 rounded-2xl text-xs font-bold transition-all border-2",
                        selectedFlow === f
                          ? "bg-rose-400 text-white border-rose-400 shadow-lg"
                          : "bg-white/60 text-gray-500 border-transparent hover:border-rose-200"
                      )}
                    >
                      {FLOW_LABELS[f]}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleStartPeriod}
                disabled={isSaving}
                className="w-full btn-primary py-4 flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Droplets size={18} />
                    Start Tracking
                  </>
                )}
              </button>
            </motion.div>
          </motion.div>
        )}

        {showLogModal === "symptoms" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/30 backdrop-blur-sm flex items-end justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setShowLogModal(null)}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="glass-card rounded-[3rem] p-8 w-full max-w-md space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-2xl font-black tracking-tighter text-gray-800">Log Symptoms</h3>
                <button onClick={() => setShowLogModal(null)} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400">
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {SYMPTOMS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => toggleSymptom(s.id)}
                    className={cn(
                      "flex items-center gap-2 p-3 rounded-2xl text-sm font-bold transition-all border-2",
                      selectedSymptoms.includes(s.id)
                        ? "bg-rose-50 text-rose-600 border-rose-200 shadow-sm"
                        : "bg-white/60 text-gray-500 border-transparent hover:border-rose-100"
                    )}
                  >
                    <span>{s.emoji}</span>
                    <span className="text-xs">{s.label}</span>
                    {selectedSymptoms.includes(s.id) && (
                      <Check size={12} className="ml-auto text-rose-400" />
                    )}
                  </button>
                ))}
              </div>

              <button
                onClick={handleSaveSymptoms}
                disabled={isSaving}
                className="w-full btn-primary py-4 flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Check size={18} />
                    Save Symptoms
                  </>
                )}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
