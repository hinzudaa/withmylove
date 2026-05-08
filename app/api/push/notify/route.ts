import { NextResponse } from "next/server";
import { sendPush } from "@/lib/push";

export async function POST(request: Request) {
  try {
    const { toUser, title, body } = await request.json();
    await sendPush(toUser, title, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("push error", err);
    return NextResponse.json({ error: "Failed to send" }, { status: 500 });
  }
}
