import { Router, type IRouter } from "express";
import { asc, eq, desc, ne } from "drizzle-orm";
import { db, mysqlPool, chatMessagesTable, questionsTable, usersTable } from "@workspace/db";
import { requireAuth, type AuthedRequest } from "../lib/auth";

const router: IRouter = Router();

const ROOMS = ["friends", "anonymous"] as const;
type Room = (typeof ROOMS)[number];

function directRoom(userIdA: number, userIdB: number): string {
  const first = Math.min(userIdA, userIdB);
  const second = Math.max(userIdA, userIdB);
  return `dm:${first}:${second}`;
}

function isRoom(value: unknown): value is Room {
  return typeof value === "string" && (ROOMS as readonly string[]).includes(value);
}

async function insertChatMessage(values: typeof chatMessagesTable.$inferInsert) {
  if (!mysqlPool) {
    const [row] = await db.insert(chatMessagesTable).values(values).returning();
    return row;
  }

  const [result] = await mysqlPool.execute(
    `INSERT INTO chat_messages (room, user_id, display_name, content)
     VALUES (?, ?, ?, ?)`,
    [values.room, values.userId, values.displayName, values.content],
  );
  const [row] = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.id, result.insertId))
    .limit(1);
  if (!row) {
    throw new Error("Inserted chat message could not be loaded.");
  }
  return row;
}

router.get("/chat/conversations", requireAuth, async (req: AuthedRequest, res) => {
  const rows = await db
    .select({
      id: usersTable.id,
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
      username: usersTable.username,
      email: usersTable.email,
      bio: usersTable.bio,
      createdAt: usersTable.createdAt,
    })
    .from(usersTable)
    .where(ne(usersTable.id, req.userId!))
    .orderBy(asc(usersTable.firstName), asc(usersTable.lastName));

  return res.json({ users: rows });
});

router.get("/chat/dm/:userId", requireAuth, async (req: AuthedRequest, res) => {
  const otherUserId = Number(req.params.userId);
  if (!Number.isInteger(otherUserId) || otherUserId <= 0) {
    return res.status(400).json({ detail: "Invalid member." });
  }

  const rows = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.room, directRoom(req.userId!, otherUserId)))
    .orderBy(asc(chatMessagesTable.createdAt))
    .limit(200);

  return res.json({
    messages: rows.map((row: typeof chatMessagesTable.$inferSelect) => ({
      ...row,
      replyToId: null,
      replyTo: null,
      isStarred: false,
      isPinned: false,
      isPinnedByMe: false,
    })),
  });
});

router.post("/chat/dm/:userId", requireAuth, async (req: AuthedRequest, res) => {
  const otherUserId = Number(req.params.userId);
  if (!Number.isInteger(otherUserId) || otherUserId <= 0) {
    return res.status(400).json({ detail: "Invalid member." });
  }
  const [otherUser] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.id, otherUserId))
    .limit(1);
  if (!otherUser) {
    return res.status(404).json({ detail: "Member not found." });
  }

  const { content, displayName } = req.body ?? {};
  if (!content || typeof content !== "string" || !content.trim()) {
    return res.status(400).json({ detail: "Message content is required." });
  }
  if (!displayName || typeof displayName !== "string") {
    return res.status(400).json({ detail: "Display name is required." });
  }

  const row = await insertChatMessage({
    room: directRoom(req.userId!, otherUserId),
    userId: req.userId!,
    displayName,
    content: content.trim(),
  });

  return res.status(201).json({
    message: {
      ...row,
      replyToId: null,
      replyTo: null,
      isStarred: false,
      isPinned: false,
      isPinnedByMe: false,
    },
  });
});

router.get("/chat/:room", requireAuth, async (req, res) => {
  if (!isRoom(req.params.room)) {
    return res.status(400).json({ error: "Unknown chat room." });
  }
  const rows = await db
    .select()
    .from(chatMessagesTable)
    .where(eq(chatMessagesTable.room, req.params.room))
    .orderBy(asc(chatMessagesTable.createdAt))
    .limit(200);
  return res.json({ messages: rows });
});

router.post("/chat/:room", requireAuth, async (req: AuthedRequest, res) => {
  if (!isRoom(req.params.room)) {
    return res.status(400).json({ error: "Unknown chat room." });
  }
  const { content, displayName } = req.body ?? {};
  if (!content || typeof content !== "string" || !content.trim()) {
    return res.status(400).json({ error: "Message content is required." });
  }
  if (!displayName || typeof displayName !== "string") {
    return res.status(400).json({ error: "Display name is required." });
  }
  const row = await insertChatMessage({
    room: req.params.room,
    userId: req.userId!,
    displayName,
    content: content.trim(),
  });
  return res.status(201).json({ message: row });
});

router.get("/questions", requireAuth, async (req: AuthedRequest, res) => {
  const rows = await db
    .select()
    .from(questionsTable)
    .where(eq(questionsTable.userId, req.userId!))
    .orderBy(desc(questionsTable.createdAt));
  return res.json({ questions: rows });
});

router.get("/questions/all", requireAuth, async (_req, res) => {
  const rows = await db
    .select()
    .from(questionsTable)
    .orderBy(desc(questionsTable.createdAt));
  return res.json({ questions: rows });
});

router.post("/questions", requireAuth, async (req: AuthedRequest, res) => {
  const { content } = req.body ?? {};
  if (!content || typeof content !== "string" || !content.trim()) {
    return res.status(400).json({ error: "Question content is required." });
  }
  const ticketCode = `YC-${Math.floor(1000 + Math.random() * 9000)}`;
  const [row] = await db
    .insert(questionsTable)
    .values({ userId: req.userId!, ticketCode, content: content.trim() })
    .returning();
  return res.status(201).json({ question: row });
});

router.patch("/questions/:id/answer", requireAuth, async (req, res) => {
  const { answer } = req.body ?? {};
  if (!answer) return res.status(400).json({ error: "Answer is required." });
  const [row] = await db
    .update(questionsTable)
    .set({ answer, answeredAt: new Date() })
    .where(eq(questionsTable.id, Number(req.params.id)))
    .returning();
  return res.json({ question: row });
});

export default router;
