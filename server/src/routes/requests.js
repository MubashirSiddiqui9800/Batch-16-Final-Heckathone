import { Router } from "express";
import { body, param, query, validationResult } from "express-validator";
import { authRequired, attachUser } from "../middleware/auth.js";
import { HelpRequest } from "../models/HelpRequest.js";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { categorizeText, detectUrgency, suggestTags, summarizeRequest } from "../utils/ai.js";
import { computeBadges } from "../utils/badges.js";

export const requestsRouter = Router();

async function notifyMatchingHelpers({ request, authorId }) {
  const tags = (request.tags || []).map((t) => String(t).toLowerCase());
  const cat = String(request.category || "").toLowerCase();

  const candidates = await User.find({
    _id: { $ne: authorId },
    role: { $in: ["canHelp", "both"] },
    onboardingComplete: true,
  })
    .select("_id skills")
    .limit(200)
    .lean();

  const notified = new Set();
  for (const u of candidates) {
    const skills = (u.skills || []).map((s) => String(s).toLowerCase());
    const overlap =
      tags.some((t) => skills.some((s) => s.includes(t) || t.includes(s))) ||
      skills.some((s) => s.includes(cat));
    if (!overlap) continue;
    if (notified.size >= 30) break;
    notified.add(String(u._id));
    await Notification.create({
      user: u._id,
      type: "request_new",
      title: "New help request matches your skills",
      body: request.title,
      meta: { requestId: request._id },
    });
  }
}

requestsRouter.get(
  "/",
  query("category").optional().isString(),
  query("urgency").optional().isIn(["low", "medium", "high"]),
  query("tag").optional().isString(),
  query("skills").optional().isString(),
  query("location").optional().isString(),
  async (req, res) => {
    const filter = {};
    if (req.query.category) filter.category = req.query.category;
    if (req.query.urgency) filter.urgency = req.query.urgency;

    const tag = req.query.tag || req.query.skills;
    if (tag) filter.tags = new RegExp(`^${escapeRegex(String(tag))}$`, "i");

    const pipeline = [{ $match: filter }];
    if (req.query.location) {
      pipeline.push(
        {
          $lookup: {
            from: "users",
            localField: "author",
            foreignField: "_id",
            as: "authorDoc",
          },
        },
        { $unwind: "$authorDoc" },
        {
          $match: {
            "authorDoc.location": new RegExp(escapeRegex(String(req.query.location)), "i"),
          },
        }
      );
    } else {
      pipeline.push({
        $lookup: {
          from: "users",
          localField: "author",
          foreignField: "_id",
          as: "authorDoc",
        },
      });
      pipeline.push({ $unwind: "$authorDoc" });
    }

    pipeline.push({ $sort: { createdAt: -1 } });
    pipeline.push({ $limit: 100 });
    pipeline.push({
      $project: {
        title: 1,
        description: 1,
        tags: 1,
        category: 1,
        urgency: 1,
        status: 1,
        createdAt: 1,
        updatedAt: 1,
        author: {
          _id: "$authorDoc._id",
          name: "$authorDoc.name",
          skills: "$authorDoc.skills",
          location: "$authorDoc.location",
          trustScore: "$authorDoc.trustScore",
          badges: "$authorDoc.badges",
        },
      },
    });

    const rows = await HelpRequest.aggregate(pipeline);
    res.json({ requests: rows });
  }
);

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

requestsRouter.get("/:id", param("id").isMongoId(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const doc = await HelpRequest.findById(req.params.id)
    .populate("author", "name skills location trustScore badges role")
    .populate("helpers.user", "name skills trustScore badges")
    .lean();

  if (!doc) return res.status(404).json({ message: "Request not found" });
  res.json({ request: doc });
});

requestsRouter.use(authRequired, attachUser);

requestsRouter.post(
  "/",
  body("title").isString().trim().isLength({ min: 3, max: 200 }),
  body("description").isString().trim().isLength({ min: 10, max: 8000 }),
  body("tags").optional().isArray(),
  body("category").optional().isString().trim(),
  body("urgency").optional().isIn(["low", "medium", "high"]),
  body("useAiAssist").optional().isBoolean(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    let tags = (req.body.tags || []).map(String).map((t) => t.trim()).filter(Boolean).slice(0, 16);
    let category = req.body.category ? String(req.body.category).trim() : categorizeText(`${req.body.title} ${req.body.description}`);
    let urgency = req.body.urgency || detectUrgency(`${req.body.title} ${req.body.description}`);

    if (req.body.useAiAssist !== false) {
      if (!tags.length) tags = suggestTags(`${req.body.title} ${req.body.description}`);
      category = categorizeText(`${req.body.title} ${req.body.description}`);
      urgency = detectUrgency(`${req.body.title} ${req.body.description}`);
    }

    const aiSummary = summarizeRequest(req.body.title, req.body.description);

    const request = await HelpRequest.create({
      title: req.body.title,
      description: req.body.description,
      tags,
      category,
      urgency,
      author: req.user._id,
      aiSummary,
    });

    const populated = await HelpRequest.findById(request._id)
      .populate("author", "name skills location trustScore badges")
      .lean();

    await notifyMatchingHelpers({ request: populated, authorId: req.user._id });

    res.status(201).json({ request: populated });
  }
);

requestsRouter.patch(
  "/:id",
  param("id").isMongoId(),
  body("title").optional().isString().trim().isLength({ min: 3, max: 200 }),
  body("description").optional().isString().trim().isLength({ min: 10, max: 8000 }),
  body("tags").optional().isArray(),
  body("category").optional().isString().trim(),
  body("urgency").optional().isIn(["low", "medium", "high"]),
  body("status").optional().isIn(["open", "in_progress", "solved"]),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const doc = await HelpRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ message: "Request not found" });
    if (!doc.author.equals(req.user._id)) return res.status(403).json({ message: "Only the author can edit" });

    const { title, description, tags, category, urgency, status } = req.body;
    if (title !== undefined) doc.title = title;
    if (description !== undefined) doc.description = description;
    if (tags !== undefined) doc.tags = tags.map(String).map((t) => t.trim()).filter(Boolean).slice(0, 16);
    if (category !== undefined) doc.category = category;
    if (urgency !== undefined) doc.urgency = urgency;
    if (status !== undefined) doc.status = status;
    doc.aiSummary = summarizeRequest(doc.title, doc.description);
    await doc.save();

    if (status) {
      for (const h of doc.helpers) {
        await Notification.create({
          user: h.user,
          type: "status",
          title: "Request status updated",
          body: doc.title,
          meta: { requestId: doc._id, status: doc.status },
        });
      }
    }

    const populated = await HelpRequest.findById(doc._id)
      .populate("author", "name skills location trustScore badges")
      .populate("helpers.user", "name skills trustScore badges")
      .lean();

    res.json({ request: populated });
  }
);

requestsRouter.post("/:id/offer", param("id").isMongoId(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const doc = await HelpRequest.findById(req.params.id);
  if (!doc) return res.status(404).json({ message: "Request not found" });
  if (doc.author.equals(req.user._id)) return res.status(400).json({ message: "You cannot help on your own request" });
  if (doc.status === "solved") return res.status(400).json({ message: "Request is already solved" });

  const already = doc.helpers.some((h) => h.user.equals(req.user._id));
  if (!already) {
    doc.helpers.push({ user: req.user._id });
    if (doc.status === "open") doc.status = "in_progress";
    await doc.save();
  }

  await Notification.create({
    user: doc.author,
    type: "help_offer",
    title: `${req.user.name || "Someone"} can help`,
    body: doc.title,
    meta: { requestId: doc._id, helperId: req.user._id },
  });

  const populated = await HelpRequest.findById(doc._id)
    .populate("author", "name skills location trustScore badges")
    .populate("helpers.user", "name skills trustScore badges")
    .lean();

  res.json({ request: populated });
});

requestsRouter.post("/:id/solve", param("id").isMongoId(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const doc = await HelpRequest.findById(req.params.id);
  if (!doc) return res.status(404).json({ message: "Request not found" });
  if (!doc.author.equals(req.user._id)) return res.status(403).json({ message: "Only the author can mark solved" });

  doc.status = "solved";
  await doc.save();

  const helperIds = [...new Set(doc.helpers.map((h) => String(h.user)))];

  for (const hid of helperIds) {
    const helper = await User.findById(hid);
    if (!helper) continue;
    helper.helpedCount += 1;
    helper.trustScore += 8;
    helper.badges = computeBadges({
      helpedCount: helper.helpedCount,
      trustScore: helper.trustScore,
      requestsSolvedAsAuthor: helper.requestsSolvedAsAuthor,
    });
    await helper.save();

    await Notification.create({
      user: helper._id,
      type: "status",
      title: "Marked as solved — thank you",
      body: doc.title,
      meta: { requestId: doc._id, status: "solved" },
    });
  }

  const author = await User.findById(doc.author);
  if (author) {
    author.requestsSolvedAsAuthor += 1;
    author.trustScore += 3;
    author.badges = computeBadges({
      helpedCount: author.helpedCount,
      trustScore: author.trustScore,
      requestsSolvedAsAuthor: author.requestsSolvedAsAuthor,
    });
    await author.save();
  }

  const populated = await HelpRequest.findById(doc._id)
    .populate("author", "name skills location trustScore badges")
    .populate("helpers.user", "name skills trustScore badges")
    .lean();

  res.json({ request: populated });
});
