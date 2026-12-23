import type { EpisodeItem, SceneItem, StudioSettings } from "../types/studio";

export interface AmbientPlayerHandle {
  stop: () => void;
  setVolume: (vol: number) => void;
}

// Built-in Web Audio procedural Chinese pentatonic ambient synth (transparently labeled as synth preset)
export function startAmbientSynth(
  ctx: AudioContext,
  destination: AudioNode,
  preset: string,
  volume: number
): AmbientPlayerHandle {
  if (!preset || preset === "none") {
    return { stop: () => {}, setVolume: () => {} };
  }

  const master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(0.5, volume * 0.45));
  master.connect(destination);

  let stopped = false;
  const timers: number[] = [];

  // D Chinese Pentatonic notes (D, E, F#, A, B)
  const scale =
    preset === "midnight_flute"
      ? [293.66, 329.63, 392.0, 440.0, 523.25, 587.33]
      : preset === "imperial_pulse"
      ? [73.42, 110.0, 146.83, 164.81, 220.0]
      : [146.83, 220.0, 293.66, 329.63, 369.99, 440.0];

  // Warm drone
  const drone = ctx.createOscillator();
  const droneGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  drone.type = preset === "imperial_pulse" ? "sawtooth" : "sine";
  drone.frequency.value = preset === "imperial_pulse" ? 73.42 : 146.83;
  filter.type = "lowpass";
  filter.frequency.value = preset === "imperial_pulse" ? 260 : 520;
  droneGain.gain.value = preset === "imperial_pulse" ? 0.18 : 0.1;
  drone.connect(filter);
  filter.connect(droneGain);
  droneGain.connect(master);
  drone.start();

  const pluck = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    const freq = scale[Math.floor(Math.random() * scale.length)];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = preset === "midnight_flute" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(preset === "midnight_flute" ? 0.14 : 0.2, now + (preset === "midnight_flute" ? 0.6 : 0.04));
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 2.9);

    const delayMs = preset === "imperial_pulse" ? 1600 : 1850 + Math.random() * 1400;
    const id = window.setTimeout(pluck, delayMs);
    timers.push(id);
  };

  pluck();

  return {
    setVolume: (vol: number) => {
      master.gain.setTargetAtTime(Math.max(0, Math.min(0.5, vol * 0.45)), ctx.currentTime, 0.15);
    },
    stop: () => {
      stopped = true;
      timers.forEach((id) => window.clearTimeout(id));
      try {
        drone.stop();
        drone.disconnect();
        master.disconnect();
      } catch {
        // Ignore teardown
      }
    },
  };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text.trim()) return [];
  // Support both CJK (character wrap) and Latin (word wrap)
  const hasCjk = /[\u4e00-\u9fff]/.test(text);
  const tokens = hasCjk ? Array.from(text) : text.split(/\s+/);
  const sep = hasCjk ? "" : " ";
  const lines: string[] = [];
  let line = "";
  for (const token of tokens) {
    const test = line ? `${line}${sep}${token}` : token;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = token;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function decodeAudio(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  } catch {
    return null;
  }
}

export async function exportEpisodeToWebM(params: {
  episode: EpisodeItem;
  dramaTitle: string;
  subtitleStyle: StudioSettings["subtitle_style"];
  resolution: StudioSettings["export_resolution"];
  includeSubtitles: boolean;
  onProgress: (label: string, pct: number) => void;
}): Promise<Blob> {
  const { episode, dramaTitle, subtitleStyle, resolution, includeSubtitles, onProgress } = params;
  const scenes = episode.scenes || [];
  if (scenes.length === 0) {
    throw new Error("Add at least one scene before exporting.");
  }

  const isVertical = episode.aspect_ratio === "9:16";
  const width = isVertical ? (resolution === "1080p" ? 1080 : 720) : resolution === "1080p" ? 1920 : 1280;
  const height = isVertical ? (resolution === "1080p" ? 1920 : 1280) : resolution === "1080p" ? 1080 : 720;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not supported in this browser.");

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  await audioCtx.resume().catch(() => {});
  const audioDest = audioCtx.createMediaStreamDestination();

  // Preload images & dialogue audio
  onProgress("Preparing scene visuals and voice tracks...", 5);
  const sceneAssets = new Map<
    string,
    { img: HTMLImageElement | null; audioBuffers: Array<{ buffer: AudioBuffer; text: string; speaker: string }> }
  >();

  for (const scene of scenes) {
    const img =
      scene.media_url && scene.media_type !== "video" ? await loadImage(scene.media_url) : null;
    const audioBuffers: Array<{ buffer: AudioBuffer; text: string; speaker: string }> = [];
    for (const dlg of scene.dialogues || []) {
      if (dlg.audio_path && dlg.audio_status === "generated") {
        const buf = await decodeAudio(audioCtx, dlg.audio_path);
        if (buf) {
          audioBuffers.push({ buffer: buf, text: dlg.text, speaker: dlg.speaker_name });
        }
      }
    }
    sceneAssets.set(scene.id, { img, audioBuffers });
  }

  // Optional custom uploaded music track
  let customMusicBuffer: AudioBuffer | null = null;
  if (episode.bg_music_track && episode.bg_music_track.startsWith("/api/media/")) {
    customMusicBuffer = await decodeAudio(audioCtx, episode.bg_music_track);
  }

  const canvasStream = canvas.captureStream(24);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
    ? "video/webm;codecs=vp8,opus"
    : "video/webm";

  const recorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let ambientHandle: AmbientPlayerHandle | null = null;
  let musicSource: AudioBufferSourceNode | null = null;

  if (customMusicBuffer) {
    musicSource = audioCtx.createBufferSource();
    musicSource.buffer = customMusicBuffer;
    musicSource.loop = true;
    const gain = audioCtx.createGain();
    gain.gain.value = episode.bg_music_volume;
    musicSource.connect(gain);
    gain.connect(audioDest);
    musicSource.start();
  } else if (episode.bg_music_track && episode.bg_music_track !== "none") {
    ambientHandle = startAmbientSynth(
      audioCtx,
      audioDest,
      episode.bg_music_track,
      episode.bg_music_volume
    );
  }

  recorder.start(250);

  const drawFrame = (
    scene: SceneItem,
    img: HTMLImageElement | null,
    progress: number,
    subtitleSpeaker: string,
    subtitleText: string,
    translationText: string
  ) => {
    ctx.fillStyle = "#0C0A0A";
    ctx.fillRect(0, 0, width, height);

    if (img) {
      // Gentle cinematic Ken Burns scale
      const scale = 1.03 + progress * 0.06;
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const canvasAspect = width / height;
      let drawW = width * scale;
      let drawH = height * scale;
      if (imgAspect > canvasAspect) {
        drawW = height * imgAspect * scale;
      } else {
        drawH = (width / imgAspect) * scale;
      }
      const dx = (width - drawW) / 2;
      const dy = (height - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } else {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#1C1010");
      grad.addColorStop(0.5, "#0C0A0A");
      grad.addColorStop(1, "#2A1210");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = "rgba(212,168,79,0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, width - 96, height - 96);

      ctx.fillStyle = "#D4A84F";
      ctx.font = `600 ${Math.round(height * 0.03)}px Georgia, serif`;
      ctx.textAlign = "center";
      ctx.fillText(dramaTitle, width / 2, height * 0.42);
      ctx.fillStyle = "#F5EFE6";
      ctx.font = `600 ${Math.round(height * 0.044)}px Georgia, serif`;
      ctx.fillText(scene.title, width / 2, height * 0.5);
      ctx.fillStyle = "rgba(245,239,230,0.65)";
      ctx.font = `400 ${Math.round(height * 0.024)}px sans-serif`;
      ctx.fillText(`${scene.location || "Studio Scene"} · ${scene.time_of_day}`, width / 2, height * 0.56);
    }

    // Measured bottom scrim
    const scrim = ctx.createLinearGradient(0, height * 0.58, 0, height);
    scrim.addColorStop(0, "rgba(0,0,0,0)");
    scrim.addColorStop(1, "rgba(0,0,0,0.82)");
    ctx.fillStyle = scrim;
    ctx.fillRect(0, height * 0.58, width, height * 0.42);

    // Subtle fade transition
    const fadeAlpha =
      scene.transition_type !== "cut"
        ? progress < 0.08
          ? 1 - progress / 0.08
          : progress > 0.92
          ? (progress - 0.92) / 0.08
          : 0
        : 0;

    if (includeSubtitles && subtitleText) {
      const fontSize = Math.round(height * (isVertical ? 0.026 : 0.032));
      ctx.font = `600 ${fontSize}px sans-serif`;
      ctx.textAlign = "center";
      const lines = wrapText(ctx, subtitleText, width * 0.82);
      const baseY = height - Math.round(height * 0.11) - (lines.length - 1) * (fontSize * 1.28);

      if (subtitleStyle === "lacquer-box") {
        ctx.fillStyle = "rgba(12,10,10,0.78)";
        const boxH = lines.length * fontSize * 1.32 + 34;
        ctx.fillRect(width * 0.1, baseY - fontSize - 10, width * 0.8, boxH);
      }

      if (subtitleSpeaker) {
        ctx.fillStyle = "#E9CD8C";
        ctx.font = `600 ${Math.round(fontSize * 0.72)}px sans-serif`;
        ctx.fillText(subtitleSpeaker, width / 2, baseY - fontSize * 0.98);
      }

      ctx.font = `600 ${fontSize}px sans-serif`;
      ctx.fillStyle = subtitleStyle === "classic-gold" ? "#F7E5B7" : "#FFFFFF";
      ctx.shadowColor = "rgba(0,0,0,0.9)";
      ctx.shadowBlur = 10;
      lines.forEach((l, i) => {
        ctx.fillText(l, width / 2, baseY + i * fontSize * 1.28);
      });
      ctx.shadowBlur = 0;

      if (translationText) {
        ctx.fillStyle = "rgba(245,239,230,0.8)";
        ctx.font = `400 ${Math.round(fontSize * 0.68)}px sans-serif`;
        ctx.fillText(
          translationText.slice(0, 96),
          width / 2,
          baseY + lines.length * fontSize * 1.28 + 6
        );
      }
    }

    if (fadeAlpha > 0) {
      ctx.fillStyle = `rgba(12,10,10,${fadeAlpha})`;
      ctx.fillRect(0, 0, width, height);
    }
  };

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const asset = sceneAssets.get(scene.id);
    const totalAudioSec =
      asset?.audioBuffers.reduce((acc, a) => acc + a.buffer.duration + 0.35, 0) ?? 0;
    const durationSec = Math.max(3, Math.min(20, Math.max(scene.duration_seconds, totalAudioSec + 0.8)));

    onProgress(`Rendering scene ${i + 1} of ${scenes.length}: ${scene.title}`, 10 + Math.round((i / scenes.length) * 85));

    // Schedule real TTS audio clips for this scene
    let audioOffset = 0.25;
    const cueRanges: Array<{ start: number; end: number; speaker: string; text: string; translation: string }> = [];
    for (const dlg of scene.dialogues || []) {
      const matched = asset?.audioBuffers.find((a) => a.text === dlg.text && a.speaker === dlg.speaker_name);
      const segDur = matched ? matched.buffer.duration + 0.35 : Math.max(2.2, (durationSec - 0.5) / Math.max(1, scene.dialogues.length));
      if (matched) {
        const src = audioCtx.createBufferSource();
        src.buffer = matched.buffer;
        src.connect(audioDest);
        src.start(audioCtx.currentTime + audioOffset);
      }
      cueRanges.push({
        start: audioOffset,
        end: audioOffset + segDur,
        speaker: dlg.speaker_name,
        text: dlg.text,
        translation: dlg.translation_note || "",
      });
      audioOffset += segDur;
    }

    if (cueRanges.length === 0 && scene.narration) {
      cueRanges.push({
        start: 0.2,
        end: durationSec - 0.2,
        speaker: "Narrator",
        text: scene.narration,
        translation: "",
      });
    }

    const startTime = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const elapsedSec = (performance.now() - startTime) / 1000;
        const progress = Math.min(1, elapsedSec / durationSec);
        const activeCue =
          cueRanges.find((c) => elapsedSec >= c.start && elapsedSec <= c.end) || null;
        drawFrame(
          scene,
          asset?.img || null,
          progress,
          activeCue?.speaker || "",
          activeCue?.text || "",
          activeCue?.translation || ""
        );
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(tick);
    });
  }

  onProgress("Finalizing WebM video...", 97);
  ambientHandle?.stop();
  try {
    musicSource?.stop();
  } catch {
    // ignore
  }

  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.stop();
  });

  await audioCtx.close().catch(() => {});
  onProgress("Export complete", 100);
  return blob;
}
