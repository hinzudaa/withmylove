import webpush from "web-push";
import dbConnect from "./mongodb";
import { PushSub } from "@/models";

export async function sendPush(toUser: string, title: string, body: string) {
  try {
    webpush.setVapidDetails(
      process.env.VAPID_EMAIL!,
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!
    );
    await dbConnect();
    const record = await PushSub.findOne({ user: toUser });
    if (!record) {
      console.log(`[push] no subscription for user: ${toUser}`);
      return;
    }
    await webpush.sendNotification(
      record.subscription,
      JSON.stringify({ title, body, icon: "/icon-192.png" })
    );
    console.log(`[push] sent to ${toUser}: ${title}`);
  } catch (err) {
    console.error(`[push] failed for ${toUser}:`, err);
  }
}
