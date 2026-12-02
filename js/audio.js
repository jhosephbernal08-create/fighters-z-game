(function () {
  "use strict";

  const DBP = (window.DBP = window.DBP || {});

  class RetroAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.musicTimer = null;
      this.currentTheme = null;
      this.stepIndex = 0;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopMusic();
      } else if (this.currentTheme) {
        const theme = this.currentTheme;
        this.currentTheme = null;
        this.playMusic(theme);
      }
      return this.muted;
    }

    tone(freq, duration, type = "square", volume = 0.08, delay = 0, slideTo = null) {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freq), t0);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + duration);
      }

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    }

    noise(duration, volume = 0.09, delay = 0) {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const sampleCount = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const gain = ctx.createGain();
      const t0 = ctx.currentTime + delay;
      gain.gain.setValueAtTime(volume, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(t0);
    }

    jump(isSuper = false) {
      this.tone(isSuper ? 260 : 210, 0.14, "square", 0.07, 0, isSuper ? 640 : 520);
    }

    coin() {
      this.tone(988, 0.065, "square", 0.065, 0);
      this.tone(1319, 0.14, "square", 0.065, 0.06);
    }

    bump() {
      this.tone(140, 0.09, "triangle", 0.1, 0, 80);
    }

    brickBreak() {
      this.noise(0.11, 0.1);
      this.tone(180, 0.08, "square", 0.07, 0, 70);
    }

    poleSwing() {
      this.tone(520, 0.07, "triangle", 0.08, 0, 190);
    }

    kiBlast() {
      this.tone(760, 0.09, "sawtooth", 0.06, 0, 260);
      this.tone(1100, 0.06, "square", 0.04, 0.01, 420);
    }

    kameChargeTick(progress) {
      this.tone(240 + progress * 520, 0.06, "sine", 0.045, 0, 300 + progress * 560);
    }

    kamehameha() {
      this.noise(0.36, 0.12);
      this.tone(180, 0.36, "sawtooth", 0.1, 0, 95);
      this.tone(540, 0.3, "square", 0.07, 0.02, 220);
    }

    shieldDeflect() {
      this.tone(880, 0.08, "triangle", 0.07, 0, 1320);
    }

    absorbKi() {
      this.tone(240, 0.14, "sine", 0.08, 0, 680);
    }

    teleport() {
      this.tone(920, 0.09, "sine", 0.06, 0, 260);
    }

    explosion() {
      this.noise(0.24, 0.13);
      this.tone(130, 0.22, "sawtooth", 0.1, 0, 48);
    }

    bossTransform() {
      this.noise(0.28, 0.11);
      this.tone(160, 0.32, "sawtooth", 0.09, 0, 620);
      this.tone(320, 0.26, "square", 0.06, 0.08, 880);
    }

    shockwave() {
      this.noise(0.14, 0.09);
      this.tone(110, 0.16, "triangle", 0.11, 0, 55);
    }

    stomp() {
      this.tone(380, 0.09, "square", 0.08, 0, 140);
    }

    enemyDefeat() {
      this.tone(280, 0.08, "square", 0.07, 0, 480);
      this.noise(0.08, 0.06, 0.03);
    }

    powerUp() {
      const notes = [392, 494, 587, 784, 988];
      notes.forEach((n, idx) => this.tone(n, 0.09, "square", 0.07, idx * 0.06));
    }

    dragonBall() {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((n, idx) => this.tone(n, 0.12, "triangle", 0.09, idx * 0.07));
    }

    checkpoint() {
      this.tone(440, 0.08, "square", 0.07, 0);
      this.tone(554, 0.08, "square", 0.07, 0.08);
      this.tone(659, 0.18, "square", 0.08, 0.16);
    }

    hurt() {
      this.tone(240, 0.12, "sawtooth", 0.09, 0, 90);
      this.noise(0.14, 0.08, 0.02);
    }

    levelClear() {
      const notes = [523, 659, 784, 1046, 784, 1046];
      const times = [0, 0.11, 0.22, 0.33, 0.48, 0.6];
      notes.forEach((n, idx) => this.tone(n, 0.14, "square", 0.08, times[idx]));
    }

    gameOver() {
      const notes = [392, 349, 330, 262];
      notes.forEach((n, idx) => this.tone(n, 0.22, "triangle", 0.09, idx * 0.22));
    }

    playMusic(theme) {
      if (this.currentTheme === theme && this.musicTimer) return;
      this.stopMusic();
      this.currentTheme = theme;
      if (this.muted || !theme) return;

      const themes = {
        earth: {
          tempoMs: 170,
          lead: [440, 0, 523, 587, 659, 0, 587, 523, 494, 523, 587, 0, 392, 440, 523, 494],
          bass: [110, 165, 110, 165, 131, 196, 131, 196, 147, 220, 147, 220, 98, 147, 123, 165],
        },
        namek: {
          tempoMs: 185,
          lead: [392, 466, 523, 0, 587, 523, 466, 440, 392, 0, 523, 587, 698, 587, 523, 466],
          bass: [98, 147, 98, 147, 131, 196, 131, 196, 98, 147, 117, 175, 131, 175, 117, 147],
        },
        cell: {
          tempoMs: 160,
          lead: [392, 523, 587, 659, 587, 523, 494, 440, 392, 440, 494, 587, 659, 587, 523, 494],
          bass: [98, 196, 98, 196, 110, 220, 110, 220, 98, 196, 123, 185, 131, 196, 110, 165],
        },
        majin: {
          tempoMs: 155,
          lead: [330, 349, 392, 349, 440, 392, 370, 330, 294, 330, 349, 330, 392, 349, 311, 294],
          bass: [82, 165, 82, 165, 110, 165, 98, 147, 73, 147, 73, 147, 98, 147, 82, 123],
        },
        boss: {
          tempoMs: 130,
          lead: [440, 466, 440, 392, 440, 523, 494, 440, 392, 415, 392, 349, 392, 440, 415, 349],
          bass: [110, 110, 147, 110, 110, 110, 165, 147, 98, 98, 131, 98, 98, 98, 147, 131],
        },
      };

      const song = themes[theme];
      if (!song) return;
      this.stepIndex = 0;

      this.musicTimer = window.setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== "running") return;
        const i = this.stepIndex % song.lead.length;
        const leadNote = song.lead[i];
        const bassNote = song.bass[i];
        if (leadNote > 0) {
          this.tone(leadNote, (song.tempoMs / 1000) * 0.82, "square", 0.024);
        }
        if (bassNote > 0) {
          this.tone(bassNote, (song.tempoMs / 1000) * 0.9, "triangle", 0.03);
        }
        this.stepIndex++;
      }, song.tempoMs);
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }
  }

  DBP.audio = new RetroAudio();
})();
