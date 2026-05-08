import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { Location, Place, LocationHistory } from "@/models";
import { differenceInMinutes } from "date-fns";

function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function GET() {
  try {
    await dbConnect();
    const locations = await Location.find({ user: { $in: ["tushig", "anujin"] } });
    return NextResponse.json(locations);
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await dbConnect();
    const { user, lat, lng, accuracy, speed } = await request.json();
    if (!user || lat == null || lng == null) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    // Match against user's saved places
    const places = await Place.find({ user });
    let matchedPlace: { name: string; emoji: string; lat: number; lng: number } | null = null;
    for (const place of places) {
      if (distanceMeters(lat, lng, place.lat, place.lng) <= place.radius) {
        matchedPlace = { name: place.name, emoji: place.emoji, lat: place.lat, lng: place.lng };
        break;
      }
    }

    const prev = await Location.findOne({ user });
    const wasAtPlace = prev?.placeName ?? null;
    const now = new Date();

    // ── History tracking ───────────────────────────────────────────────
    const placeChanged = matchedPlace?.name !== wasAtPlace;
    if (placeChanged) {
      // Close previous open history entry
      if (wasAtPlace) {
        const open = await LocationHistory.findOne({ user, placeName: wasAtPlace, leftAt: null })
          .sort({ arrivedAt: -1 });
        if (open) {
          const mins = differenceInMinutes(now, new Date(open.arrivedAt));
          await LocationHistory.findByIdAndUpdate(open._id, {
            leftAt: now,
            durationMinutes: mins,
          });
        }
      }
      // Open new history entry
      if (matchedPlace) {
        await LocationHistory.create({
          user,
          placeName: matchedPlace.name,
          placeEmoji: matchedPlace.emoji,
          lat: matchedPlace.lat,
          lng: matchedPlace.lng,
          arrivedAt: now,
        });
      }
    }

    // ── Update current location ────────────────────────────────────────
    const arrivedAt = matchedPlace
      ? matchedPlace.name === wasAtPlace ? (prev?.arrivedAt ?? now) : now
      : null;

    const updated = await Location.findOneAndUpdate(
      { user },
      { lat, lng, accuracy, speed: speed ?? null, placeName: matchedPlace?.name ?? null, placeEmoji: matchedPlace?.emoji ?? null, arrivedAt },
      { upsert: true, new: true }
    );

    // ── Push notification on arrival ───────────────────────────────────
    if (matchedPlace && placeChanged) {
      const partner = user === "tushig" ? "anujin" : "tushig";
      const senderName = user === "tushig" ? "Түшиг" : "Анужин";
      try {
        await fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/push/notify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            toUser: partner,
            title: `${matchedPlace.emoji} ${senderName} ирлээ`,
            body: `${senderName} ${matchedPlace.name}-д ирлээ`,
          }),
        });
      } catch { /* non-critical */ }
    }

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
