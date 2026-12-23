import Database from "better-sqlite3";
import crypto from "crypto";
import fs from "fs";
import path from "path";

export const DATA_DIR = path.resolve(process.cwd(), "data");
export const UPLOADS_DIR = path.resolve(DATA_DIR, "uploads");
export const DB_PATH = path.resolve(DATA_DIR, "studio.db");

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS dramas (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      chinese_title TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'Cinematic & Emotional',
      format_type TEXT NOT NULL DEFAULT 'Television Series',
      target_episodes INTEGER NOT NULL DEFAULT 12,
      setting_era TEXT NOT NULL DEFAULT '',
      logline TEXT NOT NULL DEFAULT '',
      synopsis TEXT NOT NULL DEFAULT '',
      themes TEXT NOT NULL DEFAULT '',
      visual_style TEXT NOT NULL DEFAULT '',
      default_language TEXT NOT NULL DEFAULT 'bilingual',
      cover_image TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      drama_id TEXT NOT NULL,
      name TEXT NOT NULL,
      chinese_name TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'Female',
      age TEXT NOT NULL DEFAULT '24',
      role TEXT NOT NULL DEFAULT 'Supporting Character',
      personality TEXT NOT NULL DEFAULT '',
      appearance TEXT NOT NULL DEFAULT '',
      clothing TEXT NOT NULL DEFAULT '',
      backstory TEXT NOT NULL DEFAULT '',
      voice_name TEXT NOT NULL DEFAULT 'Kore',
      voice_language TEXT NOT NULL DEFAULT 'zh-CN',
      voice_style TEXT NOT NULL DEFAULT 'Poised, expressive drama performance',
      portrait_url TEXT NOT NULL DEFAULT '',
      portrait_source TEXT NOT NULL DEFAULT 'none',
      consistency_prompt TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (drama_id) REFERENCES dramas(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS episodes (
      id TEXT PRIMARY KEY,
      drama_id TEXT NOT NULL,
      episode_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Outline',
      bg_music_track TEXT NOT NULL DEFAULT 'guzheng_mist',
      bg_music_volume REAL NOT NULL DEFAULT 0.22,
      aspect_ratio TEXT NOT NULL DEFAULT '16:9',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (drama_id) REFERENCES dramas(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      episode_id TEXT NOT NULL,
      drama_id TEXT NOT NULL,
      scene_order INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      time_of_day TEXT NOT NULL DEFAULT 'Night',
      mood TEXT NOT NULL DEFAULT 'Tense',
      narration TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      camera_direction TEXT NOT NULL DEFAULT '',
      visual_prompt TEXT NOT NULL DEFAULT '',
      duration_seconds REAL NOT NULL DEFAULT 8,
      transition_type TEXT NOT NULL DEFAULT 'fade',
      media_url TEXT NOT NULL DEFAULT '',
      media_type TEXT NOT NULL DEFAULT 'none',
      media_status TEXT NOT NULL DEFAULT 'unconnected',
      bg_music_note TEXT NOT NULL DEFAULT '',
      sfx_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (episode_id) REFERENCES episodes(id) ON DELETE CASCADE,
      FOREIGN KEY (drama_id) REFERENCES dramas(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS dialogues (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL,
      character_id TEXT,
      speaker_name TEXT NOT NULL,
      line_order INTEGER NOT NULL DEFAULT 1,
      text TEXT NOT NULL,
      translation_note TEXT NOT NULL DEFAULT '',
      emotion TEXT NOT NULL DEFAULT 'Neutral',
      language TEXT NOT NULL DEFAULT 'en-US',
      audio_path TEXT NOT NULL DEFAULT '',
      audio_mime TEXT NOT NULL DEFAULT 'audio/wav',
      audio_duration_sec REAL NOT NULL DEFAULT 0,
      audio_status TEXT NOT NULL DEFAULT 'none',
      created_at TEXT NOT NULL,
      FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE,
      FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_characters_drama ON characters(drama_id);
    CREATE INDEX IF NOT EXISTS idx_episodes_drama ON episodes(drama_id);
    CREATE INDEX IF NOT EXISTS idx_scenes_episode ON scenes(episode_id);
    CREATE INDEX IF NOT EXISTS idx_dialogues_scene ON dialogues(scene_id);
  `);

  const now = new Date().toISOString();
  const defaultSettings: Record<string, string> = {
    default_language: "bilingual",
    default_format: "Television Series",
    default_aspect_ratio: "16:9",
    subtitle_style: "classic-gold",
    export_resolution: "720p",
    preferred_music_preset: "guzheng_mist",
  };

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v, now);
  }

  seedStarterProjectIfEmpty();
}

export function buildConsistencyPrompt(char: {
  name: string;
  gender: string;
  age: string;
  role: string;
  appearance: string;
  clothing: string;
}): string {
  const parts = [
    `Realistic Chinese actor, ${char.gender}, age ${char.age}`,
    char.role ? `portraying ${char.role}` : "",
    char.appearance,
    char.clothing ? `wearing ${char.clothing}` : "",
    "cinematic Chinese television drama lighting, consistent face and hairstyle across scenes, 35mm film grain",
  ].filter(Boolean);
  return parts.join(", ");
}

function seedStarterProjectIfEmpty(): void {
  const countRow = db.prepare("SELECT COUNT(*) as count FROM dramas").get() as { count: number };
  if (countRow.count > 0) return;

  const now = new Date().toISOString();
  const dramaId = "drama_vermilion_seal";

  db.transaction(() => {
    db.prepare(
      `INSERT INTO dramas (
        id, title, chinese_title, genre, tone, format_type, target_episodes,
        setting_era, logline, synopsis, themes, visual_style, default_language,
        cover_image, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      dramaId,
      "Embers of the Vermilion Seal",
      "朱印余烬",
      "Palace Intrigue",
      "Suspenseful, Poetic & Romantic",
      "Television Series",
      16,
      "Late Imperial Dynasty (Fictionalized)",
      "When an exiled imperial archivist returns to the forbidden court disguised as a palace chronicler, she discovers the vermilion jade seal forged to destroy her family is now resting in the Regent's sleeve.",
      "Seven years after the Great Lantern Fire condemned the Shen household, Shen Qinglan re-enters the Imperial Court under the name Lin Wan. Assigned to record the private decrees of Prince Regent Xiao Jingchen, she expects a ruthless tyrant—instead she uncovers a secret war over the throne waged in poisoned tea, coded memorials, and whispered alliances. As rival consorts tighten their nets before the Autumn Equinox, Qinglan and Jingchen must decide whether truth is worth burning the palace they promised to protect.",
      "Justice vs. Loyalty, Memory, Forbidden Trust, Power",
      "Vermilion lacquered pillars, rain-slicked dark flagstones, warm candlelit silk lanterns, deep obsidian shadows, gold embroidery highlights",
      "bilingual",
      "/src/assets/images/hero_palace_courtyard_1798003823926.jpg",
      "In Production",
      now,
      now
    );

    const char1Id = "char_shen_qinglan";
    const char2Id = "char_xiao_jingchen";
    const char3Id = "char_consort_su";

    const chars = [
      {
        id: char1Id,
        name: "Shen Qinglan",
        chinese_name: "沈清岚",
        gender: "Female",
        age: "23",
        role: "Main Lead (Female)",
        personality: "Composed, observant, razor-sharp memory, quietly fiercely loyal.",
        appearance: "Almond-shaped dark eyes, porcelain complexion, long ink-black hair pinned neatly with a single white jade hairpin, serene yet resolute gaze.",
        clothing: "Muted ivory and pale crimson layered Hanfu robes of an imperial archivist, delicate gold-thread cuff trim, woven silk sash.",
        backstory: "Sole surviving daughter of the former Imperial Censor, trained in calligraphy and court ciphers before escaping the Lantern Fire.",
        voice_name: "Kore",
        voice_language: "zh-CN",
        voice_style: "Calm, measured, quietly commanding Mandarin palace tone",
      },
      {
        id: char2Id,
        name: "Xiao Jingchen",
        chinese_name: "萧景沉",
        gender: "Male",
        age: "28",
        role: "Main Lead (Male)",
        personality: "Stoic, calculating, deeply guarded, secretly protects the innocent beneath an icy exterior.",
        appearance: "Sharp sculpted jawline, tall composed posture, dark brows, brooding intelligent eyes, sleek half-up black hair clasped with an obsidian dragon crown.",
        clothing: "Obsidian black silk court robe embroidered with understated antique gold cloud motifs and a deep vermilion inner collar.",
        backstory: "The Emperor's younger brother appointed Regent after a bloody border campaign; suspected by the court of coveting the throne.",
        voice_name: "Charon",
        voice_language: "zh-CN",
        voice_style: "Deep, resonant, restrained baritone with subtle tension",
      },
      {
        id: char3Id,
        name: "Noble Consort Su",
        chinese_name: "苏贵妃",
        gender: "Female",
        age: "26",
        role: "Villain",
        personality: "Graceful, charming in public, ruthless strategist who treats court life as a game of weiqi.",
        appearance: "Striking phoenix eyes, poised regal smile, elaborate upswept hairstyle adorned with gilded red-enamel phoenix hairpins.",
        clothing: "Opulent deep crimson satin palace gown draped with golden brocade capelet and carved jade pendants.",
        backstory: "Daughter of the Chancellor; orchestrates rumors inside the inner palace to keep the Empress's faction divided.",
        voice_name: "Zephyr",
        voice_language: "zh-CN",
        voice_style: "Velvety, poised, laced with subtle irony",
      },
    ];

    const insertChar = db.prepare(
      `INSERT INTO characters (
        id, drama_id, name, chinese_name, gender, age, role, personality,
        appearance, clothing, backstory, voice_name, voice_language, voice_style,
        portrait_url, portrait_source, consistency_prompt, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const c of chars) {
      insertChar.run(
        c.id,
        dramaId,
        c.name,
        c.chinese_name,
        c.gender,
        c.age,
        c.role,
        c.personality,
        c.appearance,
        c.clothing,
        c.backstory,
        c.voice_name,
        c.voice_language,
        c.voice_style,
        "",
        "none",
        buildConsistencyPrompt(c),
        now,
        now
      );
    }

    const ep1Id = "ep_vermilion_1";
    const ep2Id = "ep_vermilion_2";

    db.prepare(
      `INSERT INTO episodes (
        id, drama_id, episode_number, title, description, status, bg_music_track, bg_music_volume, aspect_ratio, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      ep1Id,
      dramaId,
      1,
      "Rain Over the Lantern Gallery",
      "A newly recruited archivist arrives during a sudden twilight storm and catches sight of the missing vermilion seal inside the Regent's private corridor.",
      "Script Ready",
      "guzheng_mist",
      0.24,
      "16:9",
      now,
      now
    );

    db.prepare(
      `INSERT INTO episodes (
        id, drama_id, episode_number, title, description, status, bg_music_track, bg_music_volume, aspect_ratio, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      ep2Id,
      dramaId,
      2,
      "The Tea That Remembered",
      "During Noble Consort Su's midnight banquet, Shen Qinglan decodes a hidden watermark on a tea scroll before the Regent's guards close the gates.",
      "Outline",
      "midnight_flute",
      0.22,
      "16:9",
      now,
      now
    );

    const scene1Id = "scene_vermilion_1_1";
    const scene2Id = "scene_vermilion_1_2";
    const scene3Id = "scene_vermilion_2_1";

    const insertScene = db.prepare(
      `INSERT INTO scenes (
        id, episode_id, drama_id, scene_order, title, location, time_of_day, mood,
        narration, description, camera_direction, visual_prompt, duration_seconds,
        transition_type, media_url, media_type, media_status, bg_music_note, sfx_note,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertScene.run(
      scene1Id,
      ep1Id,
      dramaId,
      1,
      "Return to the Forbidden Gate",
      "Imperial Palace Courtyard",
      "Twilight",
      "Solemn & Suspenseful",
      "Seven winters turned ash into ink. Beneath the same vermilion eaves, no ghost returns without a debt to settle.",
      "Warm silk lanterns flicker against rain-dark flagstones as palace guards stand motionless. Shen Qinglan pauses at the threshold holding a lacquered scroll case, eyes fixed on the gilded pavilion ahead.",
      "Slow wide push-in across wet courtyard stones, tilting up to the towering red pillars.",
      "Realistic Chinese historical drama still, twilight palace courtyard after rain, vermilion pillars, glowing silk lanterns, lone young woman in ivory archivist hanfu seen from medium distance, 35mm anamorphic cinema.",
      9,
      "fade",
      "/src/assets/images/hero_palace_courtyard_1798003823926.jpg",
      "image",
      "uploaded",
      "Low resonant guzheng harmonic with distant gong swell",
      "Gentle rain on tiled roofs, silk lantern creaking in wind",
      now,
      now
    );

    insertScene.run(
      scene2Id,
      ep1Id,
      dramaId,
      2,
      "Shadows in the Crimson Gallery",
      "East Imperial Gallery",
      "Night",
      "Tense & Intimate",
      "Some secrets are kept behind locked gates. Others walk openly beneath ten thousand lanterns.",
      "Along the symmetrical corridor lined with crimson lanterns, Prince Regent Xiao Jingchen steps out from behind the carved ebony screen, blocking Qinglan's path as candlelight catches the jade seal at his waist.",
      "Steady tracking shot down the lantern corridor ending in an intense over-the-shoulder two-shot.",
      "Cinematic Chinese palace corridor at night, rows of glowing crimson lanterns with gold tassels, stoic Chinese prince in obsidian and gold embroidered robe confronting poised young archivist woman, shallow depth of field.",
      10,
      "dissolve",
      "/src/assets/images/genre_palace_lanterns_1798003826175.jpg",
      "image",
      "uploaded",
      "Minimal erhu undertone building subtle tension",
      "Soft measured footsteps on stone, rustle of heavy silk robes",
      now,
      now
    );

    insertScene.run(
      scene3Id,
      ep2Id,
      dramaId,
      1,
      "The Consort's Midnight Warning",
      "Jade Cloud Pavilion",
      "Dawn",
      "Poetic & Ominous",
      "At sunrise, every gilded smile hides a blade polished overnight.",
      "High above the morning mist, Noble Consort Su pours amber tea overlooking the valley while Qinglan silently studies the watermark beneath the parchment.",
      "Sweeping establishing crane shot pulling toward the pavilion terrace.",
      "Traditional Chinese cliffside jade and gold pavilion above a sea of clouds at golden sunrise, layered Karst mountains, prestige historical drama aesthetic.",
      8,
      "fade",
      "/src/assets/images/genre_xianxia_cloud_1798003827094.jpg",
      "image",
      "uploaded",
      "Airy bamboo flute melody over gentle chimes",
      "Porcelain teacup tapping softly, faint morning breeze",
      now,
      now
    );

    const insertDialogue = db.prepare(
      `INSERT INTO dialogues (
        id, scene_id, character_id, speaker_name, line_order, text, translation_note,
        emotion, language, audio_path, audio_mime, audio_duration_sec, audio_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'audio/wav', 0, 'none', ?)`
    );

    insertDialogue.run(
      crypto.randomUUID(),
      scene1Id,
      char1Id,
      "Shen Qinglan",
      1,
      "这宫墙里的雨，七年了，还是这么冷。",
      "The rain inside these palace walls is still just as cold after seven years.",
      "Quiet Resolve",
      "zh-CN",
      now
    );

    insertDialogue.run(
      crypto.randomUUID(),
      scene2Id,
      char2Id,
      "Xiao Jingchen",
      1,
      "You carry the steadiness of someone who has already stood before this gate once before.",
      "你握着卷宗的样子，倒像是从前就站在这扇门前。",
      "Guarded Curiosity",
      "en-US",
      now
    );

    insertDialogue.run(
      crypto.randomUUID(),
      scene2Id,
      char1Id,
      "Shen Qinglan",
      2,
      "A chronicler only records what the ink refuses to forget, Your Highness.",
      "史官只记录墨迹不肯忘却的事，殿下。",
      "Calm Defiance",
      "en-US",
      now
    );

    insertDialogue.run(
      crypto.randomUUID(),
      scene3Id,
      char3Id,
      "Noble Consort Su",
      1,
      "聪明的人，通常活不到下一个秋天。",
      "Clever people rarely live to see the next autumn.",
      "Sweetly Menacing",
      "zh-CN",
      now
    );
  })();
}

export function getSettingsMap(): Record<string, string> {
  const rows = db.prepare("SELECT key, value FROM settings").all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}
