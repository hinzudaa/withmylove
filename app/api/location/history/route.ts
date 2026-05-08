import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { LocationHistory } from "@/models";
import { subDays } from "date-fns";

export async function GET(request: Request) {
  try {
    await dbConnect();
    const { searchParams } = new URL(request.url);
    const days = parseInt(searchParams.get("days") ?? "7");
    const since = subDays(new Date(), days);

    const history = await LocationHistory.find({
      user: { $in: ["tushig", "anujin"] },
      arrivedAt: { $gte: since },
    }).sort({ arrivedAt: -1 }).limit(200);

    return NextResponse.json(history);
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
