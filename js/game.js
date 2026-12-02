(function () {
  "use strict";

  const DBP = (window.DBP = window.DBP || {});
  const TILE = DBP.TILE;
  const VIEW_W = 512;
  const VIEW_H = 288;

  const SOLID_TILES = new Set(["#", "B", "S", "[", "]", "(", ")", "?", "U"]);

  class Game {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;

      this.ui = {
        score: document.getElementById("hud-score"),
        coins: document.getElementById("hud-coins"),
        lives: document.getElementById("hud-lives"),
        hearts: document.getElementById("hud-hearts"),
        kiFill: document.getElementById("hud-ki-fill"),
        world: document.getElementById("hud-world"),
        balls: document.getElementById("hud-balls"),
        banner: document.getElementById("stage-banner"),
        screenTitle: document.getElementById("screen-title"),
        screenWorlds: document.getElementById("screen-worlds"),
        screenPause: document.getElementById("screen-pause"),
        screenResult: document.getElementById("screen-result"),
        worldsGrid: document.getElementById("worlds-grid"),
        resultBadge: document.getElementById("result-badge"),
        resultTitle: document.getElementById("result-title"),
        resultDesc: document.getElementById("result-desc"),
        resultStats: document.getElementById("result-stats"),
        resultButtons: document.getElementById("result-buttons"),
        btnMute: document.getElementById("btn-mute"),
      };

      this.state = "title";
      this.worldIndex = 0;
      this.levelIndex = 0;
      this.score = 0;
      this.coins = 0;
      this.lives = 3;
      this.progress = this.loadProgress();

      this.level = null;
      this.player = null;
      this.enemies = [];
      this.bosses = [];
      this.bossClearedTriggered = false;
      this.items = [];
      this.projectiles = [];
      this.beams = [];
      this.particles = [];
      this.floatTexts = [];

      this.camX = 0;
      this.camY = 0;
      this.shakeTimer = 0;
      this.shakeIntensity = 0;
      this.animeFlashTimer = 0;
      this.globalTimer = 0;
      this.bannerTimer = 0;
      this.respawnCheckpoint = null;

      this.input = {
        left: false,
        right: false,
        up: false,
        down: false,
        jumpPressed: false,
      };

      this.mouse = {
        x: VIEW_W * 0.65,
        y: VIEW_H * 0.5,
        down: false,
        inside: false,
      };

      this.bindEvents();
      this.renderWorldSelector();
      this.updateHUD();

      this.lastTime = performance.now();
      this.accumulator = 0;
      requestAnimationFrame((t) => this.loop(t));
    }

    loadProgress() {
      try {
        const raw = localStorage.getItem("dbp_save_v3");
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            clearedLevels: Array.isArray(parsed.clearedLevels) ? parsed.clearedLevels : [],
            collectedBalls: Array.isArray(parsed.collectedBalls) ? parsed.collectedBalls : [],
          };
        }
      } catch (_) {}
      return { clearedLevels: [], collectedBalls: [] };
    }

    saveProgress() {
      try {
        localStorage.setItem("dbp_save_v3", JSON.stringify(this.progress));
      } catch (_) {}
    }

    levelKey(wIdx, lIdx) {
      return `${wIdx}-${lIdx}`;
    }

    bindEvents() {
      window.addEventListener("keydown", (e) => {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) {
          e.preventDefault();
        }
        if (e.key === "ArrowLeft") this.input.left = true;
        if (e.key === "ArrowRight") this.input.right = true;
        if (e.key === "ArrowUp") {
          if (!this.input.up) this.input.jumpPressed = true;
          this.input.up = true;
        }
        if (e.key === "ArrowDown") this.input.down = true;

        if (e.key === "p" || e.key === "P" || e.key === "Escape") {
          if (this.state === "playing") this.pauseGame();
          else if (this.state === "paused") this.resumeGame();
        }
        if (e.key === "m" || e.key === "M") this.toggleMute();
      });

      window.addEventListener("keyup", (e) => {
        if (e.key === "ArrowLeft") this.input.left = false;
        if (e.key === "ArrowRight") this.input.right = false;
        if (e.key === "ArrowUp") this.input.up = false;
        if (e.key === "ArrowDown") this.input.down = false;
      });

      window.addEventListener("blur", () => {
        this.input.left = false;
        this.input.right = false;
        this.input.up = false;
        this.input.down = false;
        this.mouse.down = false;
      });

      const updateMouseCoords = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
        const renderW = VIEW_W * scale;
        const renderH = VIEW_H * scale;
        const offsetX = rect.left + (rect.width - renderW) / 2;
        const offsetY = rect.top + (rect.height - renderH) / 2;
        const cx = ((e.clientX - offsetX) / renderW) * VIEW_W;
        const cy = ((e.clientY - offsetY) / renderH) * VIEW_H;
        this.mouse.x = Math.max(0, Math.min(VIEW_W, cx));
        this.mouse.y = Math.max(0, Math.min(VIEW_H, cy));
      };

      this.canvas.addEventListener("mousemove", (e) => {
        this.mouse.inside = true;
        updateMouseCoords(e);
      });

      this.canvas.addEventListener("mouseleave", () => {
        this.mouse.inside = false;
      });

      this.canvas.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        DBP.audio.ensureContext();
        updateMouseCoords(e);
        if (this.state === "playing" && this.player) {
          this.mouse.down = true;
          this.player.startAttack(this.mouse.x + this.camX, this.mouse.y + this.camY, this);
        }
      });

      window.addEventListener("mouseup", (e) => {
        if (e.button !== 0) return;
        if (this.mouse.down && this.state === "playing" && this.player) {
          updateMouseCoords(e);
          this.player.releaseAttack(this.mouse.x + this.camX, this.mouse.y + this.camY, this);
        }
        this.mouse.down = false;
      });

      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

      document.getElementById("btn-play").addEventListener("click", () => {
        DBP.audio.ensureContext();
        this.startNewAdventure(0, 0);
      });

      document.getElementById("btn-worlds").addEventListener("click", () => {
        DBP.audio.ensureContext();
        this.showScreen("worlds");
      });

      document.getElementById("btn-worlds-back").addEventListener("click", () => {
        this.showScreen("title");
      });

      document.getElementById("btn-resume").addEventListener("click", () => this.resumeGame());
      document.getElementById("btn-restart-level").addEventListener("click", () => {
        this.loadLevel(this.worldIndex, this.levelIndex, false);
      });
      document.getElementById("btn-to-worlds").addEventListener("click", () => {
        DBP.audio.stopMusic();
        this.renderWorldSelector();
        this.showScreen("worlds");
      });
      document.getElementById("btn-to-title").addEventListener("click", () => {
        DBP.audio.stopMusic();
        this.showScreen("title");
      });

      document.getElementById("btn-pause").addEventListener("click", () => {
        if (this.state === "playing") this.pauseGame();
        else if (this.state === "paused") this.resumeGame();
      });

      this.ui.btnMute.addEventListener("click", () => this.toggleMute());
    }

    toggleMute() {
      const muted = DBP.audio.toggleMute();
      this.ui.btnMute.textContent = muted ? "🔇" : "🔊";
    }

    showScreen(name) {
      this.ui.screenTitle.classList.remove("active");
      this.ui.screenWorlds.classList.remove("active");
      this.ui.screenPause.classList.remove("active");
      this.ui.screenResult.classList.remove("active");

      if (name === "title") {
        this.state = "title";
        this.ui.screenTitle.classList.add("active");
      } else if (name === "worlds") {
        this.state = "worlds";
        this.renderWorldSelector();
        this.ui.screenWorlds.classList.add("active");
      } else if (name === "pause") {
        this.state = "paused";
        this.ui.screenPause.classList.add("active");
      } else if (name === "result") {
        this.state = "result";
        this.ui.screenResult.classList.add("active");
      } else {
        this.state = "playing";
      }
    }

    renderWorldSelector() {
      this.ui.worldsGrid.innerHTML = "";
      DBP.WORLDS.forEach((world, wIdx) => {
        const clearedCount = world.levels.filter((_, lIdx) =>
          this.progress.clearedLevels.includes(this.levelKey(wIdx, lIdx))
        ).length;

        const card = document.createElement("div");
        card.className = `world-card ${clearedCount === 10 ? "cleared" : ""}`;

        card.innerHTML = `
          <div class="world-preview" style="background: ${world.previewBg}">
            <span>MUNDO ${world.code}</span>
            <span>${clearedCount}/10</span>
          </div>
          <div class="world-name">${world.name}</div>
          <div class="world-info">${world.subtitle}</div>
          <div class="world-meta">
            <span>⚔ Nv.5: ${world.midBoss.label}</span>
            <span>👑 Nv.10: ${world.finalBoss.label}</span>
          </div>
        `;

        const row = document.createElement("div");
        row.className = "level-buttons-row";

        world.levels.forEach((lvl, lIdx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          const isCleared = this.progress.clearedLevels.includes(this.levelKey(wIdx, lIdx));
          const isMid = lIdx === 4;
          const isFinal = lIdx === 9;
          btn.className = `level-btn ${isMid ? "boss-lvl" : ""} ${isFinal ? "final-boss-lvl" : ""} ${isCleared ? "cleared-lvl" : ""}`;
          btn.textContent = isMid
            ? `${wIdx + 1}-5⚔`
            : isFinal
            ? `${wIdx + 1}-10👑`
            : `${wIdx + 1}-${lIdx + 1}`;
          btn.title = lvl.name;
          btn.addEventListener("click", () => {
            DBP.audio.ensureContext();
            this.startNewAdventure(wIdx, lIdx);
          });
          row.appendChild(btn);
        });

        card.appendChild(row);
        this.ui.worldsGrid.appendChild(card);
      });
    }

    startNewAdventure(worldIndex, levelIndex) {
      this.score = 0;
      this.coins = 0;
      this.lives = 3;
      this.respawnCheckpoint = null;
      this.loadLevel(worldIndex, levelIndex, false);
    }

    loadLevel(worldIndex, levelIndex, keepPowerState) {
      const prevSsj = keepPowerState && this.player ? this.player.ssj : false;
      this.worldIndex = worldIndex;
      this.levelIndex = levelIndex;
      this.level = DBP.createLevelState(worldIndex, levelIndex);
      this.respawnCheckpoint = null;
      this.bossClearedTriggered = false;

      this.player = new DBP.Player(this.level.spawn.x, this.level.spawn.y);
      if (prevSsj) this.player.transformSSJ();

      this.enemies = this.level.enemySpawns.map((s) => new DBP.Enemy(s));
      this.bosses = [];
      if (this.level.bossSpawn) {
        const bs = this.level.bossSpawn;
        if (bs.type === "androidDuo") {
          this.bosses.push(new DBP.WorldBoss("android17", bs.x - 22, bs.y, "17"));
          this.bosses.push(new DBP.WorldBoss("android18", bs.x + 26, bs.y - 10, "18"));
        } else {
          this.bosses.push(new DBP.WorldBoss(bs.type, bs.x, bs.y, "main"));
        }
      }

      this.items = [];
      this.projectiles = [];
      this.beams = [];
      this.particles = [];
      this.floatTexts = [];
      this.camX = 0;
      this.camY = 0;

      this.showScreen("playing");
      this.canvas.focus();
      this.showBanner(this.level.levelDef.name.toUpperCase());
      DBP.audio.playMusic(this.level.world.music);
      this.updateHUD();
    }

    pauseGame() {
      this.showScreen("pause");
    }

    resumeGame() {
      this.showScreen("playing");
      this.canvas.focus();
    }

    showBanner(text) {
      this.ui.banner.textContent = text;
      this.ui.banner.classList.add("visible");
      this.bannerTimer = 2.7;
    }

    addShake(amount) {
      this.shakeTimer = 0.22;
      this.shakeIntensity = Math.max(this.shakeIntensity, amount);
    }

    addScore(points) {
      this.score += points;
    }

    addCoins(amount) {
      this.coins += amount;
      if (this.coins >= 100) {
        this.coins -= 100;
        this.lives++;
        DBP.audio.powerUp();
        this.showBanner("¡100 ORBES DE KI! +1 VIDA EXTRA");
      }
    }

    spawnParticles(x, y, color, count = 6) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 35 + Math.random() * 115;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 2 + Math.floor(Math.random() * 3),
          color,
          life: 0.35 + Math.random() * 0.25,
        });
      }
    }

    addFloatText(text, x, y, color = "#ffffff") {
      this.floatTexts.push({ text, x, y, color, life: 0.85 });
    }

    getTile(tx, ty) {
      if (ty < 0) return ".";
      if (tx < 0 || tx >= this.level.width) return "S";
      if (ty >= this.level.height) return ".";
      return this.level.grid[ty][tx];
    }

    setTile(tx, ty, val) {
      if (tx < 0 || tx >= this.level.width || ty < 0 || ty >= this.level.height) return;
      this.level.grid[ty][tx] = val;
    }

    isSolidTile(ch) {
      return SOLID_TILES.has(ch);
    }

    hitBlock(tx, ty, fromAboveAttack = false) {
      const ch = this.getTile(tx, ty);
      const px = tx * TILE;
      const py = ty * TILE;

      if (ch === "?") {
        const meta = this.level.blocksMeta.get(`${tx},${ty}`);
        if (!meta || meta.used) {
          DBP.audio.bump();
          return;
        }
        meta.used = true;
        meta.bumpOffset = -5;
        this.setTile(tx, ty, "U");

        if (meta.reward === "coin") {
          DBP.audio.coin();
          this.addCoins(1);
          this.addScore(100);
          this.addFloatText("+100", px + 2, py - 6, "#38bdf8");
          this.spawnParticles(px + 8, py, "#38bdf8", 6);
        } else if (meta.reward === "nimbus") {
          DBP.audio.powerUp();
          this.items.push({
            type: "nimbus",
            x: px,
            y: py - 14,
            w: 16,
            h: 12,
            vx: 45,
            vy: -90,
          });
        } else if (meta.reward === "powerup") {
          DBP.audio.powerUp();
          const type = this.player.hp < this.player.maxHp ? "senzu" : "ssjOrb";
          this.items.push({
            type,
            x: px + 2,
            y: py - 14,
            w: 12,
            h: 12,
            vx: 42,
            vy: -95,
          });
        }
      } else if (ch === "B") {
        this.setTile(tx, ty, ".");
        DBP.audio.brickBreak();
        this.addScore(50);
        this.spawnParticles(px + 8, py + 8, "#94a3b8", 10);
        if (fromAboveAttack) this.addShake(2);
      } else {
        DBP.audio.bump();
      }
    }

    moveAndCollidePlayer(player, dt, flying = false) {
      if (!flying && player.standingPlatform) {
        const mp = player.standingPlatform;
        player.x += mp.x - mp.prevX;
        player.y += mp.y - mp.prevY;
      }
      player.standingPlatform = null;

      player.x += player.vx * dt;
      if (player.x < 0) {
        player.x = 0;
        player.vx = 0;
      }
      if (player.x + player.w > this.level.pixelWidth) {
        player.x = this.level.pixelWidth - player.w;
        player.vx = 0;
      }

      let x0 = Math.floor(player.x / TILE);
      let x1 = Math.floor((player.x + player.w - 0.01) / TILE);
      let y0 = Math.floor(player.y / TILE);
      let y1 = Math.floor((player.y + player.h - 0.01) / TILE);

      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (this.isSolidTile(this.getTile(tx, ty))) {
            if (player.vx > 0) {
              player.x = tx * TILE - player.w;
              player.vx = 0;
            } else if (player.vx < 0) {
              player.x = (tx + 1) * TILE;
              player.vx = 0;
            }
          }
        }
      }

      const prevBottom = player.y + player.h;
      player.y += player.vy * dt;
      player.onGround = false;

      x0 = Math.floor(player.x / TILE);
      x1 = Math.floor((player.x + player.w - 0.01) / TILE);
      y0 = Math.floor(player.y / TILE);
      y1 = Math.floor((player.y + player.h - 0.01) / TILE);

      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const ch = this.getTile(tx, ty);
          if (this.isSolidTile(ch)) {
            if (player.vy > 0) {
              player.y = ty * TILE - player.h;
              player.vy = 0;
              player.onGround = true;
            } else if (player.vy < 0) {
              player.y = (ty + 1) * TILE;
              player.vy = 0;
              if (!flying) this.hitBlock(tx, ty, false);
            }
          } else if (ch === "=" && !flying && player.vy >= 0 && !this.input.down) {
            const tileTop = ty * TILE;
            if (prevBottom <= tileTop + 4) {
              player.y = tileTop - player.h;
              player.vy = 0;
              player.onGround = true;
            }
          }
        }
      }

      if (!flying && player.vy >= 0) {
        for (const mp of this.level.movingPlatforms) {
          if (
            player.x + player.w > mp.x &&
            player.x < mp.x + mp.w &&
            prevBottom <= mp.y + 5 &&
            player.y + player.h >= mp.y
          ) {
            player.y = mp.y - player.h;
            player.vy = 0;
            player.onGround = true;
            player.standingPlatform = mp;
          }
        }
      }

      x0 = Math.floor((player.x + 2) / TILE);
      x1 = Math.floor((player.x + player.w - 2) / TILE);
      y0 = Math.floor((player.y + 4) / TILE);
      y1 = Math.floor((player.y + player.h - 1) / TILE);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (this.getTile(tx, ty) === "^") player.takeDamage(this);
        }
      }
    }

    checkHorizontalBlock(entity) {
      const tx =
        entity.vx > 0
          ? Math.floor((entity.x + entity.w) / TILE)
          : Math.floor(entity.x / TILE);
      const y0 = Math.floor(entity.y / TILE);
      const y1 = Math.floor((entity.y + entity.h - 1) / TILE);
      for (let ty = y0; ty <= y1; ty++) {
        if (this.isSolidTile(this.getTile(tx, ty))) return true;
      }
      return entity.x <= 0 || entity.x + entity.w >= this.level.pixelWidth;
    }

    moveEnemy(enemy, dt) {
      let hitWall = false;
      enemy.x += enemy.vx * dt;

      if (enemy.x < 0) {
        enemy.x = 0;
        hitWall = true;
      } else if (enemy.x + enemy.w > this.level.pixelWidth) {
        enemy.x = this.level.pixelWidth - enemy.w;
        hitWall = true;
      }

      let x0 = Math.floor(enemy.x / TILE);
      let x1 = Math.floor((enemy.x + enemy.w - 0.01) / TILE);
      let y0 = Math.floor(enemy.y / TILE);
      let y1 = Math.floor((enemy.y + enemy.h - 0.01) / TILE);

      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (this.isSolidTile(this.getTile(tx, ty))) {
            if (enemy.vx > 0) enemy.x = tx * TILE - enemy.w;
            else if (enemy.vx < 0) enemy.x = (tx + 1) * TILE;
            hitWall = true;
          }
        }
      }

      const prevBottom = enemy.y + enemy.h;
      enemy.y += enemy.vy * dt;

      x0 = Math.floor(enemy.x / TILE);
      x1 = Math.floor((enemy.x + enemy.w - 0.01) / TILE);
      y0 = Math.floor(enemy.y / TILE);
      y1 = Math.floor((enemy.y + enemy.h - 0.01) / TILE);

      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const ch = this.getTile(tx, ty);
          if (this.isSolidTile(ch)) {
            if (enemy.vy > 0) {
              enemy.y = ty * TILE - enemy.h;
              enemy.vy = 0;
            } else if (enemy.vy < 0) {
              enemy.y = (ty + 1) * TILE;
              enemy.vy = 0;
            }
          } else if (ch === "=" && enemy.vy >= 0 && prevBottom <= ty * TILE + 4) {
            enemy.y = ty * TILE - enemy.h;
            enemy.vy = 0;
          }
        }
      }

      if (!String(enemy.id).startsWith("boss-") && enemy.vy === 0) {
        const aheadX = enemy.vx >= 0 ? enemy.x + enemy.w + 2 : enemy.x - 2;
        const footTx = Math.floor(aheadX / TILE);
        const footTy = Math.floor((enemy.y + enemy.h + 2) / TILE);
        const under = this.getTile(footTx, footTy);
        if (!this.isSolidTile(under) && under !== "=") hitWall = true;
      }

      return hitWall;
    }

    handlePlayerFallOrDeath() {
      this.lives--;
      DBP.audio.hurt();
      if (this.lives <= 0) {
        DBP.audio.stopMusic();
        DBP.audio.gameOver();
        this.showResultScreen({
          badge: "FIN DE LA PARTIDA",
          title: "¡GOKU HA CAÍDO!",
          desc: "Puedes reintentar este nivel o elegir cualquiera de los 40 niveles desde el selector.",
          nextAction: "retry",
        });
        return;
      }

      const spawn = this.respawnCheckpoint || this.level.spawn;
      this.player = new DBP.Player(spawn.x, spawn.y - 6);
      this.player.invulnTimer = 1.6;
      this.projectiles = [];
      this.beams = [];
      this.showBanner(`¡Cuidado! Vidas restantes: ${this.lives}`);
    }

    markCurrentLevelCleared() {
      const key = this.levelKey(this.worldIndex, this.levelIndex);
      if (!this.progress.clearedLevels.includes(key)) {
        this.progress.clearedLevels.push(key);
      }
      this.saveProgress();
    }

    getNextCoordinates() {
      if (this.levelIndex + 1 < this.level.world.levels.length) {
        return { w: this.worldIndex, l: this.levelIndex + 1, sameWorld: true };
      }
      if (this.worldIndex + 1 < DBP.WORLDS.length) {
        return { w: this.worldIndex + 1, l: 0, sameWorld: false };
      }
      return null;
    }

    onLevelGoalReached() {
      DBP.audio.stopMusic();
      DBP.audio.levelClear();
      this.addScore(1000);
      this.markCurrentLevelCleared();

      const next = this.getNextCoordinates();
      this.showResultScreen({
        badge: "¡NIVEL SUPERADO!",
        title: `${this.level.levelDef.name.toUpperCase()} COMPLETADO`,
        desc: next
          ? next.sameWorld
            ? "¡Sector despejado! Prepárate para el siguiente nivel."
            : "¡Saga superada! Avanza al siguiente mundo."
          : "¡Aventura completada!",
        nextAction: next ? "next" : "victory",
        nextCoords: next,
      });
    }

    checkAllBossesDefeated() {
      if (this.bossClearedTriggered) return;
      if (!this.bosses.every((b) => b.dead)) return;
      this.bossClearedTriggered = true;

      DBP.audio.stopMusic();
      DBP.audio.levelClear();
      this.markCurrentLevelCleared();

      const next = this.getNextCoordinates();
      const titleLabel =
        this.levelIndex === 4
          ? this.level.world.midBoss.label
          : this.level.world.finalBoss.label;

      setTimeout(() => {
        if (this.state !== "playing") return;

        if (next) {
          this.showResultScreen({
            badge: `¡${titleLabel} DERROTADO!`,
            title: next.sameWorld
              ? `NIVEL ${this.worldIndex + 1}-${this.levelIndex + 1} SUPERADO`
              : `¡MUNDO ${this.worldIndex + 1} COMPLETADO!`,
            desc: next.sameWorld
              ? "¡Gran combate! Sigue adelante hacia el jefe definitivo de este mundo."
              : "¡Has vencido al jefe definitivo de esta saga! Viaja al siguiente mundo.",
            nextAction: "next",
            nextCoords: next,
          });
        } else {
          const allBalls = this.progress.collectedBalls.length >= 7;
          this.showResultScreen({
            badge: "¡TODAS LAS SAGAS COMPLETADAS!",
            title: allBalls ? "¡SHENLONG CONCEDE TU DESEO!" : "¡KID BUU DERROTADO!",
            desc: allBalls
              ? "¡Superaste las 4 sagas (Raditz, Vegeta, Freezer, Androides, Cell, Dabura, Majin Vegeta y Majin Buu) con las 7 Esferas del Dragón!"
              : `¡Derrotaste a Majin Buu en sus 5 fases! Esferas del Dragón encontradas: ${this.progress.collectedBalls.length}/7.`,
            nextAction: "victory",
            showShenlong: allBalls,
          });
        }
      }, 950);
    }

    showResultScreen({ badge, title, desc, nextAction, nextCoords = null, showShenlong = false }) {
      this.ui.resultBadge.textContent = badge;
      this.ui.resultTitle.textContent = title;
      this.ui.resultDesc.textContent = desc;

      this.ui.resultStats.innerHTML = `
        <div>PUNTUACIÓN: <strong>${this.score}</strong></div>
        <div>ORBES KI: <strong>${this.coins}</strong></div>
        <div>ESFERAS: <strong>${this.progress.collectedBalls.length}/7</strong></div>
        <div>FASE: <strong>${this.worldIndex + 1}-${this.levelIndex + 1}</strong></div>
      `;

      if (showShenlong) {
        const wrap = document.createElement("div");
        wrap.style.gridColumn = "1 / -1";
        wrap.style.display = "flex";
        wrap.style.justifyContent = "center";
        wrap.style.paddingTop = "6px";
        const preview = document.createElement("canvas");
        preview.width = 64;
        preview.height = 64;
        preview.style.imageRendering = "pixelated";
        const pctx = preview.getContext("2d");
        pctx.imageSmoothingEnabled = false;
        pctx.drawImage(DBP.sprites.items.shenlong, 0, 0, 64, 64);
        wrap.appendChild(preview);
        this.ui.resultStats.appendChild(wrap);
      }

      this.ui.resultButtons.innerHTML = "";

      if (nextAction === "next" && nextCoords) {
        const nextBtn = document.createElement("button");
        nextBtn.type = "button";
        nextBtn.className = "pixel-btn primary-btn";
        nextBtn.textContent = nextCoords.sameWorld
          ? `▶ NIVEL ${nextCoords.w + 1}-${nextCoords.l + 1}`
          : `▶ IR AL MUNDO ${nextCoords.w + 1}`;
        nextBtn.addEventListener("click", () => {
          this.loadLevel(nextCoords.w, nextCoords.l, true);
        });
        this.ui.resultButtons.appendChild(nextBtn);
      } else if (nextAction === "retry") {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "pixel-btn primary-btn";
        retryBtn.textContent = "↺ REINTENTAR NIVEL";
        retryBtn.addEventListener("click", () => {
          this.lives = 3;
          this.loadLevel(this.worldIndex, this.levelIndex, false);
        });
        this.ui.resultButtons.appendChild(retryBtn);
      } else {
        const replayBtn = document.createElement("button");
        replayBtn.type = "button";
        replayBtn.className = "pixel-btn primary-btn";
        replayBtn.textContent = "▶ REINICIAR SAGA";
        replayBtn.addEventListener("click", () => this.startNewAdventure(0, 0));
        this.ui.resultButtons.appendChild(replayBtn);
      }

      const worldsBtn = document.createElement("button");
      worldsBtn.type = "button";
      worldsBtn.className = "pixel-btn secondary-btn";
      worldsBtn.textContent = "🗺 MUNDOS Y NIVELES";
      worldsBtn.addEventListener("click", () => this.showScreen("worlds"));
      this.ui.resultButtons.appendChild(worldsBtn);

      this.showScreen("result");
    }

    update(dt) {
      this.globalTimer += dt;

      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.ui.banner.classList.remove("visible");
      }

      if (this.state !== "playing") {
        this.input.jumpPressed = false;
        return;
      }

      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        if (this.shakeTimer === 0) this.shakeIntensity = 0;
      }
      if (this.animeFlashTimer > 0) {
        this.animeFlashTimer = Math.max(0, this.animeFlashTimer - dt);
      }

      for (const meta of this.level.blocksMeta.values()) {
        if (meta.bumpOffset < 0) meta.bumpOffset = Math.min(0, meta.bumpOffset + dt * 32);
      }

      for (const mp of this.level.movingPlatforms) {
        mp.prevX = mp.x;
        mp.prevY = mp.y;
        mp.t += dt * mp.speed;
        mp.x = mp.baseX + Math.sin(mp.t) * mp.rangeX;
        mp.y = mp.baseY + Math.cos(mp.t) * mp.rangeY;
      }

      this.player.update(dt, this.input, this);
      this.input.jumpPressed = false;

      if (this.player.y > this.level.pixelHeight + 24 || this.player.hp <= 0) {
        this.handlePlayerFallOrDeath();
        this.updateHUD();
        return;
      }

      // Báculo Sagrado
      if (this.player.poleHitbox) {
        const pb = this.player.poleHitbox;
        const tx0 = Math.floor(pb.x / TILE);
        const tx1 = Math.floor((pb.x + pb.w) / TILE);
        const ty0 = Math.floor(pb.y / TILE);
        const ty1 = Math.floor((pb.y + pb.h) / TILE);
        for (let ty = ty0; ty <= ty1; ty++) {
          for (let tx = tx0; tx <= tx1; tx++) {
            const key = `tile:${tx},${ty}`;
            const ch = this.getTile(tx, ty);
            if ((ch === "B" || ch === "?") && !pb.hitIds.has(key)) {
              pb.hitIds.add(key);
              this.hitBlock(tx, ty, true);
            }
          }
        }

        for (const en of this.enemies) {
          if (!en.dead && !pb.hitIds.has(en.id) && DBP.aabb(pb, en)) {
            pb.hitIds.add(en.id);
            en.takeDamage(this.player.ssj ? 3 : 2, this, "melee");
          }
        }
        for (const b of this.bosses) {
          if (!b.dead && !pb.hitIds.has(b.id) && DBP.aabb(pb, b)) {
            pb.hitIds.add(b.id);
            b.takeDamage(this.player.ssj ? 3 : 2, this);
          }
        }

        for (const pr of this.projectiles) {
          if (!pr.fromPlayer && pr.type !== "shockwave" && DBP.aabb(pb, pr)) {
            pr.fromPlayer = true;
            pr.homing = false;
            pr.vx = -pr.vx * 1.4;
            pr.color = "#fde047";
            pr.damage = 2;
            DBP.audio.poleSwing();
          }
        }
      }

      // Kamehameha
      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life -= dt;
        const bx = b.dir === 1 ? b.x : b.x - b.length;
        const beamBox = { x: bx, y: b.y, w: b.length, h: b.h };

        const tx0 = Math.max(0, Math.floor(beamBox.x / TILE));
        const tx1 = Math.min(this.level.width - 1, Math.floor((beamBox.x + beamBox.w) / TILE));
        const ty0 = Math.max(0, Math.floor(beamBox.y / TILE));
        const ty1 = Math.min(this.level.height - 1, Math.floor((beamBox.y + beamBox.h) / TILE));
        for (let ty = ty0; ty <= ty1; ty++) {
          for (let tx = tx0; tx <= tx1; tx++) {
            if (this.getTile(tx, ty) === "B") this.hitBlock(tx, ty, true);
          }
        }

        for (const en of this.enemies) {
          if (!en.dead && !b.hitIds.has(en.id) && DBP.aabb(beamBox, en)) {
            b.hitIds.add(en.id);
            en.takeDamage(b.damage, this, "kame");
          }
        }
        for (const boss of this.bosses) {
          if (!boss.dead && !b.hitIds.has(boss.id) && DBP.aabb(beamBox, boss)) {
            b.hitIds.add(boss.id);
            boss.takeDamage(b.damage, this);
          }
        }

        if (b.life <= 0) this.beams.splice(i, 1);
      }

      // Proyectiles
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        if (pr.gravity) pr.vy += pr.gravity * dt;
        if (pr.accelX) pr.vx += pr.accelX * dt;
        if (pr.homing) {
          const ang = Math.atan2(this.player.y + 8 - pr.y, this.player.x + 6 - pr.x);
          pr.vx += (Math.cos(ang) * 95 - pr.vx) * Math.min(1, dt * 3.5);
          pr.vy += (Math.sin(ang) * 95 - pr.vy) * Math.min(1, dt * 3.5);
        }
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        pr.life -= dt;

        const tx = Math.floor((pr.x + pr.w / 2) / TILE);
        const ty = Math.floor((pr.y + pr.h / 2) / TILE);
        const tile = this.getTile(tx, ty);
        if (
          pr.type !== "shockwave" &&
          pr.type !== "boomerang" &&
          pr.type !== "ghost" &&
          this.isSolidTile(tile)
        ) {
          if (pr.fromPlayer && tile === "B") this.hitBlock(tx, ty, true);
          this.spawnParticles(pr.x, pr.y, pr.color, 4);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (pr.fromPlayer) {
          let consumed = false;
          for (const en of this.enemies) {
            if (!en.dead && DBP.aabb(pr, en)) {
              consumed = en.onProjectileHit(pr, this);
              break;
            }
          }
          if (!consumed) {
            for (const boss of this.bosses) {
              if (!boss.dead && DBP.aabb(pr, boss)) {
                boss.takeDamage(pr.damage || 1, this);
                consumed = true;
                break;
              }
            }
          }
          if (consumed) {
            this.projectiles.splice(i, 1);
            continue;
          }
        } else if (DBP.aabb(pr, this.player)) {
          this.player.takeDamage(this);
          this.projectiles.splice(i, 1);
          continue;
        }

        if (pr.life <= 0) this.projectiles.splice(i, 1);
      }

      // Enemigos
      for (const en of this.enemies) {
        if (en.dead) continue;
        if (Math.abs(en.x - this.player.x) > 360) continue;

        en.update(dt, this);
        if (!en.dead && DBP.aabb(this.player, en)) {
          const playerBottomPrev = this.player.y + this.player.h - this.player.vy * dt;
          if (this.player.vy > 0 && playerBottomPrev <= en.y + 8) {
            en.takeDamage(2, this, "stomp");
            this.player.vy = this.input.up ? -265 : -195;
            DBP.audio.stomp();
          } else {
            this.player.takeDamage(this);
          }
        }
      }

      // Jefes
      for (const boss of this.bosses) {
        if (boss.dead) continue;
        boss.update(dt, this);
        if (DBP.aabb(this.player, boss)) {
          const playerBottomPrev = this.player.y + this.player.h - this.player.vy * dt;
          if (this.player.vy > 0 && playerBottomPrev <= boss.y + 8) {
            boss.takeDamage(2, this);
            this.player.vy = -245;
          } else {
            this.player.takeDamage(this);
          }
        }
      }

      // Ítems
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i];
        it.vy = Math.min(320, it.vy + 760 * dt);
        if (this.moveEnemy(it, dt)) it.vx = -it.vx;

        if (DBP.aabb(this.player, it)) {
          DBP.audio.powerUp();
          if (it.type === "senzu") {
            this.player.heal();
            this.addScore(300);
            this.addFloatText("SEMILLA +1 HP", it.x - 10, it.y - 6, "#4ade80");
          } else if (it.type === "ssjOrb") {
            this.player.transformSSJ();
            this.addScore(500);
            this.animeFlashTimer = 0.2;
            this.showBanner("¡GOKU SUPER SAIYAJIN!");
            this.spawnParticles(this.player.x + 6, this.player.y + 8, "#fde047", 18);
          } else if (it.type === "nimbus") {
            this.player.activateNimbus();
            this.addScore(400);
            this.showBanner("¡NUBE VOLADORA ACTIVADA!");
          }
          this.items.splice(i, 1);
        }
      }

      // Orbes de Ki
      for (const c of this.level.coins) {
        if (!c.collected && DBP.aabb(this.player, c)) {
          c.collected = true;
          DBP.audio.coin();
          this.addCoins(1);
          this.addScore(50);
          this.player.ki = Math.min(this.player.maxKi, this.player.ki + 6);
          this.spawnParticles(c.x + 6, c.y + 6, "#38bdf8", 5);
        }
      }

      // Esferas del Dragón
      for (const db of this.level.dragonBalls) {
        if (!db.collected && DBP.aabb(this.player, db)) {
          db.collected = true;
          DBP.audio.dragonBall();
          this.addScore(1000);
          if (!this.progress.collectedBalls.includes(db.star)) {
            this.progress.collectedBalls.push(db.star);
            this.saveProgress();
          }
          this.showBanner(`¡ESFERA DEL DRAGÓN DE ${db.star} ESTRELLA${db.star > 1 ? "S" : ""}!`);
          this.spawnParticles(db.x + 7, db.y + 7, "#fb923c", 16);
        }
      }

      // Checkpoint
      const cp = this.level.checkpoint;
      if (cp && !cp.activated) {
        if (DBP.aabb(this.player, { x: cp.x, y: cp.y - 16, w: 16, h: 32 })) {
          cp.activated = true;
          this.respawnCheckpoint = { x: cp.x, y: cp.y - 6 };
          DBP.audio.checkpoint();
          this.showBanner("¡RADAR DE CONTROL ACTIVADO!");
          this.spawnParticles(cp.x + 8, cp.y - 6, "#38bdf8", 12);
        }
      }

      // Meta de niveles normales
      if (this.level.goal) {
        const g = this.level.goal;
        if (DBP.aabb(this.player, { x: g.x, y: g.y - 48, w: 18, h: 64 })) {
          this.onLevelGoalReached();
          return;
        }
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 240 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.y -= 22 * dt;
        ft.life -= dt;
        if (ft.life <= 0) this.floatTexts.splice(i, 1);
      }

      const targetCamX = Math.max(
        0,
        Math.min(this.level.pixelWidth - VIEW_W, this.player.x + this.player.w / 2 - VIEW_W * 0.38)
      );
      this.camX += (targetCamX - this.camX) * Math.min(1, dt * 8);
      this.camY = 0;

      this.updateHUD();
    }

    updateHUD() {
      this.ui.score.textContent = String(this.score).padStart(6, "0");
      this.ui.coins.textContent = `×${String(this.coins).padStart(2, "0")}`;
      this.ui.lives.textContent = `×${String(Math.max(0, this.lives)).padStart(2, "0")}`;

      const tags = { earth: "SAIYAJIN", namek: "NAMEK", cell: "CELL", majin: "MAJIN" };
      const world = DBP.WORLDS[this.worldIndex];
      this.ui.world.textContent = `${this.worldIndex + 1}-${this.levelIndex + 1} ${tags[world.theme]}`;
      this.ui.balls.textContent = `★ ${this.progress.collectedBalls.length}/7`;

      const hp = this.player ? this.player.hp : 3;
      const maxHp = this.player ? this.player.maxHp : 3;
      let heartsHtml = "";
      for (let i = 0; i < maxHp; i++) {
        heartsHtml += `<span class="heart-icon ${i < hp ? "" : "empty"}">❤</span>`;
      }
      this.ui.hearts.innerHTML = heartsHtml;

      const ki = this.player ? this.player.ki : 100;
      this.ui.kiFill.style.width = `${Math.round(ki)}%`;
      this.ui.kiFill.classList.toggle("ready", ki >= 30);
    }

    drawBackground(ctx, world, camX) {
      // Cielo estilo anime con bandas horizontales estilizadas
      const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      grad.addColorStop(0, world.skyTop);
      grad.addColorStop(0.65, world.skyBottom);
      grad.addColorStop(1, world.hillShade);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);

      if (world.theme === "earth") {
        // Templo de Kami-sama + sol anime
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(420, 22, 20, 20);
        const kamiX = Math.round(330 - camX * 0.06);
        ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
        ctx.fillRect(kamiX + 18, 44, 4, 24);
        ctx.fillRect(kamiX, 34, 40, 10);
        ctx.fillRect(kamiX + 12, 22, 16, 12);

        // Nubes anime con sombreado inferior
        for (let i = 0; i < 6; i++) {
          const cx = ((i * 140 - camX * 0.16) % (VIEW_W + 120) + (VIEW_W + 120)) % (VIEW_W + 120) - 60;
          const cy = 26 + (i % 2) * 20;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(Math.round(cx), cy, 36, 8);
          ctx.fillRect(Math.round(cx + 7), cy - 5, 20, 5);
          ctx.fillStyle = "#bae6fd";
          ctx.fillRect(Math.round(cx + 2), cy + 6, 32, 3);
        }

        // Montañas lejanas de Monte Paoz
for (let i = 0; i < 4; i++) {
  const fx = ((i * 190 - camX * 0.12) % (VIEW_W + 200) + (VIEW_W + 200)) % (VIEW_W + 200) - 100;

  ctx.fillStyle = "#668f91";
  ctx.beginPath();
  ctx.moveTo(fx - 15, VIEW_H - 45);
  ctx.lineTo(fx + 35, VIEW_H - 125);
  ctx.lineTo(fx + 70, VIEW_H - 80);
  ctx.lineTo(fx + 105, VIEW_H - 135);
  ctx.lineTo(fx + 150, VIEW_H - 45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#83aaa0";
  ctx.fillRect(fx + 31, VIEW_H - 123, 9, 5);
  ctx.fillRect(fx + 101, VIEW_H - 133, 10, 5);
}
 // Montañas verdes de Monte Paoz
for (let i = 0; i < 5; i++) {
  const mx = ((i * 155 - camX * 0.28) % (VIEW_W + 160) + (VIEW_W + 160)) % (VIEW_W + 160) - 80;

  // Montañas irregulares de Monte Paoz
ctx.fillStyle = "#24452d";
ctx.beginPath();
ctx.moveTo(mx - 10, VIEW_H - 45);
ctx.lineTo(mx + 5, VIEW_H - 100);
ctx.lineTo(mx + 23, VIEW_H - 125);
ctx.lineTo(mx + 35, VIEW_H - 115);
ctx.lineTo(mx + 55, VIEW_H - 155);
ctx.lineTo(mx + 68, VIEW_H - 135);
ctx.lineTo(mx + 88, VIEW_H - 105);
ctx.lineTo(mx + 105, VIEW_H - 45);
ctx.closePath();
ctx.fill();

// Luz de las laderas
ctx.fillStyle = "#4d9148";
ctx.beginPath();
ctx.moveTo(mx + 5, VIEW_H - 100);
ctx.lineTo(mx + 23, VIEW_H - 125);
ctx.lineTo(mx + 35, VIEW_H - 115);
ctx.lineTo(mx + 18, VIEW_H - 75);
ctx.lineTo(mx + 5, VIEW_H - 65);
ctx.closePath();
ctx.fill();

// Segunda zona iluminada
ctx.fillStyle = "#639f4d";
ctx.beginPath();
ctx.moveTo(mx + 55, VIEW_H - 155);
ctx.lineTo(mx + 68, VIEW_H - 135);
ctx.lineTo(mx + 88, VIEW_H - 105);
ctx.lineTo(mx + 72, VIEW_H - 115);
ctx.lineTo(mx + 60, VIEW_H - 125);
ctx.closePath();
ctx.fill();
  // Árboles
  ctx.fillStyle = "#70452b";
  ctx.fillRect(Math.round(mx + 90), VIEW_H - 75, 8, 30);

  ctx.fillStyle = "#26733b";
  ctx.fillRect(Math.round(mx + 78), VIEW_H - 100, 32, 24);
  ctx.fillRect(Math.round(mx + 84), VIEW_H - 110, 20, 12);
  ctx.fillRect(Math.round(mx + 73), VIEW_H - 91, 10, 12);

  ctx.fillStyle = "#58a84e";
  ctx.fillRect(Math.round(mx + 84), VIEW_H - 99, 12, 7);
}

        ctx.fillStyle = world.hillColor;
        for (let i = 0; i < 6; i++) {
          const hx = ((i * 120 - camX * 0.42) % (VIEW_W + 120) + (VIEW_W + 120)) % (VIEW_W + 120) - 60;
          ctx.beginPath();
          ctx.arc(hx + 45, VIEW_H - 36, 46, Math.PI, 0);
          ctx.fill();
        }
        // Vegetación lejana para cubrir visualmente los huecos
ctx.fillStyle = "#315f35";
ctx.fillRect(0, VIEW_H - 38, VIEW_W, 38);

ctx.fillStyle = "#477e3e";
for (let i = 0; i < 18; i++) {
  const vx = ((i * 38 - camX * 0.18) % (VIEW_W + 40) + (VIEW_W + 40)) % (VIEW_W + 40) - 20;
  ctx.fillRect(Math.round(vx), VIEW_H - 44, 22, 8);
  ctx.fillRect(Math.round(vx + 5), VIEW_H - 50, 12, 8);
}
      } else if (world.theme === "namek") {
        ctx.fillStyle = "#fde047";
        ctx.fillRect(68, 22, 18, 18);
        ctx.fillRect(100, 40, 12, 12);
        ctx.fillStyle = "#e0f2fe";
        ctx.fillRect(410, 28, 16, 16);

        const shipX = Math.round(280 - camX * 0.08);
        ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
        ctx.fillRect(shipX, 78, 36, 12);
        ctx.fillRect(shipX + 8, 68, 20, 10);

        for (let i = 0; i < 6; i++) {
          const mx = ((i * 135 - camX * 0.25) % (VIEW_W + 140) + (VIEW_W + 140)) % (VIEW_W + 140) - 70;
          ctx.fillStyle = world.hillShade;
          ctx.fillRect(Math.round(mx), VIEW_H - 115, 22, 75);
          ctx.fillStyle = "#2dd4bf";
          ctx.fillRect(Math.round(mx - 8), VIEW_H - 128, 38, 16);
          ctx.fillStyle = "#99f6e4";
          ctx.fillRect(Math.round(mx - 6), VIEW_H - 128, 14, 5);
        }
      } else if (world.theme === "cell") {
        // Arena de los Juegos de Cell: sol dorado + pilares de piedra del estadio
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(390, 26, 22, 22);

        for (let i = 0; i < 6; i++) {
          const tx = ((i * 120 - camX * 0.24) % (VIEW_W + 120) + (VIEW_W + 120)) % (VIEW_W + 120) - 60;
          ctx.fillStyle = "#334155";
          ctx.fillRect(Math.round(tx), VIEW_H - 125, 22, 85);
          ctx.fillStyle = "#84cc16";
          ctx.fillRect(Math.round(tx - 4), VIEW_H - 131, 30, 8);
          ctx.fillStyle = "#facc15";
          ctx.fillRect(Math.round(tx + 6), VIEW_H - 115, 10, 10);
        }
      } else {
        // Reino Majin: estrellas + relámpagos cósmicos + monolitos
        ctx.fillStyle = "#f472b6";
        for (let i = 0; i < 18; i++) {
          const sx = (i * 47 + Math.floor(camX * 0.1)) % VIEW_W;
          const sy = (i * 29) % 140 + 12;
          ctx.fillRect(sx, sy, 2, 2);
        }
        for (let i = 0; i < 7; i++) {
          const tx = ((i * 110 - camX * 0.25) % (VIEW_W + 110) + (VIEW_W + 110)) % (VIEW_W + 110) - 55;
          const th = 78 + (i % 3) * 20;
          ctx.fillStyle = world.hillShade;
          ctx.fillRect(Math.round(tx), VIEW_H - 48 - th, 28, th);
          ctx.fillStyle = "#facc15";
          ctx.fillRect(Math.round(tx + 9), VIEW_H - 48 - th + 8, 10, 6);
        }
      }
    }

    drawWorld() {
      const ctx = this.ctx;
      const lvl = this.level || DBP.createLevelState(0, 0);
      const world = lvl.world;
      const tiles = DBP.sprites.tiles[world.theme];

      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTimer > 0) {
        shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
        shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
      }

      const camX = Math.round(this.camX + shakeX);
      const camY = Math.round(this.camY + shakeY);

      this.drawBackground(ctx, world, camX);

      const startCol = Math.max(0, Math.floor(camX / TILE));
      const endCol = Math.min(lvl.width - 1, Math.ceil((camX + VIEW_W) / TILE));

      for (let ty = 0; ty < lvl.height; ty++) {
        for (let tx = startCol; tx <= endCol; tx++) {
          const ch = lvl.grid[ty][tx];
          if (ch === ".") continue;

          const sx = tx * TILE - camX;
          let sy = ty * TILE - camY;

          if (ch === "#") {
            const above = ty > 0 ? lvl.grid[ty - 1][tx] : ".";
            ctx.drawImage(above === "#" ? tiles.groundFill : tiles.groundTop, sx, sy);
          } else if (ch === "B") {
            ctx.drawImage(tiles.crackedRock, sx, sy);
          } else if (ch === "S") {
            ctx.drawImage(tiles.solid, sx, sy);
          } else if (ch === "?") {
            const meta = lvl.blocksMeta.get(`${tx},${ty}`);
            if (meta) sy += Math.round(meta.bumpOffset);
            const cImg = Math.floor(this.globalTimer * 4) % 2 === 0 ? tiles.cap1 : tiles.cap2;
            ctx.drawImage(cImg, sx, sy);
          } else if (ch === "U") {
            const meta = lvl.blocksMeta.get(`${tx},${ty}`);
            if (meta) sy += Math.round(meta.bumpOffset);
            ctx.drawImage(tiles.capUsed, sx, sy);
          } else if (ch === "[") {
            ctx.drawImage(tiles.pillarTopL, sx, sy);
          } else if (ch === "]") {
            ctx.drawImage(tiles.pillarTopR, sx, sy);
          } else if (ch === "(") {
            ctx.drawImage(tiles.pillarBodyL, sx, sy);
          } else if (ch === ")") {
            ctx.drawImage(tiles.pillarBodyR, sx, sy);
          } else if (ch === "^") {
            ctx.drawImage(tiles.spike, sx, sy);
          } else if (ch === "=") {
            ctx.drawImage(tiles.bridge, sx, sy);
          }
        }
      }

      for (const mp of lvl.movingPlatforms) {
        const px = Math.round(mp.x - camX);
        const py = Math.round(mp.y - camY);
        ctx.fillStyle = "#0284c7";
        ctx.fillRect(px, py, mp.w, mp.h);
        ctx.fillStyle = "#7dd3fc";
        ctx.fillRect(px, py, mp.w, 2);
      }

      if (lvl.checkpoint) {
        const cx = Math.round(lvl.checkpoint.x - camX);
        const cy = Math.round(lvl.checkpoint.y - camY - 16);
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(cx + 6, cy + 10, 3, 22);
        ctx.fillStyle = lvl.checkpoint.activated ? "#4ade80" : "#ef4444";
        ctx.beginPath();
        ctx.arc(cx + 7, cy + 8, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (lvl.goal) {
        const gx = Math.round(lvl.goal.x - camX);
        const gy = Math.round(lvl.goal.y - camY - 48);
        ctx.save();
        ctx.globalAlpha = 0.45 + Math.sin(this.globalTimer * 6) * 0.2;
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(gx + 2, gy, 14, 64);
        ctx.restore();
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(gx + 7, gy, 4, 64);
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(gx, gy + 58, 18, 6);
      }

      for (const c of lvl.coins) {
        if (c.collected) continue;
        const bob = Math.sin(this.globalTimer * 5 + c.bobPhase) * 2;
        const img = Math.floor(this.globalTimer * 6) % 2 === 0 ? DBP.sprites.items.orb1 : DBP.sprites.items.orb2;
        ctx.drawImage(img, Math.round(c.x - camX), Math.round(c.y - camY + bob));
      }

      for (const db of lvl.dragonBalls) {
        if (db.collected) continue;
        const bob = Math.sin(this.globalTimer * 4 + db.bobPhase) * 2.5;
        const dx = Math.round(db.x - camX);
        const dy = Math.round(db.y - camY + bob);
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(this.globalTimer * 8) * 0.15;
        ctx.fillStyle = "#fde047";
        ctx.fillRect(dx - 2, dy - 2, 18, 18);
        ctx.restore();
        ctx.drawImage(DBP.sprites.items.dragonBall, dx, dy);
      }

      for (const it of this.items) {
        const ix = Math.round(it.x - camX);
        const iy = Math.round(it.y - camY);
        if (it.type === "senzu") ctx.drawImage(DBP.sprites.items.senzu, ix, iy);
        else if (it.type === "ssjOrb") ctx.drawImage(DBP.sprites.items.ssjOrb, ix, iy);
        else if (it.type === "nimbus") ctx.drawImage(DBP.sprites.nimbus.right, ix - 3, iy);
      }

      for (const en of this.enemies) en.draw(ctx, camX, camY);
      for (const boss of this.bosses) boss.draw(ctx, camX, camY);
      if (this.player) this.player.draw(ctx, camX, camY);

      for (const b of this.beams) {
        const bx = b.dir === 1 ? b.x - camX : b.x - b.length - camX;
        const by = b.y - camY;
        const alpha = Math.max(0.25, b.life / 0.34);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = b.ssj ? "#facc15" : "#0284c7";
        ctx.fillRect(Math.round(bx), Math.round(by), b.length, b.h);
        ctx.fillStyle = b.ssj ? "#fef08a" : "#7dd3fc";
        ctx.fillRect(Math.round(bx), Math.round(by + 3), b.length, Math.max(2, b.h - 6));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(Math.round(bx), Math.round(by + b.h * 0.35), b.length, Math.max(2, b.h * 0.3));
        ctx.restore();
      }

      for (const pr of this.projectiles) {
        const px = Math.round(pr.x - camX);
        const py = Math.round(pr.y - camY);
        ctx.fillStyle = pr.color;
        ctx.fillRect(px, py, pr.w, pr.h);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(px + 2, py + 1, Math.max(2, pr.w - 4), Math.max(2, pr.h - 2));
      }

      for (const p of this.particles) {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - camX), Math.round(p.y - camY), p.size, p.size);
      }

      ctx.font = "bold 9px monospace";
      for (const ft of this.floatTexts) {
        ctx.fillStyle = "#000";
        ctx.fillText(ft.text, Math.round(ft.x - camX + 1), Math.round(ft.y - camY + 1));
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x - camX), Math.round(ft.y - camY));
      }

      // Líneas de velocidad / destello anime durante transformaciones y Kamehameha
      if (this.animeFlashTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.45, this.animeFlashTimer * 1.8);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 1;
        for (let i = 0; i < 10; i++) {
          const y = (i * 29 + Math.floor(this.globalTimer * 220)) % VIEW_H;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(VIEW_W, y - 14);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Barras de vida de Jefes activos (soporta dúo simultáneo y jefes multifase)
      const activeBosses = this.bosses.filter((b) => b.active && !b.dead);
      if (activeBosses.length === 1) {
        const b = activeBosses[0];
        const barW = 210;
        const bx = (VIEW_W - barW) / 2;
        const by = 14;
        ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
        ctx.fillRect(bx - 5, by - 11, barW + 10, 24);
        ctx.fillStyle = "#fde047";
        ctx.font = "bold 8px monospace";
        const phaseTxt =
          b.phases.length > 1 ? ` [FASE ${b.phaseIndex + 1}/${b.phases.length}]` : "";
        ctx.fillText(`${b.name}${phaseTxt}`, bx, by - 2);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(bx, by + 2, barW, 7);
        ctx.fillStyle = b.barColor;
        ctx.fillRect(bx, by + 2, Math.round((b.hp / b.maxHp) * barW), 7);
      } else if (activeBosses.length > 1) {
        activeBosses.forEach((b, idx) => {
          const barW = 145;
          const bx = idx === 0 ? 48 : VIEW_W - barW - 48;
          const by = 14;
          ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
          ctx.fillRect(bx - 4, by - 11, barW + 8, 23);
          ctx.fillStyle = "#fde047";
          ctx.font = "bold 8px monospace";
          ctx.fillText(b.name, bx, by - 2);
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(bx, by + 2, barW, 6);
          ctx.fillStyle = b.barColor;
          ctx.fillRect(bx, by + 2, Math.round((b.hp / b.maxHp) * barW), 6);
        });
      }

      if (this.state === "playing" && this.mouse.inside) {
        const mx = Math.round(this.mouse.x);
        const my = Math.round(this.mouse.y);
        ctx.fillStyle = "#fde047";
        ctx.fillRect(mx - 4, my, 3, 1);
        ctx.fillRect(mx + 2, my, 3, 1);
        ctx.fillRect(mx, my - 4, 1, 3);
        ctx.fillRect(mx, my + 2, 1, 3);
      }
    }

    loop(now) {
      const frameDt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      const fixedDt = 1 / 60;
      this.accumulator += frameDt;
      while (this.accumulator >= fixedDt) {
        this.update(fixedDt);
        this.accumulator -= fixedDt;
      }

      this.drawWorld();
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    DBP.game = new Game();
  });
})();
