import { Schema, model, Document, models } from "mongoose";

interface IDomainTime {
  domain: string;
  seconds: number;
}

export interface IScreenTimeDaily extends Document {
  userId: Schema.Types.ObjectId;
  date: string;
  totalActiveSec: number;
  domains: IDomainTime[];
}

const screenTimeSchema = new Schema<IScreenTimeDaily>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true },
    totalActiveSec: { type: Number, default: 0 },
    domains: [
      {
        _id: false,
        domain: { type: String, required: true },
        seconds: { type: Number, default: 0 },
      },
    ],
  },
  { timestamps: true }
);

screenTimeSchema.index({ userId: 1, date: 1 }, { unique: true });

const ScreenTimeDaily =
  models.ScreenTimeDaily || model<IScreenTimeDaily>("ScreenTimeDaily", screenTimeSchema);

export default ScreenTimeDaily;
