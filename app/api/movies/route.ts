import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { Movie } from "@/models";

export async function GET() {
  try {
    await dbConnect();
    const movies = await Movie.find().sort({ createdAt: -1 });
    return NextResponse.json(movies);
  } catch {
    return NextResponse.json({ error: "Failed to fetch movies" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await dbConnect();
    const body = await request.json();
    const { action } = body;

    if (action === "add") {
      const movie = await Movie.create({
        title: body.title.trim(),
        addedBy: body.user || "tushig",
      });
      return NextResponse.json(movie, { status: 201 });
    }

    if (action === "rate") {
      const update: Record<string, number | null> = {};
      update[`ratings.${body.user}`] = body.rating;
      const movie = await Movie.findByIdAndUpdate(
        body.movieId,
        { $set: update },
        { new: true }
      );
      if (!movie) return NextResponse.json({ error: "Movie not found" }, { status: 404 });
      return NextResponse.json(movie);
    }

    if (action === "watch") {
      const movie = await Movie.findByIdAndUpdate(
        body.movieId,
        { watched: body.watched, watchedAt: body.watched ? new Date() : null },
        { new: true }
      );
      if (!movie) return NextResponse.json({ error: "Movie not found" }, { status: 404 });
      return NextResponse.json(movie);
    }

    if (action === "delete") {
      await Movie.findByIdAndDelete(body.movieId);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}
