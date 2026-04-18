/**
 * Keyword and heuristic-based "AI" features (no external API required).
 */

const CATEGORY_KEYWORDS = {
  programming: /\b(code|debug|javascript|python|react|node|api|bug|error|git|database|mongodb|sql)\b/i,
  design: /\b(ui|ux|figma|design|logo|css|layout|prototype)\b/i,
  career: /\b(resume|interview|job|linkedin|portfolio|career|hire)\b/i,
  academics: /\b(exam|homework|assignment|math|physics|study|course)\b/i,
  language: /\b(english|grammar|translation|speaking|writing)\b/i,
  business: /\b(marketing|startup|pitch|finance|business plan)\b/i,
};

const URGENCY_KEYWORDS = {
  high: /\b(urgent|asap|today|emergency|deadline|blocking|critical)\b/i,
  medium: /\b(soon|this week|help needed|stuck)\b/i,
  low: /\b(whenever|no rush|curious|optional|learning)\b/i,
};

const SKILL_LEXICON = [
  "JavaScript",
  "React",
  "Node.js",
  "MongoDB",
  "Express",
  "UI Design",
  "Public Speaking",
  "Career Coaching",
  "Python",
  "Data Structures",
  "English Writing",
  "Debugging",
  "System Design",
];

const INTEREST_LEXICON = [
  "Web Development",
  "Open Source",
  "Career Growth",
  "Machine Learning Basics",
  "Community Building",
  "Interview Prep",
  "Accessibility",
  "DevOps Basics",
];

export function categorizeText(text) {
  const t = String(text || "");
  for (const [cat, re] of Object.entries(CATEGORY_KEYWORDS)) {
    if (re.test(t)) return cat;
  }
  return "general";
}

export function detectUrgency(text) {
  const t = String(text || "");
  if (URGENCY_KEYWORDS.high.test(t)) return "high";
  if (URGENCY_KEYWORDS.medium.test(t)) return "medium";
  if (URGENCY_KEYWORDS.low.test(t)) return "low";
  return "medium";
}

export function suggestTags(text, max = 8) {
  const t = String(text || "").toLowerCase();
  const pool = [
    "frontend",
    "backend",
    "database",
    "debugging",
    "career",
    "learning",
    "beginner",
    "advanced",
    "react",
    "nodejs",
    "mongodb",
    "ui",
    "ux",
    "interview",
    "resume",
    "homework",
    "deadline",
    "community",
  ];
  const hits = pool.filter((w) => t.includes(w));
  const extra = categorizeText(text);
  if (extra !== "general" && !hits.includes(extra)) hits.push(extra);
  return [...new Set(hits)].slice(0, max);
}

export function rewriteSuggestions(text) {
  const raw = String(text || "").trim();
  if (!raw) {
    return {
      concise: "",
      friendly: "",
      structured: "",
      tips: ["Add context, goal, and what you already tried."],
    };
  }
  const concise = raw.length > 280 ? `${raw.slice(0, 277)}…` : raw;
  const friendly = `Hi community — I could use help with this: ${raw}`;
  const structured = [
    "**Goal:**",
    raw.slice(0, 200),
    "",
    "**What I tried:**",
    "(fill in)",
    "",
    "**Constraints:**",
    "(time, stack, environment)",
  ].join("\n");
  return {
    concise,
    friendly,
    structured,
    tips: [
      "Add a clear outcome (what “done” looks like).",
      "Mention your stack and environment.",
      "Include error messages or screenshots if relevant.",
    ],
  };
}

export function summarizeRequest(title, description) {
  const t = String(title || "").trim();
  const d = String(description || "").trim();
  const cat = categorizeText(`${t} ${d}`);
  const urgency = detectUrgency(`${t} ${d}`);
  const first = d.split(/(?<=[.!?])\s+/)[0] || d.slice(0, 160);
  return `This request is categorized as **${cat}** with **${urgency}** urgency. In short: ${first || t}.`;
}

export function onboardingSuggestions({ skills = [], interests = [], location = "" }) {
  const skillSet = new Set(skills.map((s) => s.trim()).filter(Boolean));
  const interestSet = new Set(interests.map((s) => s.trim()).filter(Boolean));

  const canHelpWith = SKILL_LEXICON.filter((s) => !skillSet.has(s)).slice(0, 6);
  const mayNeedHelpIn = INTEREST_LEXICON.filter((s) => !interestSet.has(s)).slice(0, 6);

  const notes = [];
  if (!location) notes.push("Adding a location helps others suggest timezone-friendly meetups.");
  if (skills.length < 2) notes.push("Listing 2–5 skills makes it easier for others to match with you.");

  return { canHelpWith, mayNeedHelpIn, notes };
}

export function trendInsightsFromRequests(requests) {
  const byCat = {};
  const byUrgency = { low: 0, medium: 0, high: 0 };
  for (const r of requests) {
    byCat[r.category] = (byCat[r.category] || 0) + 1;
    if (byUrgency[r.urgency] !== undefined) byUrgency[r.urgency] += 1;
  }
  const topCategories = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => ({ category: k, count: v }));
  return { topCategories, urgencyMix: byUrgency, sampleSize: requests.length };
}

export function personalDashboardInsights({ openCount, helpingCount, trustScore }) {
  const insights = [];
  if (openCount > 0) insights.push(`You have ${openCount} open request(s) — consider adding tags to attract faster matches.`);
  if (helpingCount > 0) insights.push(`You are currently helping on ${helpingCount} request(s). Great community impact.`);
  if (trustScore < 30) insights.push("Complete requests and help others to grow your trust score.");
  else insights.push("Strong trust score — your offers are more likely to be accepted quickly.");
  return insights;
}

/** Helper-facing “response suggestions” (PDF AI examples). */
export function suggestHelperResponses(title, description) {
  const blob = `${String(title || "")} ${String(description || "")}`.trim();
  const cat = categorizeText(blob);
  const lines = [];
  lines.push("Hi — I can help. If you share what you already tried + your environment (OS/tool versions), I can narrow this down fast.");
  lines.push("Here’s a simple plan: confirm the goal → reproduce → isolate one variable → propose the smallest fix.");
  lines.push("If you paste the exact error text (or a screenshot), I can map it to the likely root cause.");
  if (cat === "programming") {
    lines.unshift("For code issues: a minimal repro repo (or 20 lines) usually beats a long description.");
  } else if (cat === "career") {
    lines.unshift("For career help: share the role you’re targeting + 2–3 bullets you’re unsure about.");
  } else if (cat === "academics") {
    lines.unshift("For coursework: mention the course topic + the specific step where you get stuck.");
  }
  return [...new Set(lines)].slice(0, 5);
}

/** Community-facing suggestions derived from trend aggregates (AI Center “Suggestions”). */
export function communitySuggestionsFromTrends(trendBlob) {
  const topCategories = trendBlob?.topCategories || [];
  const urgencyMix = trendBlob?.urgencyMix || { low: 0, medium: 0, high: 0 };
  const sampleSize = trendBlob?.sampleSize || 0;
  const out = [];
  if (sampleSize < 5) {
    out.push("Trend signal is still warming up — post a request or offer help on a few threads to bootstrap the community.");
  }
  const top = topCategories[0];
  if (top?.category) {
    out.push(`Highest-volume category right now is **${top.category}** — strong place to contribute if it matches your skills.`);
  }
  const hi = urgencyMix.high || 0;
  const lo = urgencyMix.low || 0;
  const med = urgencyMix.medium || 0;
  if (hi >= med && hi >= lo && hi > 0) {
    out.push("Urgency is skewing high — short, actionable replies help authors move forward quickly.");
  } else if (lo > hi + med) {
    out.push("Lots of low-urgency learning posts — great for deeper explanations and study roadmaps.");
  } else {
    out.push("Balanced urgency mix — mix quick wins with deeper mentorship where it fits.");
  }
  out.push("Use Explore filters (category, urgency, skills, location) to find best-fit requests faster.");
  return out.slice(0, 6);
}
