import mongoose from "mongoose";
import ExtensionSetting from "@/models/ExtensionSetting";

export function todayKey(now = new Date()): string {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function startOfToday(now = new Date()): Date {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date;
}

export async function getOrCreateSettings(userId: string) {
  const existing = await ExtensionSetting.findOne({ userId });
  if (existing) return existing;
  return ExtensionSetting.create({ userId: new mongoose.Types.ObjectId(userId) });
}
