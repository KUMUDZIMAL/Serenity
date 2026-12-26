import { Schema, model, Document, models } from "mongoose";

export const DEFAULT_MONITORED_DOMAINS = [
  "youtube.com",
  "instagram.com",
  "facebook.com",
  "x.com",
  "twitter.com",
  "reddit.com",
  "netflix.com",
  "tiktok.com",
  "snapchat.com",
];

export interface IExtensionSetting extends Document {
  userId: Schema.Types.ObjectId;
  enabled: boolean;
  screenLimitMinutes: number;
  dailyLimitMinutes: number;
  monitoredDomains: string[];
  quietHours: { start: string; end: string };
  nightlyTime: string;
  concernDetection: boolean;
  sendQueryToAI: boolean;
  useJournalMemory: boolean;
  language: "hinglish" | "en" | "hi";
}

const extensionSettingSchema = new Schema<IExtensionSetting>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    enabled: { type: Boolean, default: true },
    screenLimitMinutes: { type: Number, default: 60, min: 15, max: 240 },
    dailyLimitMinutes: { type: Number, default: 240, min: 30, max: 720 },
    monitoredDomains: { type: [String], default: DEFAULT_MONITORED_DOMAINS },
    quietHours: {
      start: { type: String, default: "23:00" },
      end: { type: String, default: "07:00" },
    },
    nightlyTime: { type: String, default: "21:30" },
    concernDetection: { type: Boolean, default: true },
    sendQueryToAI: { type: Boolean, default: false },
    useJournalMemory: { type: Boolean, default: true },
    language: { type: String, enum: ["hinglish", "en", "hi"], default: "hinglish" },
  },
  { timestamps: true }
);

const ExtensionSetting =
  models.ExtensionSetting ||
  model<IExtensionSetting>("ExtensionSetting", extensionSettingSchema);

export default ExtensionSetting;
