import { Schema, model, Document, models } from "mongoose";

export type CalmTool = "breathe" | "ground" | "meditate" | "ai";

export interface ICalmSession extends Document {
  userId: Schema.Types.ObjectId;
  username: string;
  tool: CalmTool;
  pattern?: string;
  moodBefore: number;
  moodAfter: number;
  durationSec: number;
  notes?: string;
}

const calmSessionSchema = new Schema<ICalmSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    username: { type: String, ref: "User", required: true },
    tool: {
      type: String,
      enum: ["breathe", "ground", "meditate", "ai"],
      required: true,
    },
    pattern: { type: String },
    moodBefore: { type: Number, required: true, min: 1, max: 10 },
    moodAfter: { type: Number, required: true, min: 1, max: 10 },
    durationSec: { type: Number, default: 0 },
    notes: { type: String },
  },
  { timestamps: true }
);

calmSessionSchema.index({ userId: 1, createdAt: -1 });

const CalmSession =
  models.CalmSession || model<ICalmSession>("CalmSession", calmSessionSchema);

export default CalmSession;
