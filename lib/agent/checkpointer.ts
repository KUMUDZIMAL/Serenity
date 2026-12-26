import { MongoClient } from "mongodb";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";

declare global {
  var _plannerCheckpointer: Promise<MongoDBSaver> | undefined;
  var _plannerMongoClient: MongoClient | undefined;
}

const CHECKPOINT_TTL_SECONDS = 60 * 60 * 24 * 90; // keep plans for 90 days

async function initCheckpointer(): Promise<MongoDBSaver> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  if (!globalThis._plannerMongoClient) {
    const client = new MongoClient(uri);
    await client.connect();
    globalThis._plannerMongoClient = client;
  }

  const saver = new MongoDBSaver({
    client: globalThis._plannerMongoClient,
    ttl: CHECKPOINT_TTL_SECONDS,
    enableTimestamps: true,
  });

  const errors = await saver.setup();
  if (errors.length > 0) {
    console.error("Checkpointer setup errors:", errors);
  }
  return saver;
}

export function getCheckpointer(): Promise<MongoDBSaver> {
  if (!globalThis._plannerCheckpointer) {
    globalThis._plannerCheckpointer = initCheckpointer();
  }
  return globalThis._plannerCheckpointer;
}
