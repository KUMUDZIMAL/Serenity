import { Schema, model, Document, models } from "mongoose";

export type MemorySource = "journal" | "plan" | "nudge" | "insight";

export interface IMemoryChunk extends Document {
  userId: Schema.Types.ObjectId;
  source: MemorySource;
  text: string;
  date: Date;
  mood?: string;
  tags: string[];
  embedding?: number[];
}

const memoryChunkSchema = new Schema<IMemoryChunk>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    source: {
      type: String,
      enum: ["journal", "plan", "nudge", "insight"],
      required: true,
    },
    text: { type: String, required: true },
    date: { type: Date, default: Date.now },
    mood: { type: String },
    tags: { type: [String], default: [] },
    embedding: { type: [Number] },
  },
  { timestamps: true }
);

memoryChunkSchema.index({ userId: 1, date: -1 });
memoryChunkSchema.index({ text: "text" }, { default_language: "none", name: "memory_text" });

const MemoryChunk =
  models.MemoryChunk || model<IMemoryChunk>("MemoryChunk", memoryChunkSchema);

export default MemoryChunk;
