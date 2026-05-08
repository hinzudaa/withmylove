import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { PeriodCycle } from "@/models";

export async function GET() {
  try {
    await dbConnect();
    const cycles = await PeriodCycle.find({ user: "tushig" }).sort({ startDate: -1 }).limit(24);
    return NextResponse.json(cycles);
  } catch {
    return NextResponse.json({ error: "Failed to fetch cycles" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await dbConnect();
    const body = await request.json();
    const { action } = body;

    if (action === "start") {
      // Check if there's already an active period
      const active = await PeriodCycle.findOne({ user: "tushig", endDate: null });
      if (active) {
        return NextResponse.json({ error: "Already have an active period" }, { status: 400 });
      }
      const cycle = await PeriodCycle.create({
        user: "tushig",
        startDate: body.startDate ? new Date(body.startDate) : new Date(),
        flow: body.flow || "medium",
      });
      return NextResponse.json(cycle, { status: 201 });
    }

    if (action === "end") {
      const cycle = await PeriodCycle.findOneAndUpdate(
        { _id: body.cycleId, user: "tushig" },
        { endDate: body.endDate ? new Date(body.endDate) : new Date() },
        { returnDocument: "after" }
      );
      if (!cycle) return NextResponse.json({ error: "Cycle not found" }, { status: 404 });
      return NextResponse.json(cycle);
    }

    if (action === "symptoms") {
      // Find the most recent cycle to attach symptoms to
      const cycle = await PeriodCycle.findOne({ user: "tushig" }).sort({ startDate: -1 });
      if (!cycle) return NextResponse.json({ error: "No cycle found" }, { status: 404 });

      const targetDate = body.date ? new Date(body.date) : new Date();
      targetDate.setHours(0, 0, 0, 0);

      // Replace symptoms for this date if they exist
      const kept = cycle.symptoms.filter((s: { date: Date; types: string[] }) => {
        const d = new Date(s.date);
        d.setHours(0, 0, 0, 0);
        return d.getTime() !== targetDate.getTime();
      });
      cycle.symptoms.splice(0, cycle.symptoms.length, ...kept);

      if ((body.symptoms && body.symptoms.length > 0) || body.note?.trim() || body.flow) {
        cycle.symptoms.push({
          date: targetDate,
          types: body.symptoms || [],
          ...(body.note?.trim() && { note: body.note.trim() }),
          ...(body.flow && { flow: body.flow }),
        });
      }

      await cycle.save();
      return NextResponse.json(cycle);
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 });
  }
}
