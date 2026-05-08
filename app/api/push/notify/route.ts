import { NextResponse } from "next/server";
import webpush from "web-push";
import dbConnect from "@/lib/mongodb";
import { PushSub } from "@/models";

export async function POST(request: Request) {
  try {
    webpush.setVapidDetails(
      process.env.VAPID_EMAIL!,
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!
    );
    await dbConnect();
    const { toUser, title, body, icon } = await request.json();
    const record = await PushSub.findOne({ user: toUser });
    if (!record) return NextResponse.json({ ok: false, reason: "no subscription" });

    await webpush.sendNotification(
      record.subscription,
      JSON.stringify({ title, body, icon: icon ?? "/icon-192.png" })
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("push error", err);
    return NextResponse.json({ error: "Failed to send" }, { status: 500 });
  }
}
