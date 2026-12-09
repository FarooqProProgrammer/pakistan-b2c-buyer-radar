import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { alertConfigs } from "@/db/schema";
import { dispatchLeadAlerts } from "@/alerts/dispatcher";

export async function POST() {
  const db = getDb();
  const configs = db.select().from(alertConfigs).all();

  if (configs.length === 0) {
    return NextResponse.json(
      { error: "No alert configurations found" },
      { status: 400 }
    );
  }

  const result = await dispatchLeadAlerts({
    lead: {
      id: 0,
      intentScore: 95,
      extractedProduct: "Test Product (Mechanical Keyboard)",
      extractedCity: "Lahore",
      budgetPkr: 15000,
      intentReason: "Test alert from Pakistan B2C Buyer Radar",
      suggestedReply: "Assalam-o-Alaikum! This is a test buyer-intent alert.",
      source: "reddit",
      url: "https://reddit.com/r/pakistan",
      title: "Test Lead: Need mechanical keyboard in Lahore",
    },
    configs,
  });

  return NextResponse.json(result);
}
