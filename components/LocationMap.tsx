"use client";

import { useEffect, useRef } from "react";

interface LocationEntry {
  user: string;
  lat: number;
  lng: number;
  speed?: number | null;
  placeName?: string | null;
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

export type FocusTarget =
  | { kind: "user"; lat: number; lng: number }
  | { kind: "fit" }
  | null;

interface Props {
  locations: LocationEntry[];
  places?: Place[];
  currentUser: string;
  focusTarget?: FocusTarget;
}

const USER_COLORS: Record<string, { bg: string; border: string }> = {
  tushig: { bg: "#fb7185", border: "#e11d48" },
  anujin: { bg: "#a78bfa", border: "#7c3aed" },
};

const USER_NAMES: Record<string, string> = {
  tushig: "Тушиг",
  anujin: "Анужин",
};

function speedLabel(speedMs: number | null | undefined): string {
  if (!speedMs || speedMs < 0.5) return "";
  const kmh = Math.round(speedMs * 3.6);
  if (kmh < 8) return `🚶 ${kmh} км/ц`;
  if (kmh < 25) return `🚴 ${kmh} км/ц`;
  return `🚗 ${kmh} км/ц`;
}

function makeUserIcon(
  user: string,
  isMe: boolean,
  speed: number | null | undefined,
  L: typeof import("leaflet")
) {
  const c = USER_COLORS[user] ?? { bg: "#94a3b8", border: "#475569" };
  const name = USER_NAMES[user] ?? user;
  const spd = speedLabel(speed);
  return L.divIcon({
    className: "",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
        <div style="
          width:52px;height:52px;border-radius:50%;
          background:${c.bg};border:4px solid ${c.border};
          display:flex;align-items:center;justify-content:center;
          color:#fff;font-weight:900;font-size:22px;
          box-shadow:0 6px 20px rgba(0,0,0,0.25);font-family:sans-serif;
        ">${user[0].toUpperCase()}</div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
          <div style="
            background:rgba(0,0,0,0.65);color:#fff;
            font-size:11px;font-weight:800;font-family:sans-serif;
            padding:2px 8px;border-radius:20px;white-space:nowrap;
            backdrop-filter:blur(4px);
          ">${isMe ? "Та" : name}</div>
          ${spd ? `<div style="
            background:rgba(255,255,255,0.92);color:#374151;
            font-size:10px;font-weight:800;font-family:sans-serif;
            padding:2px 7px;border-radius:20px;white-space:nowrap;
            box-shadow:0 1px 4px rgba(0,0,0,0.12);
          ">${spd}</div>` : ""}
        </div>
      </div>`,
    iconSize: [52, spd ? 90 : 72],
    iconAnchor: [26, spd ? 70 : 52],
    popupAnchor: [0, spd ? -74 : -56],
  });
}

function makePlaceIcon(emoji: string, name: string, L: typeof import("leaflet")) {
  return L.divIcon({
    className: "",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;gap:3px;">
        <div style="
          width:40px;height:40px;border-radius:50%;
          background:#fff;border:2.5px solid #e2e8f0;
          display:flex;align-items:center;justify-content:center;
          font-size:20px;box-shadow:0 3px 10px rgba(0,0,0,0.15);
        ">${emoji}</div>
        <div style="
          background:rgba(255,255,255,0.9);color:#374151;
          font-size:10px;font-weight:800;font-family:sans-serif;
          padding:2px 7px;border-radius:20px;white-space:nowrap;
          box-shadow:0 1px 4px rgba(0,0,0,0.1);border:1px solid #e5e7eb;
        ">${name}</div>
      </div>`,
    iconSize: [40, 62],
    iconAnchor: [20, 40],
    popupAnchor: [0, -44],
  });
}

export default function LocationMap({ locations, places = [], currentUser, focusTarget }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markersGroupRef = useRef<import("leaflet").FeatureGroup | null>(null);
  const userMarkersRef = useRef<Record<string, import("leaflet").Marker>>({});
  const placeLayersRef = useRef<import("leaflet").Layer[]>([]);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const hasFittedRef = useRef(false);

  // ── Init map once ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;

    async function init() {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      leafletRef.current = L;

      if (!mapRef.current) {
        const map = L.map(containerRef.current!, {
          zoomControl: false,
          attributionControl: false,
        });
        mapRef.current = map;
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);
        L.control.zoom({ position: "bottomright" }).addTo(map);
        L.control.attribution({ position: "bottomleft", prefix: "" }).addTo(map);
        markersGroupRef.current = L.featureGroup().addTo(map);
        map.setView([47.9077, 106.8832], 13);
      }
    }

    init();
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      userMarkersRef.current = {};
      placeLayersRef.current = [];
      leafletRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  // ── Update place markers when places change ────────────────────────────
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = markersGroupRef.current;
    if (!L || !map || !group) return;

    placeLayersRef.current.forEach((l) => {
      group.removeLayer(l);
      map.removeLayer(l);
    });
    placeLayersRef.current = [];

    for (const place of places) {
      const marker = L.marker([place.lat, place.lng], {
        icon: makePlaceIcon(place.emoji, place.name, L),
      }).addTo(map);
      marker.bindPopup(
        `<div style="font-family:sans-serif;text-align:center;">
          <div style="font-size:24px">${place.emoji}</div>
          <strong>${place.name}</strong>
        </div>`,
        { closeButton: false, offset: [0, -10] }
      );
      const circle = L.circle([place.lat, place.lng], {
        radius: place.radius,
        color: place.user === "tushig" ? "#fb7185" : "#a78bfa",
        fillColor: place.user === "tushig" ? "#fb7185" : "#a78bfa",
        fillOpacity: 0.08,
        weight: 1.5,
        dashArray: "5 5",
      }).addTo(map);
      group.addLayer(marker);
      placeLayersRef.current.push(marker, circle);
    }
  }, [places]);

  // ── Update user markers in place — no map re-init, no flicker ─────────
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = markersGroupRef.current;
    if (!L || !map || !group) return;

    for (const loc of locations) {
      const isMe = loc.user === currentUser;
      const existing = userMarkersRef.current[loc.user];

      if (existing) {
        existing.setLatLng([loc.lat, loc.lng]);
        existing.setIcon(makeUserIcon(loc.user, isMe, loc.speed, L));
      } else {
        const marker = L.marker([loc.lat, loc.lng], {
          icon: makeUserIcon(loc.user, isMe, loc.speed, L),
          zIndexOffset: isMe ? 1000 : 500,
        }).addTo(map);
        group.addLayer(marker);
        userMarkersRef.current[loc.user] = marker;
      }

      const placeInfo = loc.placeName
        ? `<div style="color:#6b7280;font-size:12px;margin-top:2px;">${loc.placeName}</div>`
        : "";
      userMarkersRef.current[loc.user].bindPopup(
        `<div style="font-family:sans-serif;text-align:center;padding:4px 8px;">
          <strong>${isMe ? "Та" : (USER_NAMES[loc.user] ?? loc.user)}</strong>
          ${placeInfo}
        </div>`,
        { closeButton: false, offset: [0, -16] }
      );
    }

    if (!hasFittedRef.current && locations.length > 0) {
      const bounds = group.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(0.4));
        hasFittedRef.current = true;
      }
    }
  }, [locations, currentUser]);

  // ── Handle focus target ────────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;

    if (focusTarget.kind === "user") {
      map.flyTo([focusTarget.lat, focusTarget.lng], 17, { duration: 1.2 });
    } else if (focusTarget.kind === "fit") {
      const group = markersGroupRef.current;
      if (group) {
        const bounds = group.getBounds();
        if (bounds.isValid()) map.flyToBounds(bounds.pad(0.4), { duration: 1.2 });
      }
    }
  }, [focusTarget]);

  return <div ref={containerRef} className="w-full h-full" />;
}
