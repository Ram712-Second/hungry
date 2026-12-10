// Shared kitchen alert sound. Browsers block audio until the user interacts, so
// the UI calls unlockAlertAudio() from a button (or the first pointerdown) and
// playAlertSound() when a new paid order arrives.

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (context) return context;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    return context;
  } catch {
    return null;
  }
}

function tone(ctx: AudioContext, frequency: number, startOffset: number, duration: number) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  const start = ctx.currentTime + startOffset;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

/** Plays a short two-tone kitchen chime. Best-effort if audio is still locked. */
export function playAlertSound(): void {
  const ctx = audioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  try {
    tone(ctx, 880, 0, 0.22);
    tone(ctx, 1174.66, 0.24, 0.28);
  } catch {
    /* audio is best-effort */
  }
}

/**
 * Must be called from a user gesture. Creates/resumes the AudioContext and
 * optionally plays a test chime. Returns true when audio is running.
 */
export async function unlockAlertAudio(playTest = true): Promise<boolean> {
  const ctx = audioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  if (playTest) {
    try {
      tone(ctx, 880, 0, 0.22);
      tone(ctx, 1174.66, 0.24, 0.28);
    } catch {
      /* ignore */
    }
  }
  return ctx.state === "running";
}
