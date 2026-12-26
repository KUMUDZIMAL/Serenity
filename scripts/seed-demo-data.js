const { MongoClient } = require("mongodb");

const URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/therafix";
const SEED_TAG = "demo-2wk";

const args = process.argv.slice(2);
const username = args.find((a) => !a.startsWith("--")) || "akritikotak";
const clearOnly = args.includes("--clear");
const force = args.includes("--force");

const at = (daysAgo, hour, minute) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
};

const moodDays = [
  ["Great", "Okay"],
  ["Okay"],
  ["Loved", "Great"],
  ["Meh"],
  ["Okay", "Great"],
  ["Meh", "Okay"],
  ["Anxious", "Meh"],
  ["Okay"],
  ["Meh", "Anxious"],
  ["Bad", "Meh"],
  ["Anxious"],
  ["Terrible", "Bad"],
  ["Meh", "Anxious"],
  ["Bad"],
];

const wellnessDays = [
  { sleep: "6.5", water: "4", calories: "1900", emotion: ["relaxed", "content"], betterMe: ["exercise"], quickNote: "Morning walk ke baad mood accha tha." },
  { sleep: "6", water: "4", calories: "1800", emotion: ["tired", "unsure"], betterMe: ["meditation"], quickNote: "Kaam thoda zyada tha, par theek raha." },
  { sleep: "6.5", water: "5", calories: "2100", emotion: ["happy", "grateful"], betterMe: ["exercise", "reading"], quickNote: "Dost se mila, din accha gaya." },
  { sleep: "5.5", water: "3", calories: "1600", emotion: ["bored", "tired"], betterMe: ["reading"], quickNote: "Kuch khaas nahi kiya aaj." },
  { sleep: "6", water: "4", calories: "1800", emotion: ["content", "relaxed"], betterMe: ["meditation"], quickNote: "Raat ko jaldi soya, behtar feel hua." },
  { sleep: "5", water: "3", calories: "1500", emotion: ["tired", "stressed"], betterMe: ["meditation"], quickNote: "Deadline ka stress, lunch skip ho gaya." },
  { sleep: "4.5", water: "2", calories: "1300", emotion: ["anxious", "stressed", "tired"], betterMe: [], quickNote: "Neend nahi aayi, subah se bechaini." },
  { sleep: "5.5", water: "3", calories: "1700", emotion: ["unsure", "tired"], betterMe: ["exercise"], quickNote: "Thoda walk kiya, dimaag halka laga." },
  { sleep: "5", water: "2", calories: "1400", emotion: ["stressed", "sad"], betterMe: [], quickNote: "Kaam ka bojh, kisi se baat nahi ki." },
  { sleep: "4.5", water: "2", calories: "1200", emotion: ["sad", "tired"], betterMe: [], quickNote: "Bohot thaka hua, kuch khaaya bhi nahi." },
  { sleep: "5", water: "3", calories: "1500", emotion: ["anxious", "tired"], betterMe: ["meditation"], quickNote: "Breathing exercise ki, thoda better." },
  { sleep: "4.5", water: "2", calories: "1300", emotion: ["stressed", "tired"], betterMe: [], quickNote: "Raat bhar jaaga, subah bura laga." },
  { sleep: "5", water: "2", calories: "1400", emotion: ["tired", "anxious"], betterMe: ["meditation"], quickNote: "Aaj bas rest kiya, thoda guilt feel hua." },
  { sleep: "4.5", water: "3", calories: "1500", emotion: ["sad", "tired"], betterMe: ["reading"], quickNote: "Thoda padha, par mann nahi laga." },
];

(async () => {
  const client = new MongoClient(URI);
  await client.connect();
  const db = client.db();
  const users = db.collection("users");
  const analyses = db.collection("analyses");
  const analysis2 = db.collection("analysis2");

  const user = await users.findOne({ username });
  if (!user) {
    console.error(`User not found: ${username}`);
    process.exit(1);
  }

  const seeded = {
    analyses: await analyses.countDocuments({ userId: user._id, seedTag: SEED_TAG }),
    analysis2: await analysis2.countDocuments({ userId: user._id, seedTag: SEED_TAG }),
  };

  if (clearOnly) {
    const a = await analyses.deleteMany({ userId: user._id, seedTag: SEED_TAG });
    const b = await analysis2.deleteMany({ userId: user._id, seedTag: SEED_TAG });
    console.log(`cleared for ${username}: analyses=${a.deletedCount} analysis2=${b.deletedCount}`);
    await client.close();
    return;
  }

  const real = {
    analyses: await analyses.countDocuments({ userId: user._id, seedTag: { $ne: SEED_TAG } }),
    analysis2: await analysis2.countDocuments({ userId: user._id, seedTag: { $ne: SEED_TAG } }),
  };

  if ((real.analyses > 0 || real.analysis2 > 0) && !force) {
    console.error(
      `Refusing: ${username} already has real data (moods=${real.analyses}, wellness=${real.analysis2}). Use --force to seed anyway.`
    );
    await client.close();
    process.exit(2);
  }

  if (seeded.analyses || seeded.analysis2) {
    await analyses.deleteMany({ userId: user._id, seedTag: SEED_TAG });
    await analysis2.deleteMany({ userId: user._id, seedTag: SEED_TAG });
  }

  const moodDocs = [];
  moodDays.forEach((labels, i) => {
    const daysAgo = moodDays.length - 1 - i;
    labels.forEach((mood, j) => {
      const createdAt = at(daysAgo, j === 0 ? 9 : 20, j === 0 ? 15 : 45);
      moodDocs.push({
        userId: user._id,
        username: user.username,
        mood,
        seedTag: SEED_TAG,
        createdAt,
        updatedAt: createdAt,
      });
    });
  });

  const wellnessDocs = wellnessDays.map((entry, i) => {
    const daysAgo = wellnessDays.length - 1 - i;
    const createdAt = at(daysAgo, 21, 30);
    return {
      userId: user._id,
      username: user.username,
      emotion: entry.emotion,
      sleep: entry.sleep,
      betterMe: entry.betterMe,
      quickNote: entry.quickNote,
      water: entry.water,
      calories: entry.calories,
      seedTag: SEED_TAG,
      createdAt,
      updatedAt: createdAt,
    };
  });

  await analyses.insertMany(moodDocs);
  await analysis2.insertMany(wellnessDocs);

  const avg = (key) =>
    (
      wellnessDays.reduce((sum, e) => sum + Number(e[key]), 0) / wellnessDays.length
    ).toFixed(2);

  console.log(`seeded for ${username} (${user._id})`);
  console.log(`  analyses: ${moodDocs.length} docs across ${moodDays.length} days`);
  console.log(`  analysis2: ${wellnessDocs.length} docs`);
  console.log(`  avg sleep: ${avg("sleep")} h, avg water: ${avg("water")}, avg calories: ${avg("calories")}`);
  console.log(`  cleanup: node scripts/seed-demo-data.js ${username} --clear`);

  await client.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
