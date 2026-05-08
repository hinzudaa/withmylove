"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, RefreshCw, WifiOff, Plus, X, Check,
  Clock, Trash2, Bell, BellOff, Navigation,
} from "lucide-react";
import dynamic from "next/dynamic";
import type { FocusTarget } from "./LocationMap";
import useSWR from "swr";
import { formatDistanceToNow, differenceInMinutes, differenceInHours } from "date-fns";
import { cn } from "@/lib/utils";
import LocationReport from "./LocationReport";

const LocationMap = dynamic(() => import("./LocationMap"), { ssr: false });

interface LocationEntry {
  user: string;
  lat: number;
  lng: number;
  accuracy?: number;
  speed?: number | null;
  placeName?: string | null;
  placeEmoji?: string | null;
  arrivedAt?: string | null;
  updatedAt: string;
}

interface Place {
  _id: string;
  user: string;
  name: string;
  emoji: string;
  lat: number;
  lng: number;
  radius: number;
}

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const PLACE_EMOJIS = ["🏠", "💼", "🏫", "🏋️", "🛒", "🍽️", "☕", "🏥", "⭐"];

const USER_LABELS: Record<string, string> = {
  tushig: "Түшиг",
  anujin: "Анужин",
};

const USER_COLORS: Record<string, { bg: string; light: string; text: string }> = {
  tushig: { bg: "bg-rose-400", light: "bg-rose-50", text: "text-rose-500" },
  anujin: { bg: "bg-violet-400", light: "bg-violet-50", text: "text-violet-500" },
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDist(km: number) {
  if (km < 1) return `${Math.round(km * 1000)} м`;
  return `${km.toFixed(1)} км`;
}

function formatSpeed(speedMs: number | null | undefined) {
  if (!speedMs || speedMs < 0.5) return null;
  const kmh = Math.round(speedMs * 3.6);
  if (kmh < 8) return { emoji: "🚶", label: `${kmh} км/ц` };
  if (kmh < 25) return { emoji: "🚴", label: `${kmh} км/ц` };
  return { emoji: "🚗", label: `${kmh} км/ц` };
}

function formatTimeAtPlace(arrivedAt: string) {
  const mins = differenceInMinutes(new Date(), new Date(arrivedAt));
  if (mins < 1) return "Дөнгөж ирлээ";
  if (mins < 60) return `${mins} мин болсон`;
  const hrs = differenceInHours(new Date(), new Date(arrivedAt));
  const rem = mins % 60;
  return rem > 0 ? `${hrs} цаг ${rem} мин` : `${hrs} цаг болсон`;
}

async function subscribeToPush(user: string) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  });
  await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user, subscription: sub.toJSON() }),
  });
}

export default function LocationShare({ user }: { user: string }) {
  const [sharing, setSharing] = useState(false);
  const [permDenied, setPermDenied] = useState(false);
  const [posting, setPosting] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [showAddPlace, setShowAddPlace] = useState(false);
  const [newPlaceName, setNewPlaceName] = useState("");
  const [newPlaceEmoji, setNewPlaceEmoji] = useState("🏠");
  const [savingPlace, setSavingPlace] = useState(false);
  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number } | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget>(null);
  const watchIdRef = useRef<number | null>(null);
  const hasStartedRef = useRef(false);

  const { data: locData, mutate: mutateLoc } = useSWR<LocationEntry[]>(
    "/api/location", fetcher, { refreshInterval: sharing ? 15000 : 45000 }
  );
  const { data: placesData, mutate: mutatePlaces } = useSWR<Place[]>(
    "/api/places", fetcher
  );

  const locations: LocationEntry[] = Array.isArray(locData) ? locData : [];
  const places: Place[] = Array.isArray(placesData) ? placesData : [];
  const myLoc = locations.find((l) => l.user === user);
  const partnerUser = user === "tushig" ? "anujin" : "tushig";
  const partnerLoc = locations.find((l) => l.user === partnerUser);
  const distance = myLoc && partnerLoc
    ? haversineKm(myLoc.lat, myLoc.lng, partnerLoc.lat, partnerLoc.lng)
    : null;
  const myPlaces = places.filter((p) => p.user === user);

  useEffect(() => {
    async function setup() {
      if (!("serviceWorker" in navigator)) return;
      await navigator.serviceWorker.register("/sw.js").catch(() => { });
      if (typeof Notification === "undefined") return;
      if (Notification.permission === "granted") {
        setPushEnabled(true);
        // Re-subscribe on every mount so MongoDB always has a fresh subscription
        await subscribeToPush(user);
      }
    }
    setup();
  }, [user]);

  const pushLocation = useCallback(
    async (lat: number, lng: number, accuracy: number, speed?: number | null) => {
      setPosting(true);
      setCurrentPos({ lat, lng });
      try {
        await fetch("/api/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user, lat, lng, accuracy, speed: speed ?? null }),
        });
        await mutateLoc();
      } finally {
        setPosting(false);
      }
    },
    [user, mutateLoc]
  );

  const startSharing = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pushLocation(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, pos.coords.speed);
        setSharing(true);
        setPermDenied(false);
        watchIdRef.current = navigator.geolocation.watchPosition(
          (p) => pushLocation(p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.coords.speed),
          () => { },
          { enableHighAccuracy: true, maximumAge: 15000 }
        );
      },
      () => setPermDenied(true),
      { enableHighAccuracy: true }
    );
  }, [pushLocation]);

  const stopSharing = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharing(false);
  }, []);

  useEffect(() => () => stopSharing(), [stopSharing]);

  useEffect(() => {
    if (!hasStartedRef.current) {
      hasStartedRef.current = true;
      startSharing();
    }
  }, [startSharing]);

  async function enablePush() {
    if (typeof Notification === "undefined") return;
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      await subscribeToPush(user);
      setPushEnabled(true);
    }
  }

  async function handleAddPlace() {
    if (!newPlaceName.trim()) return;
    const pos = currentPos ?? await new Promise<{ lat: number; lng: number }>((res, rej) =>
      navigator.geolocation.getCurrentPosition(
        (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }),
        rej,
        { enableHighAccuracy: true }
      )
    );
    setSavingPlace(true);
    try {
      await fetch("/api/places", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user, name: newPlaceName.trim(), emoji: newPlaceEmoji, lat: pos.lat, lng: pos.lng }),
      });
      await mutatePlaces();
      setNewPlaceName("");
      setNewPlaceEmoji("🏠");
      setShowAddPlace(false);
    } finally {
      setSavingPlace(false);
    }
  }

  async function handleDeletePlace(id: string) {
    await fetch("/api/places", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await mutatePlaces();
  }

  return (
    <div className="flex flex-col pb-32 bg-gray-50 min-h-screen">

      {/* ── MAP HERO ── */}
      <div className="relative w-full" style={{ height: "52vh", minHeight: 280 }}>
        <LocationMap
          locations={locations}
          places={places}
          currentUser={user}
          focusTarget={focusTarget}
        />

        {/* GPS status pill — top left */}
        <div className="absolute top-4 left-4 z-1000">
          {permDenied ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur-sm rounded-full shadow-md border border-red-100">
              <WifiOff size={11} className="text-red-400" />
              <span className="text-[11px] font-black text-red-400">Зөвшөөрөл байхгүй</span>
            </div>
          ) : sharing ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur-sm rounded-full shadow-md border border-green-100">
              <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
              <span className="text-[11px] font-black text-green-600">Хуваалцаж байна</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur-sm rounded-full shadow-md">
              <div className="w-1.5 h-1.5 bg-gray-300 rounded-full animate-pulse" />
              <span className="text-[11px] font-black text-gray-400">Холбогдож байна</span>
            </div>
          )}
        </div>

        {/* Focus buttons — top right */}
        <div className="absolute top-4 right-4 z-1000 flex flex-col gap-1.5">
          {myLoc && (
            <button
              onClick={() => setFocusTarget({ kind: "user", lat: myLoc.lat, lng: myLoc.lng })}
              className="px-3 py-1.5 rounded-2xl text-[11px] font-black bg-white/95 backdrop-blur-sm text-rose-500 shadow-md border border-rose-100 active:scale-95 transition-transform"
            >
              Та
            </button>
          )}
          {partnerLoc && (
            <button
              onClick={() => setFocusTarget({ kind: "user", lat: partnerLoc.lat, lng: partnerLoc.lng })}
              className="px-3 py-1.5 rounded-2xl text-[11px] font-black bg-white/95 backdrop-blur-sm text-violet-500 shadow-md border border-violet-100 active:scale-95 transition-transform"
            >
              {USER_LABELS[partnerUser]}
            </button>
          )}
          {(myLoc || partnerLoc) && (
            <button
              onClick={() => setFocusTarget({ kind: "fit" })}
              className="px-3 py-1.5 rounded-2xl text-[11px] font-black bg-white/95 backdrop-blur-sm text-gray-600 shadow-md border border-gray-100 active:scale-95 transition-transform"
            >
              Хоёулаа
            </button>
          )}
        </div>

        {/* Distance badge — bottom center */}
        {distance !== null && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-1000">
            <div className="flex items-center gap-2 px-5 py-2.5 bg-white/95 backdrop-blur-sm rounded-full shadow-lg border border-gray-100">
              <span className="text-sm font-black text-gray-800">{formatDist(distance)}</span>
              <span className="text-sm">
                {distance < 0.1 ? "💕" : distance < 1 ? "✨" : "🌍"}
              </span>
              <span className="text-xs font-bold text-gray-400">
                {distance < 0.1 ? "Хамт байна" : distance < 1 ? "Ойрхон" : "Холдсон"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ── CONTENT ── */}
      <div className="flex flex-col gap-4 px-4 pt-4">

        {/* User status cards */}
        <div className="grid grid-cols-2 gap-3">
          {(["tushig", "anujin"] as const).map((u) => {
            const loc = locations.find((l) => l.user === u);
            const isMe = u === user;
            const c = USER_COLORS[u];
            return (
              <motion.button
                key={u}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: u === "tushig" ? 0.05 : 0.1 }}
                onClick={() => loc && setFocusTarget({ kind: "user", lat: loc.lat, lng: loc.lng })}
                className="bg-white rounded-3xl p-4 text-left shadow-sm border border-gray-100 active:scale-95 transition-transform space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className={cn("w-11 h-11 rounded-full flex items-center justify-center text-white font-black text-lg", c.bg)}>
                    {u[0].toUpperCase()}
                  </div>
                  <div className={cn(
                    "w-2 h-2 rounded-full",
                    loc ? (isMe && sharing ? "bg-green-400 animate-pulse" : u === "tushig" ? "bg-rose-300" : "bg-violet-300") : "bg-gray-200"
                  )} />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <p className="font-black text-gray-800 text-sm">{USER_LABELS[u]}</p>
                    {isMe && <span className="text-[9px] font-bold text-gray-300 bg-gray-100 px-1.5 py-0.5 rounded-full">Та</span>}
                  </div>
                  {loc?.placeName ? (
                    <p className="text-xs font-bold text-gray-500 truncate">{loc.placeEmoji} {loc.placeName}</p>
                  ) : (
                    <p className="text-xs text-gray-300 font-medium">Байршил байхгүй</p>
                  )}
                  {loc?.arrivedAt && loc.placeName && (
                    <p className="text-[10px] text-gray-400 font-medium flex items-center gap-1">
                      <Clock size={9} />
                      {formatTimeAtPlace(loc.arrivedAt)}
                    </p>
                  )}
                  {loc && !loc.placeName && (
                    <p className="text-[10px] text-gray-300">
                      {formatDistanceToNow(new Date(loc.updatedAt), { addSuffix: true })}
                    </p>
                  )}
                  {(() => {
                    const spd = formatSpeed(loc?.speed);
                    return spd ? (
                      <p className="text-[10px] font-black text-gray-500 flex items-center gap-1 mt-0.5">
                        {spd.emoji} {spd.label}
                      </p>
                    ) : null;
                  })()}
                </div>
                {loc && (
                  <div className={cn("flex items-center gap-1 text-[10px] font-black", c.text)}>
                    <Navigation size={10} />
                    <span>Газрын зураг дээр харах</span>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Notification + Refresh */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="flex gap-3"
        >
          <button
            onClick={pushEnabled ? undefined : enablePush}
            className={cn(
              "flex-1 bg-white rounded-2xl py-3.5 flex items-center justify-center gap-2 text-sm font-bold shadow-sm border transition-colors",
              pushEnabled
                ? "border-violet-100 text-violet-500"
                : "border-gray-100 text-gray-400 active:bg-gray-50"
            )}
          >
            {pushEnabled ? <Bell size={16} /> : <BellOff size={16} />}
            {pushEnabled ? "Мэдэгдэл идэвхтэй" : "Мэдэгдэл асаах"}
          </button>
          <button
            onClick={() => mutateLoc()}
            disabled={posting}
            className="bg-white rounded-2xl px-4 py-3.5 flex items-center justify-center text-gray-400 shadow-sm border border-gray-100 active:bg-gray-50 transition-colors"
          >
            <RefreshCw size={17} className={posting ? "animate-spin" : ""} />
          </button>
        </motion.div>

        {/* My Places */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-black tracking-[0.15em] text-gray-400">МИНИЙ ГАЗРУУД</h3>
            <button
              onClick={() => setShowAddPlace(true)}
              className="flex items-center gap-1 text-xs font-black text-violet-500 active:opacity-70"
            >
              <Plus size={13} />
              Нэмэх
            </button>
          </div>

          {myPlaces.length === 0 ? (
            <button
              onClick={() => setShowAddPlace(true)}
              className="w-full bg-white rounded-3xl py-6 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-200 active:bg-gray-50 transition-colors"
            >
              <div className="w-12 h-12 rounded-2xl bg-violet-50 flex items-center justify-center">
                <Plus size={20} className="text-violet-400" />
              </div>
              <p className="text-sm font-bold text-gray-400">Газар нэмэх</p>
              <p className="text-xs text-gray-300">Гэр, ажил, сургууль гэх мэт</p>
            </button>
          ) : (
            <div className="space-y-2">
              {myPlaces.map((place) => (
                <div key={place._id} className="bg-white rounded-3xl px-4 py-3.5 flex items-center gap-4 shadow-sm border border-gray-100">
                  <div className="w-14 h-14 rounded-2xl bg-violet-50 border border-violet-100 flex items-center justify-center text-4xl shrink-0">
                    {place.emoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-gray-800">{place.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{place.radius}м радиус</p>
                  </div>
                  <button
                    onClick={() => handleDeletePlace(place._id)}
                    className="p-2 rounded-xl text-gray-200 hover:text-red-400 active:bg-red-50 transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <button
                onClick={() => setShowAddPlace(true)}
                className="w-full bg-white rounded-3xl py-3.5 flex items-center justify-center gap-2 text-sm font-bold text-violet-500 border border-violet-100 active:bg-violet-50 transition-colors"
              >
                <Plus size={15} />
                Газар нэмэх
              </button>
            </div>
          )}
        </motion.div>

        {/* History Report */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="bg-white rounded-3xl p-4 shadow-sm border border-gray-100"
        >
          <LocationReport currentUser={user} />
        </motion.div>

      </div>

      {/* ── ADD PLACE MODAL ── */}
      <AnimatePresence>
        {showAddPlace && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-100 bg-black/40 backdrop-blur-sm flex items-end justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setShowAddPlace(false)}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="bg-white rounded-[2.5rem] p-7 w-full max-w-md space-y-6 shadow-2xl"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black text-gray-800">Газар нэмэх</h3>
                <button
                  onClick={() => setShowAddPlace(false)}
                  className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 active:bg-gray-200"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-black tracking-widest text-gray-400">ДҮРС</p>
                <div className="flex flex-wrap gap-2">
                  {PLACE_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => setNewPlaceEmoji(emoji)}
                      className={cn(
                        "w-12 h-12 rounded-2xl text-2xl transition-all border-2",
                        newPlaceEmoji === emoji
                          ? "bg-violet-100 border-violet-300 scale-110 shadow-sm"
                          : "bg-gray-50 border-transparent active:bg-gray-100"
                      )}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-black tracking-widest text-gray-400">НЭРЛЭХ</p>
                <input
                  value={newPlaceName}
                  onChange={(e) => setNewPlaceName(e.target.value)}
                  placeholder="жиш: Гэр, Ажил, Сургууль"
                  className="w-full bg-gray-50 border-2 border-transparent focus:border-violet-200 rounded-2xl px-4 py-3 text-sm text-gray-700 placeholder:text-gray-300 outline-none transition-colors"
                  autoFocus
                />
              </div>

              <p className="text-xs text-gray-300 font-medium flex items-center gap-1.5">
                <MapPin size={11} />
                Одоогийн байршлыг ашиглана
              </p>

              <button
                onClick={handleAddPlace}
                disabled={savingPlace || !newPlaceName.trim()}
                className="w-full bg-linear-to-r from-violet-500 to-rose-500 text-white rounded-2xl py-4 font-black text-sm flex items-center justify-center gap-2 disabled:opacity-40 active:opacity-80 transition-opacity"
              >
                {savingPlace ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Check size={17} /> Хадгалах</>
                )}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
