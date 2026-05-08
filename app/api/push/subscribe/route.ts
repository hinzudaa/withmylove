import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { PushSub } from "@/models";

export async function POST(request: Request) {
  try {
    await dbConnect();
    const { user, subscription } = await request.json();
    await PushSub.findOneAndUpdate(
      { user },
      { subscription },
      { upsert: true, returnDocument: "after" }
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
