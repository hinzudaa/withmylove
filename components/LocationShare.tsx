"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin, RefreshCw, WifiOff, Plus, X, Check,
  Clock, Trash2, Bell, BellOff,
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

function formatTimeAtPlace(arrivedAt: string) {
  const mins = differenceInMinutes(new Date(), new Date(arrivedAt));
  if (mins < 1) return "Дөнгөж ирлээ";
  if (mins < 60) return `${mins} минут болсон`;
  const hrs = differenceInHours(new Date(), new Date(arrivedAt));
  return `${hrs} цаг ${mins % 60} минут болсон`;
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
  const [showPlaces, setShowPlaces] = useState(false);
  const [showAddPlace, setShowAddPlace] = useState(false);
  const [newPlaceName, setNewPlaceName] = useState("");
  const [newPlaceEmoji, setNewPlaceEmoji] = useState("📍");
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

  // Register service worker
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => { });
    }
    if (typeof Notification !== "undefined" && Notification.permission === "granted") setPushEnabled(true);
  }, []);

  const pushLocation = useCallback(
    async (lat: number, lng: number, accuracy: number) => {
      setPosting(true);
      setCurrentPos({ lat, lng });
      try {
        await fetch("/api/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user, lat, lng, accuracy }),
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
        pushLocation(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        setSharing(true);
        setPermDenied(false);
        watchIdRef.current = navigator.geolocation.watchPosition(
          (p) => pushLocation(p.coords.latitude, p.coords.longitude, p.coords.accuracy),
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

  // Auto-start on mount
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
      setNewPlaceEmoji("📍");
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

  const myPlaces = places.filter((p) => p.user === user);

  return (
    <div className="flex flex-col gap-6 py-10 pb-36 max-w-lg mx-auto">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-violet-50 rounded-full border border-violet-100">
          <MapPin size={14} className="text-violet-400" />
          <span className="text-[10px] font-black tracking-[0.2em] text-violet-400">Байршил</span>
        </div>
        <h1 className="text-5xl font-black tracking-tighter text-gray-800">Хаана байна</h1>
      </motion.div>

      {/* Distance / current place card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
        className="glass-card rounded-[3rem] p-8 text-center space-y-2"
      >
        {myLoc?.placeName ? (
          <>
            <p className="text-[10px] font-black tracking-[0.2em] text-gray-400">ОДОО БАЙГАА ГАЗАР</p>
            <p className="text-5xl">{myLoc.placeEmoji}</p>
            <p className="text-2xl font-black tracking-tighter text-gradient">{myLoc.placeName}</p>
            {myLoc.arrivedAt && (
              <div className="flex items-center justify-center gap-1.5 text-sm font-bold text-gray-400">
                <Clock size={13} />
                {formatTimeAtPlace(myLoc.arrivedAt)}
              </div>
            )}
          </>
        ) : distance !== null ? (
          <>
            <p className="text-[10px] font-black tracking-[0.2em] text-gray-400">ТАНЫ ХООРОНДЫН ЗАЙ</p>
            <p className="text-5xl font-black tracking-tighter text-gradient">{formatDist(distance)}</p>
            <p className="text-sm font-bold text-gray-400">
              {distance < 0.1 ? "Хамт байна 💕" : distance < 1 ? "Ойрхон байна ✨" : "Холдсон байна 🌍"}
            </p>
          </>
        ) : (
          <div className="space-y-2 py-2">
            <div className="text-5xl">📍</div>
            <p className="font-bold text-gray-400 text-sm">
              {myLoc ? `${USER_LABELS[partnerUser]}-ийн байршил тодорхойгүй` : "Байршлаа хуваалцаж эхэл"}
            </p>
          </div>
        )}
      </motion.div>

      {/* Map */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="glass-card rounded-[2.5rem] overflow-hidden relative"
        style={{ height: 460 }}
      >
        <LocationMap locations={locations} places={places} currentUser={user} focusTarget={focusTarget} />
        {/* Map overlay navigation buttons */}
        <div className="absolute top-3 right-3 z-1000 flex flex-col gap-1.5">
          {myLoc && (
            <button
              onClick={() => setFocusTarget({ kind: "user", lat: myLoc.lat, lng: myLoc.lng })}
              className="px-3 py-1.5 rounded-2xl text-[11px] font-black bg-white/85 backdrop-blur-sm text-rose-500 shadow-md border border-rose-100 hover:bg-white transition-colors"
            >
              Та
            </button>
          )}
          {partnerLoc && (
            <button
              onClick={() => setFocusTarget({ kind: "user", lat: partnerLoc.lat, lng: partnerLoc.lng })}
              className="px-3 py-1.5 rounded-2xl text-[11px] font-black bg-white/85 backdrop-blur-sm text-violet-500 shadow-md border border-violet-100 hover:bg-white transition-colors"
            >
              {USER_LABELS[partnerUser]}
            </button>
          )}
          {(myLoc || partnerLoc) && (
            <button
              onClick={() => setFocusTarget({ kind: "fit" })}
              className="px-3 py-1.5 rounded-2xl text-[11px] font-black bg-white/85 backdrop-blur-sm text-gray-500 shadow-md border border-gray-100 hover:bg-white transition-colors"
            >
              Хоёулаа
            </button>
          )}
        </div>
      </motion.div>

      {/* User status pills */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="grid grid-cols-2 gap-3"
      >
        {(["tushig", "anujin"] as const).map((u) => {
          const loc = locations.find((l) => l.user === u);
          const isMe = u === user;
          return (
            <div key={u} className="glass-card rounded-[2rem] p-4 space-y-1.5">
              <div className="flex items-center gap-2">
                <div className={cn(
                  "w-2.5 h-2.5 rounded-full",
                  loc ? (isMe && sharing ? "bg-green-400 animate-pulse" : u === "tushig" ? "bg-rose-400" : "bg-violet-400") : "bg-gray-200"
                )} />
                <p className="text-xs font-black text-gray-700">{USER_LABELS[u]}</p>
                {isMe && <span className="text-[9px] font-bold text-gray-400 ml-auto">Та</span>}
              </div>
              {loc?.placeName ? (
                <p className="text-xs font-bold text-gray-600">{loc.placeEmoji} {loc.placeName}</p>
              ) : null}
              {loc ? (
                <p className="text-[10px] text-gray-400 font-medium">
                  {formatDistanceToNow(new Date(loc.updatedAt), { addSuffix: true })}
                </p>
              ) : (
                <p className="text-[10px] text-gray-300">Байршил байхгүй</p>
              )}
            </div>
          );
        })}
      </motion.div>

      {/* Action buttons */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
        className="flex gap-3"
      >
        <div className="flex-1 glass-card rounded-3xl py-4 flex items-center justify-center gap-2 text-sm font-bold">
          {permDenied ? (
            <>
              <WifiOff size={16} className="text-gray-400" />
              <span className="text-gray-400">Байршлын зөвшөөрөл олгоно уу</span>
            </>
          ) : sharing ? (
            <>
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
              <span className="text-green-600">Байршлаа хуваалцаж байна</span>
            </>
          ) : (
            <>
              <div className="w-2 h-2 bg-gray-300 rounded-full animate-pulse" />
              <span className="text-gray-400">Холбогдож байна...</span>
            </>
          )}
        </div>

        {/* Push toggle */}
        <button
          onClick={pushEnabled ? undefined : enablePush}
          className={cn(
            "glass-button rounded-[1.5rem] px-4 py-4 flex items-center justify-center transition-colors",
            pushEnabled ? "text-violet-400" : "text-gray-400 hover:bg-white/80"
          )}
          title={pushEnabled ? "Мэдэгдэл идэвхтэй" : "Мэдэгдэл асаах"}
        >
          {pushEnabled ? <Bell size={18} /> : <BellOff size={18} />}
        </button>

        <button
          onClick={() => mutateLoc()}
          disabled={posting}
          className="glass-button rounded-[1.5rem] px-4 py-4 flex items-center justify-center text-gray-500 hover:bg-white/80 transition-colors"
        >
          <RefreshCw size={18} className={posting ? "animate-spin" : ""} />
        </button>
      </motion.div>

      {/* My Places */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin size={14} className="text-violet-300" />
            <h3 className="text-[10px] font-black tracking-[0.2em] text-violet-400">МИНИЙ ГАЗРУУД</h3>
          </div>
          <button
            onClick={() => setShowPlaces((v) => !v)}
            className="text-[10px] font-black text-gray-400 hover:text-gray-600 transition-colors"
          >
            {showPlaces ? "Хаах" : `Харах (${myPlaces.length})`}
          </button>
        </div>

        <AnimatePresence>
          {showPlaces && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2 overflow-hidden"
            >
              {myPlaces.map((place) => (
                <div key={place._id} className="glass-card rounded-4xl px-4 py-3 flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-violet-50 border border-violet-100 flex items-center justify-center text-4xl shrink-0 shadow-sm">
                    {place.emoji}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-gray-800 text-sm">{place.name}</p>
                    <p className="text-[10px] text-gray-400">{place.radius}м радиус</p>
                  </div>
                  <button
                    onClick={() => handleDeletePlace(place._id)}
                    className="p-1.5 rounded-xl hover:bg-red-50 text-gray-300 hover:text-red-400 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}

              <button
                onClick={() => setShowAddPlace(true)}
                className="w-full glass-button rounded-[1.5rem] py-3 flex items-center justify-center gap-2 text-sm font-bold text-violet-500 hover:bg-violet-50 transition-colors border-violet-100"
              >
                <Plus size={16} />
                Газар нэмэх
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Partner places preview */}
      {places.filter((p) => p.user === partnerUser).length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="space-y-2"
        >
          <div className="flex items-center gap-2">
            <MapPin size={14} className="text-rose-300" />
            <h3 className="text-[10px] font-black tracking-[0.2em] text-rose-400">
              {USER_LABELS[partnerUser].toUpperCase()}-ИЙН ГАЗРУУД
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {places.filter((p) => p.user === partnerUser).map((place) => (
              <span key={place._id} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 rounded-full text-xs font-bold text-rose-600 border border-rose-100">
                {place.emoji} {place.name}
              </span>
            ))}
          </div>
        </motion.div>
      )}

      {/* Report */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
      >
        <LocationReport currentUser={user} />
      </motion.div>

      {/* Add Place Modal */}
      <AnimatePresence>
        {showAddPlace && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/30 backdrop-blur-sm flex items-end justify-center p-4"
            onClick={(e) => e.target === e.currentTarget && setShowAddPlace(false)}
          >
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="glass-card rounded-[3rem] p-8 w-full max-w-md space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-2xl font-black tracking-tighter text-gray-800">Газар нэмэх</h3>
                <button onClick={() => setShowAddPlace(false)} className="p-2 rounded-xl hover:bg-gray-100 text-gray-400">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-black tracking-widest text-gray-400">ДҮРС</p>
                <div className="flex flex-wrap gap-2">
                  {PLACE_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => setNewPlaceEmoji(emoji)}
                      className={cn(
                        "w-11 h-11 rounded-2xl text-xl transition-all border-2",
                        newPlaceEmoji === emoji
                          ? "bg-violet-100 border-violet-300 scale-110"
                          : "bg-white/60 border-transparent hover:border-violet-200"
                      )}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-black tracking-widest text-gray-400">НЭРЛЭХ</p>
                <input
                  value={newPlaceName}
                  onChange={(e) => setNewPlaceName(e.target.value)}
                  placeholder="жиш: Гэр, Ажил, Сургууль"
                  className="w-full bg-white/60 border-2 border-transparent focus:border-violet-200 rounded-2xl px-4 py-3 text-sm text-gray-700 placeholder:text-gray-300 outline-none transition-colors"
                />
              </div>

              <p className="text-xs text-gray-400 font-medium -mt-2">
                📍 Одоогийн байршлыг ашиглана
              </p>

              <button
                onClick={handleAddPlace}
                disabled={savingPlace || !newPlaceName.trim()}
                className="w-full btn-primary py-4 flex items-center justify-center gap-2"
              >
                {savingPlace ? (
                  <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Check size={18} /> Хадгалах</>
                )}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
