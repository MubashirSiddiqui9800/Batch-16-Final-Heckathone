import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDb } from "./config/db.js";
import { User } from "./models/User.js";
import { HelpRequest } from "./models/HelpRequest.js";
import { summarizeRequest, suggestTags, categorizeText, detectUrgency } from "./utils/ai.js";
import { computeBadges } from "./utils/badges.js";

const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/helplytics";

await connectDb(mongoUri);

const adminEmail = (process.env.ADMIN_EMAIL || "admin@helplytics.local").toLowerCase();

await User.deleteMany({ email: { $in: [adminEmail, "demo@helplytics.local", "helper@helplytics.local"] } });
await HelpRequest.deleteMany({});

const passwordHash = await bcrypt.hash("password123", 10);

const admin = await User.create({
  email: adminEmail,
  passwordHash,
  name: "Admin User",
  role: "both",
  skills: ["React", "Node.js", "Community"],
  interests: ["Mentorship", "Open Source"],
  location: "Remote",
  onboardingComplete: true,
  isAdmin: true,
  trustScore: 95,
  helpedCount: 22,
  requestsSolvedAsAuthor: 6,
  badges: computeBadges({ helpedCount: 22, trustScore: 95, requestsSolvedAsAuthor: 6 }),
});

const demo = await User.create({
  email: "demo@helplytics.local",
  passwordHash,
  name: "Ayesha Khan",
  role: "needHelp",
  skills: ["JavaScript", "UI Design"],
  interests: ["Career Growth", "Interview Prep"],
  location: "Karachi",
  onboardingComplete: true,
  trustScore: 28,
  helpedCount: 1,
  requestsSolvedAsAuthor: 2,
  badges: computeBadges({ helpedCount: 1, trustScore: 28, requestsSolvedAsAuthor: 2 }),
});

const helper = await User.create({
  email: "helper@helplytics.local",
  passwordHash,
  name: "Bilal Hassan",
  role: "canHelp",
  skills: ["Python", "MongoDB", "Debugging", "Career Coaching"],
  interests: ["Teaching", "Community"],
  location: "Lahore",
  onboardingComplete: true,
  trustScore: 72,
  helpedCount: 14,
  requestsSolvedAsAuthor: 1,
  badges: computeBadges({ helpedCount: 14, trustScore: 72, requestsSolvedAsAuthor: 1 }),
});

const samples = [
  {
    title: "Need help debugging a React state issue",
    description:
      "I have a form that resets unexpectedly when a parent re-renders. I tried lifting state up but I am still seeing stale closures. Any guidance appreciated — urgent deadline this week.",
  },
  {
    title: "Resume review for internship applications",
    description:
      "Looking for feedback on my resume for software internships. I want stronger bullet points that highlight impact rather than tasks.",
  },
  {
    title: "MongoDB aggregation basics",
    description:
      "I am learning MongoDB and struggling with grouping and lookups. A simple example for a posts + comments schema would help.",
  },
];

for (const s of samples) {
  const text = `${s.title} ${s.description}`;
  const tags = suggestTags(text);
  const category = categorizeText(text);
  const urgency = detectUrgency(text);
  await HelpRequest.create({
    title: s.title,
    description: s.description,
    tags,
    category,
    urgency,
    author: demo._id,
    aiSummary: summarizeRequest(s.title, s.description),
    status: "open",
    helpers: [{ user: helper._id }],
  });
}

console.log("Seed complete.");
console.log(`Admin: ${admin.email} / password123`);
console.log(`Demo: ${demo.email} / password123`);
console.log(`Helper: ${helper.email} / password123`);

process.exit(0);
