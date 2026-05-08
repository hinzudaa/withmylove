"use client";

import { useEffect, useRef } from "react";

interface LocationEntry {
  user: string;
  lat: number;
  lng: number;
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
  anujin: "Ануужин",
};

function makeUserIcon(user: string, isMe: boolean, L: typeof import("leaflet")) {
  const c = USER_COLORS[user] ?? { bg: "#94a3b8", border: "#475569" };
  const name = USER_NAMES[user] ?? user;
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
          ${isMe ? "ring:4px solid white;" : ""}
        ">${user[0].toUpperCase()}</div>
        <div style="
          background:rgba(0,0,0,0.65);color:#fff;
          font-size:11px;font-weight:800;font-family:sans-serif;
          padding:2px 8px;border-radius:20px;white-space:nowrap;
          backdrop-filter:blur(4px);
        ">${isMe ? "Та" : name}</div>
      </div>`,
    iconSize: [52, 72],
    iconAnchor: [26, 52],
    popupAnchor: [0, -56],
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

  // Initialize map
  useEffect(() => {
    if (!containerRef.current) return;

    async function init() {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");

      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }

      const map = L.map(containerRef.current!, {
        zoomControl: false,
        attributionControl: false,
      });
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);

      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.control.attribution({ position: "bottomleft", prefix: "" }).addTo(map);

      const group = L.featureGroup().addTo(map);
      markersGroupRef.current = group;

      // Place markers + radius circles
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
        L.circle([place.lat, place.lng], {
          radius: place.radius,
          color: place.user === "tushig" ? "#fb7185" : "#a78bfa",
          fillColor: place.user === "tushig" ? "#fb7185" : "#a78bfa",
          fillOpacity: 0.08,
          weight: 1.5,
          dashArray: "5 5",
        }).addTo(map);
        group.addLayer(marker);
      }

      // User markers
      for (const loc of locations) {
        const isMe = loc.user === currentUser;
        const marker = L.marker([loc.lat, loc.lng], {
          icon: makeUserIcon(loc.user, isMe, L),
          zIndexOffset: isMe ? 1000 : 500,
        }).addTo(map);
        const placeInfo = loc.placeName
          ? `<div style="color:#6b7280;font-size:12px;margin-top:2px;">${loc.placeName}</div>`
          : "";
        marker.bindPopup(
          `<div style="font-family:sans-serif;text-align:center;padding:4px 8px;">
            <strong>${isMe ? "Та" : (USER_NAMES[loc.user] ?? loc.user)}</strong>
            ${placeInfo}
          </div>`,
          { closeButton: false, offset: [0, -16] }
        );
        group.addLayer(marker);
      }

      // Initial view
      const allBounds = group.getBounds();
      if (locations.length === 0 && places.length === 0) {
        map.setView([47.9077, 106.8832], 13);
      } else if (allBounds.isValid()) {
        map.fitBounds(allBounds.pad(0.4));
      }
    }

    init();
    return () => { mapRef.current?.remove(); mapRef.current = null; };
  }, [locations, places, currentUser]);

  // Handle focus target changes without re-initializing the map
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
