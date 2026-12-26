import mongoose from "mongoose";
import MemoryChunk, { MemorySource } from "@/models/MemoryChunk";

export interface MemoryInput {
  source: MemorySource;
  text: string;
  date?: Date;
  mood?: string;
  tags?: string[];
}

export interface MemoryResult {
  source: MemorySource;
  text: string;
  date: string;
  mood?: string;
  tags: string[];
}

export async function ingestMemory(userId: string, input: MemoryInput): Promise<void> {
  const text = input.text.trim().slice(0, 4000);
  if (!text) return;
  await MemoryChunk.create({
    userId: new mongoose.Types.ObjectId(userId),
    source: input.source,
    text,
    date: input.date ?? new Date(),
    mood: input.mood,
    tags: input.tags ?? [],
  });
}

export async function retrieveMemory(
  userId: string,
  query: string,
  limit = 4,
  sources?: MemorySource[]
): Promise<MemoryResult[]> {
  const filter: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
  };
  if (sources?.length) filter.source = { $in: sources };

  const cleanQuery = query.trim().slice(0, 120);
  if (cleanQuery) {
    try {
      const scored = await MemoryChunk.find(
        { ...filter, $text: { $search: cleanQuery } },
        { score: { $meta: "textScore" } }
      )
        .sort({ score: { $meta: "textScore" }, date: -1 })
        .limit(limit)
        .lean();
      if (scored.length > 0) {
        return scored.map((row) => ({
          source: row.source,
          text: row.text,
          date: new Date(row.date).toISOString().slice(0, 10),
          mood: row.mood,
          tags: row.tags ?? [],
        }));
      }
    } catch {
      /* text index may not exist yet; fall back to recency */
    }
  }

  const rows = await MemoryChunk.find(filter).sort({ date: -1 }).limit(limit).lean();
  return rows.map((row) => ({
    source: row.source,
    text: row.text,
    date: new Date(row.date).toISOString().slice(0, 10),
    mood: row.mood,
    tags: row.tags ?? [],
  }));
}
