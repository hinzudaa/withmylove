"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Film, Plus, X, Check, Star, Eye, EyeOff, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import useSWR from "swr";
import { useUser } from "@/lib/useUser";
import { format } from "date-fns";

interface MovieRatings {
  tushig: number | null;
  anujin: number | null;
}

interface Movie {
  _id: string;
  title: string;
  addedBy: string;
  watched: boolean;
  watchedAt: string | null;
  ratings: MovieRatings;
  note: string;
  createdAt: string;
}

type Filter = "all" | "watched" | "unwatched";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

function RatingBar({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[10px] font-bold text-gray-300">—</span>;
  const color =
    value >= 0 ? "bg-pink-300" : "bg-pink-500"
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${(value / 10) * 100}%` }} />
      </div>
      <Star size={10} className="text-pink-600" />
      <span className="text-[11px] font-black text-gray-600">{value}</span>
    </div>
  );
}

function StarRating({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const display = hover ?? value ?? 0;
  return (
    <div className="space-y-2">
      <div className="flex gap-1 flex-wrap">
        {Array.from({ length: 11 }, (_, i) => (
          <button
            key={i}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onClick={() => onChange(i)}
            className={cn(
              "w-8 h-8 rounded-xl text-xs font-black transition-all border-2",
              display >= i && i > 0
                ? "bg-amber-400 text-white border-amber-400 shadow-sm"
                : i === 0
                  ? display === 0
                    ? "bg-rose-100 text-rose-400 border-rose-200"
                    : "bg-gray-50 text-gray-300 border-transparent"
                  : "bg-gray-50 text-gray-400 border-transparent hover:border-amber-200"
            )}
          >
            {i === 0 ? "✕" : i}
          </button>
        ))}
      </div>
      <p className="text-[10px] font-bold text-gray-400">
        {hover !== null
          ? hover === 0 ? "No rating" : hover <= 3 ? "Poor" : hover <= 5 ? "Okay" : hover <= 7 ? "Good" : hover <= 9 ? "Great" : "Perfect!"
          : value !== null
            ? value === 0 ? "No rating" : value <= 3 ? "Poor" : value <= 5 ? "Okay" : value <= 7 ? "Good" : value <= 9 ? "Great" : "Perfect!"
            : "Tap to rate"}
      </p>
    </div>
  );
}

export default function MovieList() {
  const user = useUser();
  const [filter, setFilter] = useState<Filter>("all");
  const [showAdd, setShowAdd] = useState(false);
  const [showRating, setShowRating] = useState<Movie | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [pendingRating, setPendingRating] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const { data: rawMovies, isLoading, mutate } = useSWR<Movie[]>("/api/movies", fetcher, {
    revalidateOnFocus: true,
  });

  const movies: Movie[] = Array.isArray(rawMovies) ? rawMovies : [];

  const filtered = movies.filter((m) => {
    if (filter === "watched") return m.watched;
    if (filter === "unwatched") return !m.watched;
    return true;
  });

  async function handleAdd() {
    if (!newTitle.trim()) return;
    setIsSaving(true);
    try {
      await fetch("/api/movies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", title: newTitle, user: user || "tushig" }),
      });
      await mutate();
      setNewTitle("");
      setShowAdd(false);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleWatch(movie: Movie) {
    await fetch("/api/movies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "watch", movieId: movie._id, watched: !movie.watched }),
    });
    await mutate();
  }

  async function handleRate() {
    if (!showRating || pendingRating === null) return;
    setIsSaving(true);
    try {
      await fetch("/api/movies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rate",
          movieId: showRating._id,
          user: user || "tushig",
          rating: pendingRating,
        }),
      });
      await mutate();
      setShowRating(null);
      setPendingRating(null);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(movieId: string) {
    await fetch("/api/movies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", movieId }),
    });
    await mutate();
  }

  function openRating(movie: Movie) {
    const myRating = user === "anujin" ? movie.ratings.anujin : movie.ratings.tushig;
    setPendingRating(myRating);
    setShowRating(movie);
  }

  const watchedCount = movies.filter((m) => m.watched).length;

  function movieAvg(movie: Movie): number | null {
    const vals = [movie.ratings.tushig, movie.ratings.anujin].filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  const avgRating = (() => {
    const avgs = movies.map(movieAvg).filter((v): v is number => v !== null);
    if (avgs.length === 0) return null;
    return (avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(1);
  })();

  return (
    <div className="flex flex-col gap-8 py-10 pb-36 max-w-lg mx-auto">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-pink-50 rounded-full border border-pink-100">
          <Film size={14} className="text-pink-300" />
          <span className="text-[10px] font-black uppercase tracking-[0.3em] text-pink-300">Watch List</span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tighter text-gray-800">Movies</h1>
      </motion.div>

      {/* Stats */}
      {movies.length > 0 && (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }} className="grid grid-cols-3 gap-3">
          {[
            { label: "Total", value: movies.length.toString() },
            { label: "Watched", value: watchedCount.toString() },
            { label: "Avg Rating", value: avgRating ?? "—" },
          ].map(({ label, value }) => (
            <div key={label} className="glass-card rounded-[2rem] p-4 text-center space-y-1">
              <p className="text-2xl font-black text-gray-800 tracking-tighter">{value}</p>
              <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">{label}</p>
            </div>
          ))}
        </motion.div>
      )}

      {/* Add + Filter row */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="flex gap-3">
        <button
          onClick={() => setShowAdd(true)}
          className="bg-pink-300 rounded-full text-white font-bold py-3 px-5 flex items-center gap-2 shrink-0"
        >
          <Plus size={16} />
          Add Movie
        </button>
        <div className="flex-1 flex gap-2 overflow-x-auto">
          {(["all", "unwatched", "watched"] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "flex-1 py-3 rounded-[1.5rem] text-xs font-black uppercase tracking-wider transition-all border-2 whitespace-nowrap",
                filter === f
                  ? "bg-pink-300 text-white border-pink-300 shadow-md"
                  : "bg-white/60 text-gray-400 border-transparent hover:border-pink-200"
              )}
            >
              {f === "all" ? "All" : f === "unwatched" ? "To Watch" : "Watched"}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Movie list */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="w-10 h-10 border-4 border-pink-100 border-t-pink-300 rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-16 space-y-4">
          <div className="text-6xl">🎬</div>
          <p className="font-bold text-gray-400 text-sm">
            {filter === "all" ? "No movies yet — add one!" : filter === "watched" ? "No watched movies yet" : "Nothing in your watchlist"}
          </p>
        </motion.div>
      ) : (
        <div className="space-y-3">
          {filtered.map((movie, i) => {
            const myRating = user === "anujin" ? movie.ratings.anujin : movie.ratings.tushig;
            const partnerRating = user === "anujin" ? movie.ratings.tushig : movie.ratings.anujin;
            const partnerLabel = user === "anujin" ? "T" : "A";
            const myLabel = user === "anujin" ? "A" : "T";
            const avg = movieAvg(movie);
            const avgColor = avg === null ? "text-gray-300" : avg >= 8 ? "text-emerald-500" : avg >= 6 ? "text-amber-500" : avg >= 4 ? "text-orange-400" : "text-rose-400";
            return (
              <motion.div
                key={movie._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className={cn(
                  "glass-card rounded-[2rem] p-4 space-y-3",
                  movie.watched && "opacity-75"
                )}
              >
                {/* Title row */}
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => handleWatch(movie)}
                    className={cn(
                      "w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-all border-2",
                      movie.watched
                        ? "bg-pink-100 border-pink-200 text-pink-500"
                        : "bg-gray-50 border-gray-100 text-gray-300 hover:border-pink-200"
                    )}
                  >
                    {movie.watched ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={cn("font-black text-gray-800 text-sm leading-tight", movie.watched && "line-through text-gray-400")}>
                      {movie.title}
                    </p>
                    <p className="text-[10px] font-bold text-gray-400 mt-0.5">
                      Added by {movie.addedBy} · {format(new Date(movie.createdAt), "MMM d")}
                      {movie.watched && movie.watchedAt && ` · Watched ${format(new Date(movie.watchedAt), "MMM d")}`}
                    </p>
                  </div>
                  {/* Per-movie avg badge */}
                  <div className="flex flex-col items-center shrink-0">
                    <span className={cn("text-xl font-black leading-none", avgColor)}>
                      {avg !== null ? avg % 1 === 0 ? avg.toFixed(0) : avg.toFixed(1) : "—"}
                    </span>
                    <span className="text-[9px] font-bold text-gray-300 uppercase tracking-wide">avg</span>
                  </div>
                  <button
                    onClick={() => handleDelete(movie._id)}
                    className="p-2 rounded-xl text-gray-300 hover:text-rose-400 hover:bg-rose-50 transition-colors shrink-0"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Ratings row */}
                <div className="flex items-center gap-3 pt-1 border-t border-gray-50">
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-black uppercase tracking-wider text-gray-300 w-4">{myLabel}</span>
                      <RatingBar value={myRating} />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-black uppercase tracking-wider text-gray-300 w-4">{partnerLabel}</span>
                      <RatingBar value={partnerRating} />
                    </div>
                  </div>
                  <button
                    onClick={() => openRating(movie)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-pink-50 hover:bg-pink-100 text-pink-500 rounded-2xl transition-colors border border-pink-100"
                  >
                    <Star size={12} />
                    <span className="text-[10px] font-black">Rate</span>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Add Movie Modal */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/30 backdrop-blur-sm flex items-end justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setShowAdd(false)}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="glass-card rounded-[3rem] p-8 w-full max-w-md space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-2xl font-black tracking-tighter text-pink-300">Add Movie</h3>
                <button onClick={() => setShowAdd(false)} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400">
                  <X size={20} />
                </button>
              </div>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                placeholder="Movie title..."
                autoFocus
                className="w-full bg-white/60 border-2 border-transparent focus:border-violet-200 rounded-2xl px-4 py-3 text-sm text-gray-700 placeholder:text-gray-300 outline-none transition-colors"
              />
              <button
                onClick={handleAdd}
                disabled={isSaving || !newTitle.trim()}
                className="w-full btn-primary py-4 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSaving ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Plus size={18} /> Add to List</>
                )}
              </button>
            </motion.div>
          </motion.div>
        )}

        {/* Rating Modal */}
        {showRating && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/30 backdrop-blur-sm flex items-end justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setShowRating(null)}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="glass-card rounded-[3rem] p-8 w-full max-w-md space-y-6"
            >
              <div className="flex justify-between items-center">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.3em] text-pink-300">Rate this movie</p>
                  <h3 className="text-xl font-black tracking-tighter text-gray-800 mt-0.5">{showRating.title}</h3>
                </div>
                <button onClick={() => setShowRating(null)} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400">
                  <X size={20} />
                </button>
              </div>
              <StarRating value={pendingRating} onChange={setPendingRating} />
              <button
                onClick={handleRate}
                disabled={isSaving || pendingRating === null}
                className="w-full btn-primary py-4 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSaving ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Check size={18} /> Save Rating</>
                )}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
