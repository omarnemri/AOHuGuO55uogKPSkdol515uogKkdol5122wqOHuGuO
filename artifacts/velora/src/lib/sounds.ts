/* ── Premium iOS 26-style sound system ─────────────────────────
   Dual-oscillator design: sine (pure tone) + triangle (warm harmonics).
   Gains are subtle but present — Apple-quality, satisfying, never loud.
   Attack: 2ms ramp. Decay: exponential. Clean, musical, premium.
─────────────────────────────────────────────────────────────── */
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    } catch { return null; }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

/* Sine tone — clean, precise */
function ping(freq: number, duration: number, gain: number, delayMs = 0) {
  const c = getCtx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.connect(g);
    g.connect(c.destination);
    osc.type = "sine";
    const t0 = c.currentTime + delayMs / 1000;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  } catch {}
}

/* Triangle tone — warm, wood-like, fuller body */
function pingT(freq: number, duration: number, gain: number, delayMs = 0) {
  const c = getCtx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.connect(g);
    g.connect(c.destination);
    osc.type = "triangle";
    const t0 = c.currentTime + delayMs / 1000;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.start(t0);
    osc.stop(t0 + duration + 0.012);
  } catch {}
}

/* Sawtooth — crisp, bright edge */
function pingS(freq: number, duration: number, gain: number, delayMs = 0) {
  const c = getCtx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.connect(g);
    g.connect(c.destination);
    osc.type = "sawtooth";
    const t0 = c.currentTime + delayMs / 1000;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  } catch {}
}

export const sounds = {
  /* Navigation tab press — warm soft click */
  nav() {
    pingT(780, 0.055, 0.016);
    ping(1040, 0.040, 0.008, 14);
  },

  /* Generic UI tap — tactile triangle click */
  tap() {
    pingT(820, 0.048, 0.015);
    ping(1100, 0.036, 0.007, 12);
  },

  /* Toggle / switch on — double-tone flick */
  toggle() {
    pingT(640, 0.050, 0.015);
    pingT(880, 0.044, 0.013, 50);
  },

  /* Quiz answer select — gentle acknowledgement */
  select() {
    pingT(740, 0.044, 0.014);
    ping(980, 0.040, 0.009, 22);
  },

  /* Correct answer — rising two-tone positive */
  correct() {
    pingT(784, 0.072, 0.016);
    ping(988, 0.068, 0.013, 78);
    ping(1174, 0.060, 0.010, 148);
  },

  /* Wrong answer — descending minor thirds */
  wrong() {
    pingT(370, 0.095, 0.017);
    pingT(311, 0.100, 0.014, 75);
    ping(246, 0.090, 0.010, 148);
  },

  /* Success / completion — major arpeggio, cinematic */
  success() {
    pingT(523, 0.110, 0.016);
    pingT(659, 0.110, 0.014, 95);
    ping(784, 0.120, 0.013, 190);
    ping(988, 0.130, 0.012, 285);
    ping(1174, 0.140, 0.010, 390);
  },

  /* Error — low descending pair */
  error() {
    pingT(330, 0.110, 0.017);
    pingT(260, 0.130, 0.014, 82);
  },

  /* Modal / sheet open — airy upward shimmer */
  modalOpen() {
    pingT(480, 0.062, 0.014);
    ping(660, 0.058, 0.011, 58);
    ping(880, 0.052, 0.008, 108);
  },

  /* Modal close — downward exhale */
  modalClose() {
    ping(660, 0.055, 0.013);
    pingT(440, 0.065, 0.011, 45);
  },

  /* Lesson complete — rich cinematic arpeggio */
  lessonComplete() {
    pingT(523, 0.130, 0.017);
    pingT(659, 0.130, 0.015, 105);
    ping(784, 0.145, 0.013, 210);
    ping(1046, 0.155, 0.011, 325);
    ping(1318, 0.165, 0.009, 450);
  },

  /* Streak — three rising reward tones */
  streak() {
    pingT(660, 0.105, 0.015);
    pingT(784, 0.105, 0.014, 88);
    ping(988, 0.115, 0.013, 180);
    ping(1318, 0.125, 0.010, 280);
  },

  /* Key activate / subscription unlock */
  keyActivate() {
    pingT(440, 0.125, 0.016);
    pingT(554, 0.125, 0.015, 92);
    ping(659, 0.140, 0.013, 185);
    ping(880, 0.155, 0.012, 295);
    ping(1108, 0.160, 0.009, 410);
  },

  /* Premium unlock shimmer */
  unlock() {
    pingT(523, 0.110, 0.015);
    ping(659, 0.110, 0.013, 82);
    ping(784, 0.120, 0.011, 168);
    ping(988, 0.130, 0.009, 262);
  },

  /* Notification — two-tone chime */
  notification() {
    pingT(880, 0.070, 0.015);
    ping(1174, 0.090, 0.012, 72);
  },

  /* Swipe / scroll snap */
  swipe() {
    pingT(520, 0.038, 0.011);
    ping(780, 0.032, 0.007, 18);
  },

  /* Biometric / Face ID — crystalline high chime, ultra premium */
  biometric() {
    pingS(1760, 0.022, 0.005);
    ping(2093, 0.070, 0.011, 18);
    ping(2637, 0.090, 0.009, 52);
    pingT(1318, 0.110, 0.007, 90);
  },

  /* Account chip tap — airy soft pluck */
  accountTap() {
    pingT(920, 0.042, 0.013);
    ping(1244, 0.038, 0.008, 20);
  },

  /* Account switch success — decisive whoosh */
  accountSwitch() {
    pingT(440, 0.045, 0.012);
    pingT(554, 0.052, 0.013, 40);
    ping(659, 0.090, 0.012, 90);
    ping(880, 0.110, 0.010, 170);
    ping(1108, 0.120, 0.008, 260);
  },
};
