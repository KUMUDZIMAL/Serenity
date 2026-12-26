import { Schema, model, Document, models } from "mongoose";

interface IJournalEntry extends Document {
  userId: Schema.Types.ObjectId;
  username: string;
  transcript: string;
  language: string;
  durationSec?: number;
  mood?: string;
}

const journalSchema = new Schema<IJournalEntry>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    username: { type: String, ref: "User", required: true },
    transcript: { type: String, required: true },
    language: { type: String, enum: ["en", "hi"], default: "en" },
    durationSec: { type: Number, default: 0 },
    mood: { type: String },
  },
  { timestamps: true }
);

const JournalEntry =
  models.JournalEntry || model<IJournalEntry>("JournalEntry", journalSchema);

export default JournalEntry;
