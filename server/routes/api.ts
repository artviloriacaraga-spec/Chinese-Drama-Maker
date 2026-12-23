import crypto from "crypto";
import express, { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { ZodError } from "zod";
import {
  buildConsistencyPrompt,
  db,
  DB_PATH,
  getSettingsMap,
  UPLOADS_DIR,
} from "../db.ts";
import {
  AiServiceError,
  generateDramaConcept,
  generateEpisodeScript,
  getProviderStatuses,
  isPaidMediaEnabled,
  regenerateSingleScene,
  synthesizeSpeechWav,
} from "../gemini.ts";
import {
  createCharacterSchema,
  createDialogueSchema,
  createDramaSchema,
  createEpisodeSchema,
  createSceneSchema,
  generateDramaSchema,
  generateEpisodeScriptSchema,
  generateVoiceSchema,
  regenerateSceneSchema,
  reorderScenesSchema,
  updateCharacterSchema,
  updateDialogueSchema,
  updateDramaSchema,
  updateEpisodeSchema,
  updateSceneSchema,
  updateSettingsSchema,
} from "../validation.ts";

export const apiRouter = express.Router();

const SAFE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/ogg": ".ogg",
};

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};

function handleError(res: Response, err: unknown) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: err.issues[0]?.message || "Invalid request payload",
      issues: err.issues,
    });
  }
  if (err instanceof AiServiceError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
  }
  console.error("API error:", err);
  return res.status(500).json({
    error: err instanceof Error ? err.message : "Internal server error",
  });
}

function getParamId(req: Request, key = "id"): string {
  const val = req.params[key];
  return Array.isArray(val) ? val[0] : String(val ?? "");
}

function saveUploadBuffer(buffer: Buffer, ext: string): string {
  const safeName = `${crypto.randomUUID()}${ext}`;
  const target = path.resolve(UPLOADS_DIR, safeName);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error("Invalid upload destination");
  }
  fs.writeFileSync(target, buffer);
  return `/api/media/${safeName}`;
}

function removeMediaIfLocal(urlPath: string) {
  if (!urlPath || !urlPath.startsWith("/api/media/")) return;
  const base = path.basename(urlPath);
  const resolved = path.resolve(UPLOADS_DIR, base);
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup error
    }
  }
}

// Serve uploaded & synthesized media safely
apiRouter.get("/media/:filename", (req: Request, res: Response) => {
  const rawName = getParamId(req, "filename");
  if (!/^[a-f0-9-]+\.(jpg|jpeg|png|webp|mp4|webm|mp3|wav|ogg)$/i.test(rawName)) {
    return res.status(400).json({ error: "Invalid media filename" });
  }
  const resolved = path.resolve(UPLOADS_DIR, rawName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: "Media file not found" });
  }
  const ext = path.extname(resolved).toLowerCase();
  res.setHeader("Content-Type", EXT_TO_MIME[ext] || "application/octet-stream");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.sendFile(resolved);
});

// Upload image / video / audio as base64 JSON payload (strict size + MIME check)
apiRouter.post(
  "/upload",
  express.json({ limit: "30mb" }),
  (req: Request, res: Response) => {
    try {
      const { data_url, kind } = req.body as { data_url?: string; kind?: string };
      if (!data_url || typeof data_url !== "string" || !data_url.startsWith("data:")) {
        return res.status(400).json({ error: "Expected a valid data URL upload." });
      }
      const match = data_url.match(/^data:([a-z0-9/+-]+);base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) {
        return res.status(400).json({ error: "Malformed upload payload." });
      }
      const mime = match[1].toLowerCase();
      const ext = SAFE_EXTENSIONS[mime];
      if (!ext) {
        return res.status(400).json({ error: `Unsupported file type: ${mime}` });
      }
      if (kind === "image" && !mime.startsWith("image/")) {
        return res.status(400).json({ error: "Please upload an image file (JPG, PNG, or WebP)." });
      }
      if (kind === "audio" && !mime.startsWith("audio/")) {
        return res.status(400).json({ error: "Please upload an audio file (MP3, WAV, or OGG)." });
      }
      const buffer = Buffer.from(match[2], "base64");
      const maxBytes = mime.startsWith("video/") ? 22 * 1024 * 1024 : 12 * 1024 * 1024;
      if (buffer.length > maxBytes) {
        return res.status(413).json({ error: "File exceeds studio upload limit." });
      }
      const url = saveUploadBuffer(buffer, ext);
      return res.json({
        url,
        mime,
        media_type: mime.startsWith("video/")
          ? "video"
          : mime.startsWith("audio/")
          ? "audio"
          : "image",
        size: buffer.length,
      });
    } catch (err) {
      return handleError(res, err);
    }
  }
);

// Provider status & stats
apiRouter.get("/providers/status", (_req: Request, res: Response) => {
  const dramaCount = (db.prepare("SELECT COUNT(*) as c FROM dramas").get() as { c: number }).c;
  const characterCount = (db.prepare("SELECT COUNT(*) as c FROM characters").get() as { c: number }).c;
  const episodeCount = (db.prepare("SELECT COUNT(*) as c FROM episodes").get() as { c: number }).c;
  const sceneCount = (db.prepare("SELECT COUNT(*) as c FROM scenes").get() as { c: number }).c;
  const voicedCount = (
    db.prepare("SELECT COUNT(*) as c FROM dialogues WHERE audio_status = 'generated'").get() as {
      c: number;
    }
  ).c;
  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }
  return res.json({
    providers: getProviderStatuses(),
    database: {
      engine: "SQLite (better-sqlite3, WAL)",
      size_bytes: dbSizeBytes,
      dramas: dramaCount,
      characters: characterCount,
      episodes: episodeCount,
      scenes: sceneCount,
      voiced_lines: voicedCount,
    },
  });
});

// Settings
apiRouter.get("/settings", (_req: Request, res: Response) => {
  return res.json(getSettingsMap());
});

apiRouter.put("/settings", (req: Request, res: Response) => {
  try {
    const parsed = updateSettingsSchema.parse(req.body);
    const now = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    );
    for (const [key, value] of Object.entries(parsed)) {
      if (value !== undefined) {
        stmt.run(key, String(value), now);
      }
    }
    return res.json(getSettingsMap());
  } catch (err) {
    return handleError(res, err);
  }
});

// Dramas CRUD
apiRouter.get("/dramas", (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT d.*,
        (SELECT COUNT(*) FROM characters c WHERE c.drama_id = d.id) as character_count,
        (SELECT COUNT(*) FROM episodes e WHERE e.drama_id = d.id) as episode_count,
        (SELECT COUNT(*) FROM scenes s WHERE s.drama_id = d.id) as scene_count
       FROM dramas d
       ORDER BY d.updated_at DESC`
    )
    .all();
  return res.json(rows);
});

apiRouter.get("/dramas/:id", (req: Request, res: Response) => {
  const id = getParamId(req);
  const drama = db.prepare("SELECT * FROM dramas WHERE id = ?").get(id);
  if (!drama) return res.status(404).json({ error: "Drama project not found." });

  const characters = db
    .prepare("SELECT * FROM characters WHERE drama_id = ? ORDER BY created_at ASC")
    .all(id);
  const episodes = db
    .prepare("SELECT * FROM episodes WHERE drama_id = ? ORDER BY episode_number ASC")
    .all(id) as Array<{ id: string }>;

  const scenesStmt = db.prepare(
    "SELECT * FROM scenes WHERE episode_id = ? ORDER BY scene_order ASC, created_at ASC"
  );
  const dialoguesStmt = db.prepare(
    "SELECT * FROM dialogues WHERE scene_id = ? ORDER BY line_order ASC, created_at ASC"
  );

  const hydratedEpisodes = episodes.map((ep) => {
    const scenes = scenesStmt.all(ep.id) as Array<{ id: string }>;
    const hydratedScenes = scenes.map((sc) => ({
      ...sc,
      dialogues: dialoguesStmt.all(sc.id),
    }));
    return { ...ep, scenes: hydratedScenes };
  });

  return res.json({
    ...drama,
    characters,
    episodes: hydratedEpisodes,
  });
});

apiRouter.post("/dramas", (req: Request, res: Response) => {
  try {
    const parsed = createDramaSchema.parse(req.body);
    const id = `drama_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO dramas (
        id, title, chinese_title, genre, tone, format_type, target_episodes,
        setting_era, logline, synopsis, themes, visual_style, default_language,
        cover_image, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      parsed.title,
      parsed.chinese_title,
      parsed.genre,
      parsed.tone,
      parsed.format_type,
      parsed.target_episodes,
      parsed.setting_era,
      parsed.logline,
      parsed.synopsis,
      parsed.themes,
      parsed.visual_style,
      parsed.default_language,
      parsed.cover_image,
      parsed.status,
      now,
      now
    );
    const created = db.prepare("SELECT * FROM dramas WHERE id = ?").get(id);
    return res.status(201).json(created);
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.put("/dramas/:id", (req: Request, res: Response) => {
  try {
    const id = getParamId(req);
    const existing = db.prepare("SELECT * FROM dramas WHERE id = ?").get(id);
    if (!existing) return res.status(404).json({ error: "Drama project not found." });

    const parsed = updateDramaSchema.parse(req.body);
    const updates = { ...existing, ...parsed, updated_at: new Date().toISOString() } as Record<
      string,
      unknown
    >;
    db.prepare(
      `UPDATE dramas SET
        title = ?, chinese_title = ?, genre = ?, tone = ?, format_type = ?,
        target_episodes = ?, setting_era = ?, logline = ?, synopsis = ?, themes = ?,
        visual_style = ?, default_language = ?, cover_image = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      updates.title,
      updates.chinese_title,
      updates.genre,
      updates.tone,
      updates.format_type,
      updates.target_episodes,
      updates.setting_era,
      updates.logline,
      updates.synopsis,
      updates.themes,
      updates.visual_style,
      updates.default_language,
      updates.cover_image,
      updates.status,
      updates.updated_at,
      id
    );
    return res.json(db.prepare("SELECT * FROM dramas WHERE id = ?").get(id));
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.delete("/dramas/:id", (req: Request, res: Response) => {
  const id = getParamId(req);
  const existing = db.prepare("SELECT * FROM dramas WHERE id = ?").get(id) as
    | { cover_image?: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: "Drama project not found." });

  const portraits = db
    .prepare("SELECT portrait_url FROM characters WHERE drama_id = ?")
    .all(id) as Array<{ portrait_url: string }>;
  const sceneMedia = db
    .prepare("SELECT media_url FROM scenes WHERE drama_id = ?")
    .all(id) as Array<{ media_url: string }>;
  const audioFiles = db
    .prepare(
      `SELECT d.audio_path FROM dialogues d
       JOIN scenes s ON d.scene_id = s.id WHERE s.drama_id = ?`
    )
    .all(id) as Array<{ audio_path: string }>;

  db.prepare("DELETE FROM dramas WHERE id = ?").run(id);

  if (existing.cover_image) removeMediaIfLocal(existing.cover_image);
  portraits.forEach((p) => removeMediaIfLocal(p.portrait_url));
  sceneMedia.forEach((s) => removeMediaIfLocal(s.media_url));
  audioFiles.forEach((a) => removeMediaIfLocal(a.audio_path));

  return res.json({ deleted: true, id });
});

// Characters CRUD
apiRouter.get("/characters", (req: Request, res: Response) => {
  const dramaId = typeof req.query.drama_id === "string" ? req.query.drama_id : "";
  if (dramaId) {
    return res.json(
      db
        .prepare("SELECT * FROM characters WHERE drama_id = ? ORDER BY created_at ASC")
        .all(dramaId)
    );
  }
  return res.json(
    db
      .prepare(
        `SELECT c.*, d.title as drama_title FROM characters c
         LEFT JOIN dramas d ON c.drama_id = d.id
         ORDER BY c.updated_at DESC`
      )
      .all()
  );
});

apiRouter.post("/characters", (req: Request, res: Response) => {
  try {
    const parsed = createCharacterSchema.parse(req.body);
    const dramaExists = db.prepare("SELECT id FROM dramas WHERE id = ?").get(parsed.drama_id);
    if (!dramaExists) return res.status(404).json({ error: "Selected drama does not exist." });

    const id = `char_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    const consistencyPrompt =
      parsed.consistency_prompt ||
      buildConsistencyPrompt({
        name: parsed.name,
        gender: parsed.gender,
        age: parsed.age,
        role: parsed.role,
        appearance: parsed.appearance,
        clothing: parsed.clothing,
      });

    db.prepare(
      `INSERT INTO characters (
        id, drama_id, name, chinese_name, gender, age, role, personality,
        appearance, clothing, backstory, voice_name, voice_language, voice_style,
        portrait_url, portrait_source, consistency_prompt, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      parsed.drama_id,
      parsed.name,
      parsed.chinese_name,
      parsed.gender,
      parsed.age,
      parsed.role,
      parsed.personality,
      parsed.appearance,
      parsed.clothing,
      parsed.backstory,
      parsed.voice_name,
      parsed.voice_language,
      parsed.voice_style,
      parsed.portrait_url,
      parsed.portrait_source,
      consistencyPrompt,
      now,
      now
    );
    db.prepare("UPDATE dramas SET updated_at = ? WHERE id = ?").run(now, parsed.drama_id);
    return res.status(201).json(db.prepare("SELECT * FROM characters WHERE id = ?").get(id));
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.put("/characters/:id", (req: Request, res: Response) => {
  try {
    const id = getParamId(req);
    const existing = db.prepare("SELECT * FROM characters WHERE id = ?").get(id) as
      | Record<string, string>
      | undefined;
    if (!existing) return res.status(404).json({ error: "Character not found." });

    const parsed = updateCharacterSchema.parse(req.body);
    const merged = { ...existing, ...parsed };
    const consistencyPrompt =
      parsed.consistency_prompt !== undefined && parsed.consistency_prompt.trim()
        ? parsed.consistency_prompt
        : buildConsistencyPrompt({
            name: String(merged.name),
            gender: String(merged.gender),
            age: String(merged.age),
            role: String(merged.role),
            appearance: String(merged.appearance),
            clothing: String(merged.clothing),
          });
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE characters SET
        name = ?, chinese_name = ?, gender = ?, age = ?, role = ?, personality = ?,
        appearance = ?, clothing = ?, backstory = ?, voice_name = ?, voice_language = ?,
        voice_style = ?, portrait_url = ?, portrait_source = ?, consistency_prompt = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      merged.name,
      merged.chinese_name,
      merged.gender,
      merged.age,
      merged.role,
      merged.personality,
      merged.appearance,
      merged.clothing,
      merged.backstory,
      merged.voice_name,
      merged.voice_language,
      merged.voice_style,
      merged.portrait_url,
      merged.portrait_source,
      consistencyPrompt,
      now,
      id
    );
    db.prepare("UPDATE dramas SET updated_at = ? WHERE id = ?").run(now, existing.drama_id);
    return res.json(db.prepare("SELECT * FROM characters WHERE id = ?").get(id));
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.delete("/characters/:id", (req: Request, res: Response) => {
  const id = getParamId(req);
  const existing = db
    .prepare("SELECT portrait_url FROM characters WHERE id = ?")
    .get(id) as { portrait_url?: string } | undefined;
  if (!existing) return res.status(404).json({ error: "Character not found." });
  db.prepare("DELETE FROM characters WHERE id = ?").run(id);
  if (existing.portrait_url) removeMediaIfLocal(existing.portrait_url);
  return res.json({ deleted: true, id });
});

// Episodes CRUD
apiRouter.post("/episodes", (req: Request, res: Response) => {
  try {
    const parsed = createEpisodeSchema.parse(req.body);
    const dramaExists = db.prepare("SELECT id FROM dramas WHERE id = ?").get(parsed.drama_id);
    if (!dramaExists) return res.status(404).json({ error: "Drama project not found." });
    const id = `ep_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO episodes (
        id, drama_id, episode_number, title, description, status,
        bg_music_track, bg_music_volume, aspect_ratio, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      parsed.drama_id,
      parsed.episode_number,
      parsed.title,
      parsed.description,
      parsed.status,
      parsed.bg_music_track,
      parsed.bg_music_volume,
      parsed.aspect_ratio,
      now,
      now
    );
    db.prepare("UPDATE dramas SET updated_at = ? WHERE id = ?").run(now, parsed.drama_id);
    return res.status(201).json({
      ...(db.prepare("SELECT * FROM episodes WHERE id = ?").get(id) as object),
      scenes: [],
    });
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.put("/episodes/:id", (req: Request, res: Response) => {
  try {
    const id = getParamId(req);
    const existing = db.prepare("SELECT * FROM episodes WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) return res.status(404).json({ error: "Episode not found." });

    const parsed = updateEpisodeSchema.parse(req.body);
    const merged = { ...existing, ...parsed };
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE episodes SET
        episode_number = ?, title = ?, description = ?, status = ?,
        bg_music_track = ?, bg_music_volume = ?, aspect_ratio = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      merged.episode_number,
      merged.title,
      merged.description,
      merged.status,
      merged.bg_music_track,
      merged.bg_music_volume,
      merged.aspect_ratio,
      now,
      id
    );
    return res.json(db.prepare("SELECT * FROM episodes WHERE id = ?").get(id));
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.delete("/episodes/:id", (req: Request, res: Response) => {
  const id = getParamId(req);
  const existing = db.prepare("SELECT id FROM episodes WHERE id = ?").get(id);
  if (!existing) return res.status(404).json({ error: "Episode not found." });
  const scenes = db.prepare("SELECT media_url FROM scenes WHERE episode_id = ?").all(id) as Array<{
    media_url: string;
  }>;
  const audios = db
    .prepare(
      `SELECT d.audio_path FROM dialogues d
       JOIN scenes s ON d.scene_id = s.id WHERE s.episode_id = ?`
    )
    .all(id) as Array<{ audio_path: string }>;
  db.prepare("DELETE FROM episodes WHERE id = ?").run(id);
  scenes.forEach((s) => removeMediaIfLocal(s.media_url));
  audios.forEach((a) => removeMediaIfLocal(a.audio_path));
  return res.json({ deleted: true, id });
});

// Scenes CRUD
apiRouter.post("/scenes", (req: Request, res: Response) => {
  try {
    const parsed = createSceneSchema.parse(req.body);
    const ep = db.prepare("SELECT id FROM episodes WHERE id = ?").get(parsed.episode_id);
    if (!ep) return res.status(404).json({ error: "Episode not found." });

    const id = `scene_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO scenes (
        id, episode_id, drama_id, scene_order, title, location, time_of_day, mood,
        narration, description, camera_direction, visual_prompt, duration_seconds,
        transition_type, media_url, media_type, media_status, bg_music_note, sfx_note,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      parsed.episode_id,
      parsed.drama_id,
      parsed.scene_order,
      parsed.title,
      parsed.location,
      parsed.time_of_day,
      parsed.mood,
      parsed.narration,
      parsed.description,
      parsed.camera_direction,
      parsed.visual_prompt,
      parsed.duration_seconds,
      parsed.transition_type,
      parsed.media_url,
      parsed.media_type,
      parsed.media_status,
      parsed.bg_music_note,
      parsed.sfx_note,
      now,
      now
    );
    return res.status(201).json({
      ...(db.prepare("SELECT * FROM scenes WHERE id = ?").get(id) as object),
      dialogues: [],
    });
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.put("/scenes/:id", (req: Request, res: Response) => {
  try {
    const id = getParamId(req);
    const existing = db.prepare("SELECT * FROM scenes WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) return res.status(404).json({ error: "Scene not found." });

    const parsed = updateSceneSchema.parse(req.body);
    const merged = { ...existing, ...parsed };
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE scenes SET
        scene_order = ?, title = ?, location = ?, time_of_day = ?, mood = ?,
        narration = ?, description = ?, camera_direction = ?, visual_prompt = ?,
        duration_seconds = ?, transition_type = ?, media_url = ?, media_type = ?,
        media_status = ?, bg_music_note = ?, sfx_note = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      merged.scene_order,
      merged.title,
      merged.location,
      merged.time_of_day,
      merged.mood,
      merged.narration,
      merged.description,
      merged.camera_direction,
      merged.visual_prompt,
      merged.duration_seconds,
      merged.transition_type,
      merged.media_url,
      merged.media_type,
      merged.media_status,
      merged.bg_music_note,
      merged.sfx_note,
      now,
      id
    );
    const dialogues = db
      .prepare("SELECT * FROM dialogues WHERE scene_id = ? ORDER BY line_order ASC")
      .all(id);
    return res.json({
      ...(db.prepare("SELECT * FROM scenes WHERE id = ?").get(id) as object),
      dialogues,
    });
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.put("/episodes/:id/reorder-scenes", (req: Request, res: Response) => {
  try {
    const epId = getParamId(req);
    const parsed = reorderScenesSchema.parse(req.body);
    const stmt = db.prepare(
      "UPDATE scenes SET scene_order = ?, updated_at = ? WHERE id = ? AND episode_id = ?"
    );
    const now = new Date().toISOString();
    db.transaction(() => {
      parsed.ordered_ids.forEach((sceneId, idx) => {
        stmt.run(idx + 1, now, sceneId, epId);
      });
    })();
    return res.json({ reordered: true });
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.delete("/scenes/:id", (req: Request, res: Response) => {
  const id = getParamId(req);
  const existing = db.prepare("SELECT media_url FROM scenes WHERE id = ?").get(id) as
    | { media_url?: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: "Scene not found." });
  const audios = db
    .prepare("SELECT audio_path FROM dialogues WHERE scene_id = ?")
    .all(id) as Array<{ audio_path: string }>;
  db.prepare("DELETE FROM scenes WHERE id = ?").run(id);
  if (existing.media_url) removeMediaIfLocal(existing.media_url);
  audios.forEach((a) => removeMediaIfLocal(a.audio_path));
  return res.json({ deleted: true, id });
});

// Dialogues CRUD
apiRouter.post("/dialogues", (req: Request, res: Response) => {
  try {
    const parsed = createDialogueSchema.parse(req.body);
    const scene = db.prepare("SELECT id FROM scenes WHERE id = ?").get(parsed.scene_id);
    if (!scene) return res.status(404).json({ error: "Scene not found." });

    const id = `dlg_${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO dialogues (
        id, scene_id, character_id, speaker_name, line_order, text, translation_note,
        emotion, language, audio_path, audio_mime, audio_duration_sec, audio_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'audio/wav', 0, 'none', ?)`
    ).run(
      id,
      parsed.scene_id,
      parsed.character_id,
      parsed.speaker_name,
      parsed.line_order,
      parsed.text,
      parsed.translation_note,
      parsed.emotion,
      parsed.language,
      now
    );
    return res.status(201).json(db.prepare("SELECT * FROM dialogues WHERE id = ?").get(id));
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.put("/dialogues/:id", (req: Request, res: Response) => {
  try {
    const id = getParamId(req);
    const existing = db.prepare("SELECT * FROM dialogues WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) return res.status(404).json({ error: "Dialogue line not found." });

    const parsed = updateDialogueSchema.parse(req.body);
    const merged = { ...existing, ...parsed };
    db.prepare(
      `UPDATE dialogues SET
        character_id = ?, speaker_name = ?, line_order = ?, text = ?,
        translation_note = ?, emotion = ?, language = ?
       WHERE id = ?`
    ).run(
      merged.character_id,
      merged.speaker_name,
      merged.line_order,
      merged.text,
      merged.translation_note,
      merged.emotion,
      merged.language,
      id
    );
    return res.json(db.prepare("SELECT * FROM dialogues WHERE id = ?").get(id));
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.delete("/dialogues/:id", (req: Request, res: Response) => {
  const id = getParamId(req);
  const existing = db.prepare("SELECT audio_path FROM dialogues WHERE id = ?").get(id) as
    | { audio_path?: string }
    | undefined;
  if (!existing) return res.status(404).json({ error: "Dialogue line not found." });
  db.prepare("DELETE FROM dialogues WHERE id = ?").run(id);
  if (existing.audio_path) removeMediaIfLocal(existing.audio_path);
  return res.json({ deleted: true, id });
});

// ========================
// AI Generation Endpoints
// ========================

const GENRE_COVER_MAP: Record<string, string> = {
  Wuxia: "/src/assets/images/genre_wuxia_bamboo_1798003827315.jpg",
  Xianxia: "/src/assets/images/genre_xianxia_cloud_1798003827094.jpg",
  Fantasy: "/src/assets/images/genre_xianxia_cloud_1798003827094.jpg",
  "CEO Romance": "/src/assets/images/genre_modern_ceo_1798003825809.jpg",
  "Modern Romance": "/src/assets/images/genre_modern_ceo_1798003825809.jpg",
  "Palace Intrigue": "/src/assets/images/genre_palace_lanterns_1798003826175.jpg",
  "Historical Chinese Drama": "/src/assets/images/hero_palace_courtyard_1798003823926.jpg",
  Revenge: "/src/assets/images/genre_palace_lanterns_1798003826175.jpg",
  Mystery: "/src/assets/images/genre_palace_lanterns_1798003826175.jpg",
  Romance: "/src/assets/images/hero_palace_courtyard_1798003823926.jpg",
  Comedy: "/src/assets/images/genre_modern_ceo_1798003825809.jpg",
};

apiRouter.post("/ai/generate-drama", async (req: Request, res: Response) => {
  try {
    const parsed = generateDramaSchema.parse(req.body);
    const concept = await generateDramaConcept(parsed);
    const now = new Date().toISOString();
    const dramaId = `drama_${crypto.randomUUID().slice(0, 12)}`;
    const coverImage =
      GENRE_COVER_MAP[parsed.genre] || "/src/assets/images/hero_palace_courtyard_1798003823926.jpg";

    db.transaction(() => {
      db.prepare(
        `INSERT INTO dramas (
          id, title, chinese_title, genre, tone, format_type, target_episodes,
          setting_era, logline, synopsis, themes, visual_style, default_language,
          cover_image, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?)`
      ).run(
        dramaId,
        concept.title,
        concept.chinese_title,
        parsed.genre,
        parsed.tone,
        parsed.format_type,
        parsed.target_episodes,
        concept.setting_era,
        concept.logline,
        concept.synopsis,
        concept.themes,
        concept.visual_style,
        parsed.language,
        coverImage,
        now,
        now
      );

      const insertChar = db.prepare(
        `INSERT INTO characters (
          id, drama_id, name, chinese_name, gender, age, role, personality,
          appearance, clothing, backstory, voice_name, voice_language, voice_style,
          portrait_url, portrait_source, consistency_prompt, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'none', ?, ?, ?)`
      );

      for (const ch of concept.characters) {
        insertChar.run(
          `char_${crypto.randomUUID().slice(0, 12)}`,
          dramaId,
          ch.name,
          ch.chinese_name,
          ch.gender,
          ch.age,
          ch.role,
          ch.personality,
          ch.appearance,
          ch.clothing,
          ch.backstory,
          ch.voice_name,
          parsed.language === "en-US" ? "en-US" : "zh-CN",
          ch.voice_style,
          buildConsistencyPrompt(ch),
          now,
          now
        );
      }

      const insertEp = db.prepare(
        `INSERT INTO episodes (
          id, drama_id, episode_number, title, description, status,
          bg_music_track, bg_music_volume, aspect_ratio, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'Outline', 'guzheng_mist', 0.22, ?, ?, ?)`
      );

      const aspectRatio = parsed.format_type === "Short-Form Vertical" ? "9:16" : "16:9";
      for (const ep of concept.episodes) {
        insertEp.run(
          `ep_${crypto.randomUUID().slice(0, 12)}`,
          dramaId,
          ep.episode_number,
          ep.title,
          ep.description,
          aspectRatio,
          now,
          now
        );
      }
    })();

    const drama = db.prepare("SELECT * FROM dramas WHERE id = ?").get(dramaId);
    const characters = db
      .prepare("SELECT * FROM characters WHERE drama_id = ?")
      .all(dramaId);
    const episodes = db
      .prepare("SELECT * FROM episodes WHERE drama_id = ? ORDER BY episode_number ASC")
      .all(dramaId);

    return res.status(201).json({ drama, characters, episodes });
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.post("/ai/generate-episode-script", async (req: Request, res: Response) => {
  try {
    const parsed = generateEpisodeScriptSchema.parse(req.body);
    const drama = db.prepare("SELECT * FROM dramas WHERE id = ?").get(parsed.drama_id) as
      | {
          id: string;
          title: string;
          chinese_title: string;
          genre: string;
          tone: string;
          setting_era: string;
          synopsis: string;
          visual_style: string;
          format_type: string;
          cover_image: string;
        }
      | undefined;
    if (!drama) return res.status(404).json({ error: "Drama project not found." });

    const characters = db
      .prepare("SELECT * FROM characters WHERE drama_id = ? ORDER BY created_at ASC")
      .all(parsed.drama_id) as Array<{
      id: string;
      name: string;
      chinese_name: string;
      role: string;
      personality: string;
      appearance: string;
      clothing: string;
    }>;

    const generated = await generateEpisodeScript({
      drama,
      characters,
      episode_number: parsed.episode_number,
      episode_focus: parsed.episode_focus,
      scene_count: parsed.scene_count,
      language: parsed.language,
    });

    const now = new Date().toISOString();
    let episodeId = parsed.replace_episode_id || "";

    db.transaction(() => {
      if (episodeId) {
        const epExists = db
          .prepare("SELECT id FROM episodes WHERE id = ? AND drama_id = ?")
          .get(episodeId, drama.id);
        if (!epExists) {
          episodeId = "";
        } else {
          db.prepare("DELETE FROM scenes WHERE episode_id = ?").run(episodeId);
          db.prepare(
            `UPDATE episodes SET title = ?, description = ?, status = 'Script Ready', updated_at = ? WHERE id = ?`
          ).run(generated.title, generated.description, now, episodeId);
        }
      }

      if (!episodeId) {
        episodeId = `ep_${crypto.randomUUID().slice(0, 12)}`;
        db.prepare(
          `INSERT INTO episodes (
            id, drama_id, episode_number, title, description, status,
            bg_music_track, bg_music_volume, aspect_ratio, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'Script Ready', 'guzheng_mist', 0.22, ?, ?, ?)`
        ).run(
          episodeId,
          drama.id,
          parsed.episode_number,
          generated.title,
          generated.description,
          drama.format_type === "Short-Form Vertical" ? "9:16" : "16:9",
          now,
          now
        );
      }

      const charByName = new Map<string, string>();
      characters.forEach((c) => charByName.set(c.name.toLowerCase(), c.id));

      const insertScene = db.prepare(
        `INSERT INTO scenes (
          id, episode_id, drama_id, scene_order, title, location, time_of_day, mood,
          narration, description, camera_direction, visual_prompt, duration_seconds,
          transition_type, media_url, media_type, media_status, bg_music_note, sfx_note,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'fade', '', 'none', 'unconnected', ?, ?, ?, ?)`
      );

      const insertDialogue = db.prepare(
        `INSERT INTO dialogues (
          id, scene_id, character_id, speaker_name, line_order, text, translation_note,
          emotion, language, audio_path, audio_mime, audio_duration_sec, audio_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'audio/wav', 0, 'none', ?)`
      );

      generated.scenes.forEach((sc, idx) => {
        const sceneId = `scene_${crypto.randomUUID().slice(0, 12)}`;
        insertScene.run(
          sceneId,
          episodeId,
          drama.id,
          idx + 1,
          sc.title,
          sc.location,
          sc.time_of_day,
          sc.mood,
          sc.narration,
          sc.description,
          sc.camera_direction,
          sc.visual_prompt,
          Math.min(Math.max(Math.round(sc.duration_seconds || 8), 4), 45),
          sc.bg_music_note,
          sc.sfx_note,
          now,
          now
        );

        (sc.dialogues || []).forEach((dlg, dIdx) => {
          const matchedCharId = charByName.get(dlg.speaker_name.trim().toLowerCase()) || null;
          insertDialogue.run(
            `dlg_${crypto.randomUUID().slice(0, 12)}`,
            sceneId,
            matchedCharId,
            dlg.speaker_name,
            dIdx + 1,
            dlg.text,
            dlg.translation_note || "",
            dlg.emotion || "Neutral",
            dlg.language || "en-US",
            now
          );
        });
      });

      db.prepare("UPDATE dramas SET updated_at = ? WHERE id = ?").run(now, drama.id);
    })();

    const ep = db.prepare("SELECT * FROM episodes WHERE id = ?").get(episodeId) as object;
    const scenes = db
      .prepare("SELECT * FROM scenes WHERE episode_id = ? ORDER BY scene_order ASC")
      .all(episodeId) as Array<{ id: string }>;
    const dialoguesStmt = db.prepare(
      "SELECT * FROM dialogues WHERE scene_id = ? ORDER BY line_order ASC"
    );

    return res.status(201).json({
      ...ep,
      scenes: scenes.map((s) => ({ ...s, dialogues: dialoguesStmt.all(s.id) })),
    });
  } catch (err) {
    return handleError(res, err);
  }
});

apiRouter.post("/ai/regenerate-scene", async (req: Request, res: Response) => {
  try {
    const parsed = regenerateSceneSchema.parse(req.body);
    const scene = db.prepare("SELECT * FROM scenes WHERE id = ?").get(parsed.scene_id) as
      | {
          id: string;
          drama_id: string;
          title: string;
          location: string;
          time_of_day: string;
          mood: string;
          description: string;
          narration: string;
        }
      | undefined;
    if (!scene) return res.status(404).json({ error: "Scene not found." });

    const drama = db.prepare("SELECT title, genre FROM dramas WHERE id = ?").get(scene.drama_id) as {
      title: string;
      genre: string;
    };
    const characters = db
      .prepare("SELECT id, name, role, appearance, clothing FROM characters WHERE drama_id = ?")
      .all(scene.drama_id) as Array<{
      id: string;
      name: string;
      role: string;
      appearance: string;
      clothing: string;
    }>;

    const rewritten = await regenerateSingleScene({
      dramaTitle: drama.title,
      genre: drama.genre,
      scene,
      characters,
      instructions: parsed.instructions,
      language: parsed.language,
    });

    const now = new Date().toISOString();
    const charByName = new Map<string, string>();
    characters.forEach((c) => charByName.set(c.name.toLowerCase(), c.id));

    db.transaction(() => {
      db.prepare(
        `UPDATE scenes SET
          title = ?, location = ?, time_of_day = ?, mood = ?, narration = ?,
          description = ?, camera_direction = ?, visual_prompt = ?,
          duration_seconds = ?, bg_music_note = ?, sfx_note = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        rewritten.title,
        rewritten.location,
        rewritten.time_of_day,
        rewritten.mood,
        rewritten.narration,
        rewritten.description,
        rewritten.camera_direction,
        rewritten.visual_prompt,
        Math.min(Math.max(Math.round(rewritten.duration_seconds || 8), 4), 45),
        rewritten.bg_music_note,
        rewritten.sfx_note,
        now,
        scene.id
      );
      db.prepare("DELETE FROM dialogues WHERE scene_id = ?").run(scene.id);
      const insertDialogue = db.prepare(
        `INSERT INTO dialogues (
          id, scene_id, character_id, speaker_name, line_order, text, translation_note,
          emotion, language, audio_path, audio_mime, audio_duration_sec, audio_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'audio/wav', 0, 'none', ?)`
      );
      (rewritten.dialogues || []).forEach((dlg, idx) => {
        insertDialogue.run(
          `dlg_${crypto.randomUUID().slice(0, 12)}`,
          scene.id,
          charByName.get(dlg.speaker_name.trim().toLowerCase()) || null,
          dlg.speaker_name,
          idx + 1,
          dlg.text,
          dlg.translation_note || "",
          dlg.emotion || "Neutral",
          dlg.language || "en-US",
          now
        );
      });
    })();

    const updated = db.prepare("SELECT * FROM scenes WHERE id = ?").get(scene.id) as object;
    const dialogues = db
      .prepare("SELECT * FROM dialogues WHERE scene_id = ? ORDER BY line_order ASC")
      .all(scene.id);
    return res.json({ ...updated, dialogues });
  } catch (err) {
    return handleError(res, err);
  }
});

// Real AI Voice Synthesis (Gemini 3.8 Flash Lite TTS — free tier compatible)
apiRouter.post("/ai/generate-voice", async (req: Request, res: Response) => {
  try {
    const parsed = generateVoiceSchema.parse(req.body);
    const { wavBuffer, mimeType, estimatedSeconds } = await synthesizeSpeechWav({
      text: parsed.text,
      voice_name: parsed.voice_name,
      language: parsed.language,
      style: parsed.style,
    });
    const audioUrl = saveUploadBuffer(wavBuffer, ".wav");

    if (parsed.dialogue_id) {
      const existing = db
        .prepare("SELECT audio_path FROM dialogues WHERE id = ?")
        .get(parsed.dialogue_id) as { audio_path?: string } | undefined;
      if (existing) {
        if (existing.audio_path) removeMediaIfLocal(existing.audio_path);
        db.prepare(
          `UPDATE dialogues SET audio_path = ?, audio_mime = ?, audio_duration_sec = ?, audio_status = 'generated'
           WHERE id = ?`
        ).run(audioUrl, mimeType, estimatedSeconds, parsed.dialogue_id);
      }
    }

    return res.json({
      audio_url: audioUrl,
      mime_type: mimeType,
      duration_seconds: estimatedSeconds,
      voice_name: parsed.voice_name,
      language: parsed.language,
    });
  } catch (err) {
    return handleError(res, err);
  }
});

// Modular Paid Media Provider Adapters (honestly report when not connected — never fake!)
apiRouter.post("/ai/image", (_req: Request, res: Response) => {
  if (!isPaidMediaEnabled()) {
    return res.status(503).json({
      connected: false,
      provider: "Gemini 3.1 Flash Lite Image",
      error:
        "AI Character Portrait generation is not connected on this free-tier setup. You can upload a portrait image directly, or enable a billing-supported provider on the server (ENABLE_PAID_MEDIA_MODELS=true).",
    });
  }
  return res.status(501).json({
    connected: false,
    provider: "Gemini 3.1 Flash Lite Image",
    error: "Adapter flag is enabled, ready to wire your selected image generation account.",
  });
});

apiRouter.post("/ai/video", (_req: Request, res: Response) => {
  if (!isPaidMediaEnabled()) {
    return res.status(503).json({
      connected: false,
      provider: "Gemini Omni 1.2 Flash",
      error:
        "AI Video Scene generation is not connected on this free-tier setup. Copy the scene's character-consistent prompt for any external video tool, upload generated clips directly into the scene, or export a real assembled WebM video from the Video Editor.",
    });
  }
  return res.status(501).json({
    connected: false,
    provider: "Gemini Omni 1.2 Flash",
    error: "Adapter flag is enabled, ready to wire your selected video generation account.",
  });
});

apiRouter.post("/ai/music", (_req: Request, res: Response) => {
  if (!isPaidMediaEnabled()) {
    return res.status(503).json({
      connected: false,
      provider: "Lyria 4",
      error:
        "AI Music generation is not connected on this free-tier setup. Use the built-in procedural Chinese ambient synth presets or upload an MP3/WAV music track inside the Video Editor.",
    });
  }
  return res.status(501).json({
    connected: false,
    provider: "Lyria 4",
    error: "Adapter flag is enabled, ready to wire your selected music generation account.",
  });
});
