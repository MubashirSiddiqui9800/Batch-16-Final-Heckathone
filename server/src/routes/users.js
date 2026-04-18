import { Router } from "express";
import { body, validationResult } from "express-validator";
import { authRequired, attachUser } from "../middleware/auth.js";
import { HelpRequest } from "../models/HelpRequest.js";
import { onboardingSuggestions, personalDashboardInsights } from "../utils/ai.js";
import { computeBadges } from "../utils/badges.js";

export const usersRouter = Router();

usersRouter.use(authRequired, attachUser);

usersRouter.get("/me/contributions", async (req, res) => {
  const userId = req.user._id;
  const [authored, helping] = await Promise.all([
    HelpRequest.find({ author: userId })
      .sort({ updatedAt: -1 })
      .limit(25)
      .select("title status category urgency updatedAt createdAt")
      .lean(),
    HelpRequest.find({ "helpers.user": userId })
      .sort({ updatedAt: -1 })
      .limit(25)
      .select("title status category urgency updatedAt createdAt author")
      .populate("author", "name")
      .lean(),
  ]);
  res.json({ authored, helping });
});

usersRouter.get("/me/stats", async (req, res) => {
  const userId = req.user._id;
  const [openMine, helpingOn, recent] = await Promise.all([
    HelpRequest.countDocuments({ author: userId, status: { $ne: "solved" } }),
    HelpRequest.countDocuments({ "helpers.user": userId, status: { $ne: "solved" } }),
    HelpRequest.find({})
      .sort({ createdAt: -1 })
      .limit(12)
      .populate("author", "name skills location")
      .lean(),
  ]);

  const insights = personalDashboardInsights({
    openCount: openMine,
    helpingCount: helpingOn,
    trustScore: req.user.trustScore,
  });

  res.json({
    openRequests: openMine,
    helpingOn,
    trustScore: req.user.trustScore,
    helpedCount: req.user.helpedCount,
    recentRequests: recent,
    insights,
  });
});

usersRouter.put(
  "/me/onboarding",
  body("name").optional().isString().trim(),
  body("skills").optional().isArray(),
  body("interests").optional().isArray(),
  body("location").optional().isString().trim(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, skills, interests, location } = req.body;
    if (name !== undefined) req.user.name = name;
    if (skills !== undefined) req.user.skills = skills.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 24);
    if (interests !== undefined)
      req.user.interests = interests.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 24);
    if (location !== undefined) req.user.location = location;
    req.user.onboardingComplete = true;
    req.user.badges = computeBadges({
      helpedCount: req.user.helpedCount,
      trustScore: req.user.trustScore,
      requestsSolvedAsAuthor: req.user.requestsSolvedAsAuthor,
    });
    await req.user.save();

    const suggestions = onboardingSuggestions({
      skills: req.user.skills,
      interests: req.user.interests,
      location: req.user.location,
    });

    const safe = req.user.toObject();
    delete safe.passwordHash;
    res.json({ user: safe, aiSuggestions: suggestions });
  }
);

usersRouter.put(
  "/me",
  body("name").optional().isString().trim(),
  body("skills").optional().isArray(),
  body("interests").optional().isArray(),
  body("location").optional().isString().trim(),
  body("role").optional().isIn(["needHelp", "canHelp", "both"]),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, skills, interests, location, role } = req.body;
    if (name !== undefined) req.user.name = name;
    if (skills !== undefined) req.user.skills = skills.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 24);
    if (interests !== undefined)
      req.user.interests = interests.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 24);
    if (location !== undefined) req.user.location = location;
    if (role !== undefined) req.user.role = role;
    req.user.badges = computeBadges({
      helpedCount: req.user.helpedCount,
      trustScore: req.user.trustScore,
      requestsSolvedAsAuthor: req.user.requestsSolvedAsAuthor,
    });
    await req.user.save();
    const safe = req.user.toObject();
    delete safe.passwordHash;
    res.json({ user: safe });
  }
);
