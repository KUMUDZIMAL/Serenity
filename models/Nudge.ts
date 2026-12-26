import { Schema, model, Document, models } from "mongoose";

export type NudgeType = "screen_time" | "search" | "nightly" | "crisis" | "insight";

export interface INudge extends Document {
  userId: Schema.Types.ObjectId;
  type: NudgeType;
  severity: "low" | "medium" | "high";
  title: string;
  message: string;
  ctaLabel?: string;
  ctaHref?: string;
  meta?: Record<string, unknown>;
}

const nudgeSchema = new Schema<INudge>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: {
      type: String,
      enum: ["screen_time", "search", "nightly", "crisis", "insight"],
      required: true,
    },
    severity: { type: String, enum: ["low", "medium", "high"], default: "low" },
    title: { type: String, required: true },
    message: { type: String, required: true },
    ctaLabel: { type: String },
    ctaHref: { type: String },
    meta: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

nudgeSchema.index({ userId: 1, createdAt: -1 });
nudgeSchema.index({ userId: 1, type: 1, createdAt: -1 });

const Nudge = models.Nudge || model<INudge>("Nudge", nudgeSchema);

export default Nudge;
