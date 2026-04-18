import { Router } from "express";
import { param, validationResult } from "express-validator";
import { authRequired, attachUser } from "../middleware/auth.js";
import { Notification } from "../models/Notification.js";

export const notificationsRouter = Router();
notificationsRouter.use(authRequired, attachUser);

notificationsRouter.get("/", async (req, res) => {
  const items = await Notification.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ notifications: items });
});

notificationsRouter.post("/read-all", async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
  res.json({ ok: true });
});

notificationsRouter.patch("/:id/read", param("id").isMongoId(), async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const doc = await Notification.findOne({ _id: req.params.id, user: req.user._id });
  if (!doc) return res.status(404).json({ message: "Not found" });
  doc.read = true;
  await doc.save();
  res.json({ notification: doc });
});
