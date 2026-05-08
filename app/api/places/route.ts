import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { Place } from "@/models";

export async function GET(request: Request) {
  try {
    await dbConnect();
    const { searchParams } = new URL(request.url);
    const user = searchParams.get("user");
    const places = user
      ? await Place.find({ user })
      : await Place.find({ user: { $in: ["tushig", "anujin"] } });
    return NextResponse.json(places);
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await dbConnect();
    const body = await request.json();
    const place = await Place.create(body);
    return NextResponse.json(place, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    await dbConnect();
    const { id } = await request.json();
    await Place.findByIdAndDelete(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
