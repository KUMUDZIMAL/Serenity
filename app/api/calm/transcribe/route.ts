import { NextResponse } from "next/server";
import { transcribeAudioRequest } from "@/lib/transcribe";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  return transcribeAudioRequest(req, "grounding.webm");
}
