(function () {
  "use strict";

  const DBP = (window.DBP = window.DBP || {});

  function aabb(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  class Player {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.w = 12;
      this.h = 18;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.onGround = false;
      this.crouching = false;

      this.hp = 3;
      this.maxHp = 3;
      this.ssj = false;
      this.ki = 100;
      this.maxKi = 100;

      this.nimbusTimer = 0;
      this.invulnTimer = 0;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;

      this.attackCooldown = 0;
      this.attackAnimTimer = 0;
      this.poleHitbox = null;

      this.charging = false;
      this.chargeTime = 0;
      this.chargeSoundTick = 0;
      this.aimAngle = 0;

      this.animTimer = 0;
      this.standingPlatform = null;
    }

    getCenter() {
      return { x: this.x + this.w / 2, y: this.y + this.h / 2 };
    }

    transformSSJ() {
      this.ssj = true;
      this.maxHp = 4;
      this.hp = Math.min(this.maxHp, this.hp + 1);
      this.ki = this.maxKi;
    }

    heal() {
      if (this.hp < this.maxHp) this.hp++;
      this.ki = Math.min(this.maxKi, this.ki + 50);
    }

    activateNimbus() {
      this.nimbusTimer = 10.0;
    }

    takeDamage(game) {
      if (this.invulnTimer > 0) return false;
      DBP.audio.hurt();
      game.addShake(5);

      if (this.ssj) {
        this.ssj = false;
        this.maxHp = 3;
        this.hp = Math.min(this.hp, 3);
      } else {
        this.hp--;
      }

      this.nimbusTimer = 0;
      this.charging = false;
      this.chargeTime = 0;
      this.invulnTimer = 1.4;
      this.vy = -190;
      this.vx = -this.facing * 95;

      game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#ef4444", 10);
      return true;
    }

    startAttack(worldMouseX, worldMouseY, game) {
      if (this.attackCooldown > 0) return;

      const c = this.getCenter();
      const dx = worldMouseX - c.x;
      const dy = worldMouseY - c.y;
      if (Math.abs(dx) > 2) this.facing = dx >= 0 ? 1 : -1;
      this.aimAngle = Math.atan2(dy, dx);

      this.attackCooldown = this.ssj ? 0.16 : 0.22;
      this.attackAnimTimer = 0.18;

      const reach = this.ssj ? 32 : 26;
      this.poleHitbox = {
        x: this.facing === 1 ? this.x + this.w : this.x - reach,
        y: this.y + 2,
        w: reach,
        h: 14,
        timer: 0.13,
        hitIds: new Set(),
      };
      DBP.audio.poleSwing();

      const speed = this.ssj ? 335 : 285;
      game.projectiles.push({
        fromPlayer: true,
        type: "ki",
        x: c.x + this.facing * 8 - 4,
        y: c.y - 3,
        w: 8,
        h: 6,
        vx: Math.cos(this.aimAngle) * speed,
        vy: Math.sin(this.aimAngle) * speed,
        damage: this.ssj ? 2 : 1,
        color: this.ssj ? "#fde047" : "#38bdf8",
        life: 1.2,
      });
      DBP.audio.kiBlast();

      this.charging = true;
      this.chargeTime = 0;
      this.chargeSoundTick = 0;
    }

    releaseAttack(worldMouseX, worldMouseY, game) {
      if (!this.charging) return;

      const c = this.getCenter();
      const dx = worldMouseX - c.x;
      if (Math.abs(dx) > 2) this.facing = dx >= 0 ? 1 : -1;

      if (this.chargeTime >= 0.62 && this.ki >= 30) {
        this.ki = Math.max(0, this.ki - 35);
        this.attackAnimTimer = 0.36;
        DBP.audio.kamehameha();
        game.addShake(7);
        game.animeFlashTimer = 0.18;

        const dir = this.facing;
        const beamH = this.ssj ? 18 : 14;
        game.beams.push({
          x: dir === 1 ? c.x + 8 : c.x - 8,
          y: c.y - beamH / 2,
          dir,
          length: 270,
          h: beamH,
          damage: this.ssj ? 6 : 4,
          life: 0.34,
          maxLife: 0.34,
          ssj: this.ssj,
          hitIds: new Set(),
        });

        game.spawnParticles(c.x + dir * 10, c.y, this.ssj ? "#fde047" : "#38bdf8", 16);
      }

      this.charging = false;
      this.chargeTime = 0;
    }

    update(dt, input, game) {
      this.animTimer += dt;
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      if (this.attackAnimTimer > 0) this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
      if (this.nimbusTimer > 0) this.nimbusTimer = Math.max(0, this.nimbusTimer - dt);

      const regenRate = this.ssj ? 35 : 26;
      this.ki = Math.min(this.maxKi, this.ki + regenRate * dt);

      if (this.poleHitbox) {
        this.poleHitbox.timer -= dt;
        const reach = this.ssj ? 32 : 26;
        this.poleHitbox.x = this.facing === 1 ? this.x + this.w : this.x - reach;
        this.poleHitbox.y = this.y + 2;
        if (this.poleHitbox.timer <= 0) this.poleHitbox = null;
      }

      if (this.charging) {
        this.chargeTime += dt;
        this.chargeSoundTick += dt;
        if (this.chargeTime > 0.24 && this.chargeSoundTick >= 0.12) {
          this.chargeSoundTick = 0;
          const p = Math.min(1, this.chargeTime / 0.62);
          DBP.audio.kameChargeTick(p);
          const c = this.getCenter();
          game.spawnParticles(
            c.x + this.facing * 8,
            c.y,
            this.chargeTime >= 0.62 ? "#fef08a" : "#38bdf8",
            2
          );
        }
      }

      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveDir !== 0 && !this.charging) this.facing = moveDir;

      if (this.nimbusTimer > 0) {
        const flySpeed = this.ssj ? 175 : 150;
        const verticalDir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        this.vx += (moveDir * flySpeed - this.vx) * Math.min(1, dt * 12);
        this.vy += (verticalDir * flySpeed - this.vy) * Math.min(1, dt * 12);
        this.onGround = false;
        this.crouching = false;

        if (Math.random() < 0.35) {
          game.spawnParticles(this.x + this.w / 2, this.y + this.h, "#fde047", 1);
        }

        game.moveAndCollidePlayer(this, dt, true);
        return;
      }

      this.crouching = Boolean(input.down && this.onGround);
      const maxSpeed = this.ssj ? 158 : 134;
      const accel = this.onGround ? 820 : 560;
      const decel = this.onGround ? 900 : 180;

      if (moveDir !== 0 && !this.crouching) {
        const target = moveDir * maxSpeed * (this.charging ? 0.55 : 1);
        if (this.vx < target) this.vx = Math.min(target, this.vx + accel * dt);
        else if (this.vx > target) this.vx = Math.max(target, this.vx - accel * dt);
      } else {
        if (this.vx > 0) this.vx = Math.max(0, this.vx - decel * dt);
        if (this.vx < 0) this.vx = Math.min(0, this.vx + decel * dt);
      }

      if (this.onGround) this.coyoteTimer = 0.095;
      else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

      if (input.jumpPressed) this.jumpBufferTimer = 0.11;
      else this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = this.ssj ? -305 : -288;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.standingPlatform = null;
        DBP.audio.jump(this.ssj);
        game.spawnParticles(this.x + this.w / 2, this.y + this.h, "#e2e8f0", 4);
      }

      const gravity = this.vy < 0 && input.up ? 610 : this.vy < 0 ? 1220 : 960;
      this.vy = Math.min(390, this.vy + gravity * dt);

      game.moveAndCollidePlayer(this, dt, false);
    }

    draw(ctx, camX, camY) {
      if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) return;

      const sx = Math.round(this.x - camX - 2);
      const sy = Math.round(this.y - camY - 2);
      const dirKey = this.facing === 1 ? "right" : "left";
      const bank = this.ssj ? DBP.sprites.goku.ssj : DBP.sprites.goku.base;

      if (this.ssj) {
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(this.animTimer * 16) * 0.15;
        ctx.fillStyle = "#fde047";
        ctx.fillRect(sx - 1, sy - 1, 18, 22);
        ctx.restore();
      }

      if (this.nimbusTimer > 0) {
        const nimbusSprite = DBP.sprites.nimbus[dirKey];
        const bob = Math.sin(this.animTimer * 10) * 1.5;
        ctx.drawImage(nimbusSprite, sx - 3, sy + 14 + bob);
      }

      let frame = bank.idle;
      if (this.charging) frame = bank.charge;
      else if (this.attackAnimTimer > 0) frame = bank.attack;
      else if (!this.onGround && this.nimbusTimer <= 0) frame = bank.jump;
      else if (this.crouching) frame = bank.crouch;
      else if (Math.abs(this.vx) > 12) {
        frame = Math.floor(this.animTimer * 11) % 2 === 0 ? bank.run1 : bank.run2;
      }

      ctx.drawImage(frame[dirKey], sx, sy);

      if (this.poleHitbox) {
        const px = Math.round(this.poleHitbox.x - camX);
        const py = Math.round(this.poleHitbox.y - camY + 5);
        ctx.fillStyle = "#dc2626";
        ctx.fillRect(px, py, this.poleHitbox.w, 3);
        ctx.fillStyle = "#fef08a";
        ctx.fillRect(this.facing === 1 ? px + this.poleHitbox.w - 4 : px, py, 4, 3);
      }

      if (this.charging && this.chargeTime > 0.15) {
        const ready = this.chargeTime >= 0.62 && this.ki >= 30;
        const r = Math.min(8, 2 + this.chargeTime * 9);
        const cx = Math.round(this.x + this.w / 2 - camX + this.facing * 8);
        const cy = Math.round(this.y + this.h / 2 - camY);
        ctx.save();
        ctx.fillStyle = ready ? "#fde047" : "#38bdf8";
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  class Enemy {
    constructor(spec) {
      this.id = Math.random().toString(36).slice(2);
      this.type = spec.type;
      this.x = spec.x;
      this.y = spec.y;
      this.anchorX = spec.x;
      this.baseY = spec.y;
      this.vx = -38;
      this.vy = 0;
      this.facing = -1;
      this.dead = false;
      this.flashTimer = 0;
      this.timer = Math.random() * 3;

      this.w = 14;
      this.h = 16;
      this.hp = 2;

      this.fuseActive = false;
      this.fuseTimer = 0;
      this.burstCount = 0;
      this.actionTimer = 1.0 + Math.random() * 0.8;
      this.swooping = false;
      this.aiming = false;
      this.aimTimer = 0;
      this.charging = false;
      this.shieldOn = false;
      this.wasAirborne = false;
      this.absorbedBoost = 0;

      if (this.type === "saibaman") {
        this.hp = 1;
        this.h = 15;
        this.vx = -42;
      } else if (this.type === "rrRobot") {
        this.hp = 2;
        this.vx = -34;
      } else if (this.type === "pterodactyl") {
        this.hp = 1;
        this.w = 16;
        this.h = 13;
        this.vx = -52;
      } else if (this.type === "appule") {
        this.hp = 2;
        this.vx = -32;
      } else if (this.type === "dodoriaGuard") {
        this.hp = 4;
        this.w = 16;
        this.h = 17;
        this.vx = -28;
      } else if (this.type === "friezaDrone") {
        this.hp = 2;
        this.w = 15;
        this.h = 15;
        this.vx = -35;
      } else if (this.type === "android19") {
        this.hp = 3;
        this.vx = -34;
      } else if (this.type === "geroBot") {
        this.hp = 4;
        this.vx = -26;
      } else if (this.type === "cellJr") {
        this.hp = 2;
        this.w = 12;
        this.h = 14;
        this.vx = -54;
      } else if (this.type === "puiPui") {
        this.hp = 3;
        this.vx = -36;
      } else if (this.type === "yakon") {
        this.hp = 4;
        this.w = 16;
        this.h = 17;
        this.vx = -34;
      } else if (this.type === "babidiMage") {
        this.hp = 2;
        this.vx = 0;
      }
    }

    onProjectileHit(pr, game) {
      if (this.type === "friezaDrone" && this.shieldOn && pr.type === "ki") {
        pr.vx = -pr.vx;
        pr.vy = -40;
        pr.fromPlayer = false;
        pr.color = "#38bdf8";
        DBP.audio.shieldDeflect();
        game.addFloatText("¡ESCUDO!", this.x - 6, this.y - 6, "#38bdf8");
        return false;
      }

      if ((this.type === "yakon" || this.type === "android19") && pr.type === "ki") {
        const hitFromFront =
          (this.facing === 1 && pr.vx < 0) || (this.facing === -1 && pr.vx > 0);
        if (hitFromFront) {
          this.hp = Math.min(6, this.hp + 1);
          this.absorbedBoost = Math.min(2, this.absorbedBoost + 1);
          DBP.audio.absorbKi();
          game.addFloatText("¡ABSORBIDO!", this.x - 12, this.y - 8, "#4ade80");
          game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#4ade80", 6);
          return true;
        }
      }

      this.takeDamage(pr.damage || 1, game, "ki");
      return true;
    }

    takeDamage(amount, game, source = "melee") {
      if (this.dead) return;
      this.hp -= amount;
      this.flashTimer = 0.14;

      if (this.hp <= 0) {
        this.dead = true;
        DBP.audio.enemyDefeat();
        game.addScore(180);
        game.player.ki = Math.min(game.player.maxKi, game.player.ki + 12);
        game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#f97316", 10);
        game.addFloatText("+180", this.x, this.y - 4, "#fde047");

        if (this.type === "saibaman" && source === "melee") {
          const dist = Math.hypot(game.player.x - this.x, game.player.y - this.y);
          if (dist < 26) this.explode(game);
        }
      } else {
        DBP.audio.bump();
        game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#ffffff", 4);
      }
    }

    explode(game) {
      this.dead = true;
      DBP.audio.explosion();
      game.addShake(4);
      game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#ef4444", 16);
      game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#fde047", 10);
      const dist = Math.hypot(
        game.player.x + game.player.w / 2 - (this.x + this.w / 2),
        game.player.y + game.player.h / 2 - (this.y + this.h / 2)
      );
      if (dist < 34) game.player.takeDamage(game);
    }

    update(dt, game) {
      if (this.dead) return;
      this.timer += dt;
      if (this.flashTimer > 0) this.flashTimer -= dt;

      const dx = game.player.x - this.x;
      const dy = game.player.y - this.y;

      if (this.type === "saibaman") {
        if (this.fuseActive) {
          this.fuseTimer -= dt;
          this.vx *= 0.8;
          if (this.fuseTimer <= 0) this.explode(game);
          return;
        }
        if (Math.abs(dx) < 28 && Math.abs(dy) < 24) {
          this.fuseActive = true;
          this.fuseTimer = 0.55;
          game.addFloatText("¡BOOM!", this.x - 4, this.y - 8, "#ef4444");
          return;
        }
        if (Math.abs(dx) < 130 && this.vy === 0 && Math.random() < 0.025) {
          this.vx = dx >= 0 ? 75 : -75;
          this.vy = -190;
        }
        this.vy = Math.min(360, this.vy + 880 * dt);
        if (game.moveEnemy(this, dt)) this.vx = -this.vx;
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      if (this.type === "rrRobot") {
        this.actionTimer -= dt;
        if (this.burstCount > 0 && this.actionTimer <= 0) {
          this.burstCount--;
          this.actionTimer = 0.22;
          const dir = dx >= 0 ? 1 : -1;
          this.facing = dir;
          game.projectiles.push({
            fromPlayer: false,
            type: "laser",
            x: this.x + (dir === 1 ? this.w : -6),
            y: this.y + 6,
            w: 8,
            h: 3,
            vx: dir * 160,
            vy: 0,
            color: "#ef4444",
            life: 2.0,
          });
          return;
        }
        if (this.actionTimer <= 0 && Math.abs(dx) < 195 && Math.abs(dy) < 42) {
          this.burstCount = 2;
          this.actionTimer = 0.25;
        } else if (this.actionTimer < -0.5) {
          this.actionTimer = 2.0;
        }
        this.vy = Math.min(360, this.vy + 880 * dt);
        if (game.moveEnemy(this, dt)) this.vx = -this.vx;
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      if (this.type === "pterodactyl") {
        if (!this.swooping) {
          this.x += this.vx * dt;
          this.y = this.baseY + Math.sin(this.timer * 3.5) * 8;
          this.facing = this.vx >= 0 ? 1 : -1;
          if (game.checkHorizontalBlock(this) || Math.abs(this.x - this.anchorX) > 110) {
            this.vx = -this.vx;
          }
          if (Math.abs(dx) < 64 && dy > 16 && dy < 110) {
            this.swooping = true;
            this.actionTimer = 0;
            this.facing = dx >= 0 ? 1 : -1;
          }
        } else {
          this.actionTimer += dt;
          this.x += this.facing * 95 * dt;
          this.y = this.baseY + Math.sin(this.actionTimer * Math.PI * 1.1) * 56;
          if (this.actionTimer >= 0.92) {
            this.swooping = false;
            this.y = this.baseY;
          }
        }
        return;
      }

      if (this.type === "appule") {
        this.actionTimer -= dt;
        if (this.aiming) {
          this.aimTimer -= dt;
          this.facing = dx >= 0 ? 1 : -1;
          if (this.aimTimer <= 0) {
            this.aiming = false;
            this.actionTimer = 2.1;
            const angle = Math.atan2(dy, dx);
            game.projectiles.push({
              fromPlayer: false,
              type: "plasma",
              x: this.x + this.w / 2,
              y: this.y + 6,
              w: 6,
              h: 6,
              vx: Math.cos(angle) * 145,
              vy: Math.sin(angle) * 145,
              color: "#c084fc",
              life: 2.2,
            });
          }
          return;
        }
        if (this.actionTimer <= 0 && Math.abs(dx) < 200) {
          this.aiming = true;
          this.aimTimer = 0.48;
          return;
        }
        this.vy = Math.min(360, this.vy + 880 * dt);
        if (game.moveEnemy(this, dt)) this.vx = -this.vx;
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      if (this.type === "dodoriaGuard") {
        if (!this.charging && Math.abs(dx) < 165 && Math.abs(dy) < 26) {
          this.charging = true;
          this.facing = dx >= 0 ? 1 : -1;
          this.vx = this.facing * 145;
          this.actionTimer = 1.05;
          game.addFloatText("¡CARGA!", this.x - 4, this.y - 6, "#f472b6");
        }
        if (this.charging) {
          this.actionTimer -= dt;
          if (this.actionTimer <= 0) {
            this.charging = false;
            this.vx = this.facing * 28;
          }
        }
        this.vy = Math.min(360, this.vy + 880 * dt);
        if (game.moveEnemy(this, dt)) {
          this.vx = -this.vx;
          this.charging = false;
        }
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      if (this.type === "friezaDrone") {
        this.shieldOn = Math.floor(this.timer / 1.9) % 2 === 0;
        this.x += this.vx * dt;
        this.y = this.baseY + Math.sin(this.timer * 3) * 12;
        this.facing = this.vx >= 0 ? 1 : -1;
        if (game.checkHorizontalBlock(this) || Math.abs(this.x - this.anchorX) > 95) {
          this.vx = -this.vx;
        }
        return;
      }

      // MUNDO 3 (CELL): ANDROIDE 19 (absorbe Ki frontal + persigue)
      if (this.type === "android19") {
        const speed = 34 + this.absorbedBoost * 16;
        if (Math.abs(dx) < 150 && Math.abs(dy) < 34) {
          this.vx = (dx >= 0 ? 1 : -1) * speed;
        }
        this.vy = Math.min(360, this.vy + 880 * dt);
        if (game.moveEnemy(this, dt)) this.vx = -this.vx;
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      // MUNDO 3 (CELL): BIO-ROBOT DR. GERO (dispara Puño Cohete pesado)
      if (this.type === "geroBot") {
        this.actionTimer -= dt;
        if (this.actionTimer <= 0 && Math.abs(dx) < 200 && Math.abs(dy) < 38) {
          this.actionTimer = 2.1;
          const dir = dx >= 0 ? 1 : -1;
          this.facing = dir;
          game.projectiles.push({
            fromPlayer: false,
            type: "rocket",
            x: this.x + (dir === 1 ? this.w : -8),
            y: this.y + 6,
            w: 10,
            h: 6,
            vx: dir * 155,
            vy: 0,
            color: "#f97316",
            life: 2.1,
          });
          DBP.audio.kiBlast();
        }
        this.vy = Math.min(360, this.vy + 880 * dt);
        if (game.moveEnemy(this, dt)) this.vx = -this.vx;
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      // MUNDO 3 (CELL): CELL JR. (ágil, vuela en zigzag y lanza mini-ondas azules)
      if (this.type === "cellJr") {
        this.x += this.vx * dt;
        this.y = this.baseY + Math.sin(this.timer * 5.2) * 18;
        this.facing = dx >= 0 ? 1 : -1;
        if (game.checkHorizontalBlock(this) || Math.abs(this.x - this.anchorX) > 105) {
          this.vx = -this.vx;
        }
        this.actionTimer -= dt;
        if (this.actionTimer <= 0 && Math.abs(dx) < 190) {
          this.actionTimer = 1.65;
          const ang = Math.atan2(dy, dx);
          game.projectiles.push({
            fromPlayer: false,
            type: "plasma",
            x: this.x + this.w / 2,
            y: this.y + 5,
            w: 6,
            h: 6,
            vx: Math.cos(ang) * 155,
            vy: Math.sin(ang) * 155,
            color: "#38bdf8",
            life: 1.9,
          });
        }
        return;
      }

      // MUNDO 4 (MAJIN): PUI PUI
      if (this.type === "puiPui") {
        this.actionTimer -= dt;
        if (this.vy === 0 && this.wasAirborne) {
          this.wasAirborne = false;
          DBP.audio.shockwave();
          game.spawnParticles(this.x + this.w / 2, this.y + this.h, "#a855f7", 8);
          [-1, 1].forEach((dir) => {
            game.projectiles.push({
              fromPlayer: false,
              type: "shockwave",
              x: this.x + this.w / 2,
              y: this.y + this.h - 6,
              w: 8,
              h: 6,
              vx: dir * 125,
              vy: 0,
              color: "#c084fc",
              life: 0.75,
            });
          });
        }
        if (this.actionTimer <= 0 && this.vy === 0 && Math.abs(dx) < 200) {
          this.actionTimer = 2.1;
          this.facing = dx >= 0 ? 1 : -1;
          this.vx = this.facing * 55;
          this.vy = -245;
          this.wasAirborne = true;
        }
        this.vy = Math.min(380, this.vy + 820 * dt);
        if (game.moveEnemy(this, dt)) this.vx = -this.vx;
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      // MUNDO 4 (MAJIN): YAKON
      if (this.type === "yakon") {
        const speed = 34 + this.absorbedBoost * 20;
        if (Math.abs(dx) < 160 && Math.abs(dy) < 36) {
          this.vx = (dx >= 0 ? 1 : -1) * speed;
        }
        this.vy = Math.min(360, this.vy + 880 * dt);
        if (game.moveEnemy(this, dt)) this.vx = -this.vx;
        this.facing = this.vx >= 0 ? 1 : -1;
        return;
      }

      // MUNDO 4 (MAJIN): HECHICERO DE BABIDI
      if (this.type === "babidiMage") {
        this.facing = dx >= 0 ? 1 : -1;
        this.actionTimer -= dt;
        if (this.actionTimer <= 0 && Math.abs(dx) < 220) {
          this.actionTimer = 2.4;
          DBP.audio.teleport();
          game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#a855f7", 8);
          const offset = (Math.random() > 0.5 ? 1 : -1) * 32;
          this.x = Math.max(16, Math.min(game.level.pixelWidth - 32, this.anchorX + offset));
          this.y = this.baseY - (Math.random() > 0.5 ? 16 : 0);
          game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#fde047", 8);

          const dir = game.player.x >= this.x ? 1 : -1;
          game.projectiles.push({
            fromPlayer: false,
            type: "gravityOrb",
            gravity: 340,
            x: this.x + this.w / 2,
            y: this.y + 4,
            w: 7,
            h: 7,
            vx: dir * 95,
            vy: -165,
            color: "#f472b6",
            life: 2.5,
          });
        }
      }
    }

    draw(ctx, camX, camY) {
      if (this.dead) return;
      const sx = Math.round(this.x - camX - 1);
      const sy = Math.round(this.y - camY - 1);
      const dir = this.facing === 1 ? "right" : "left";

      ctx.save();
      if (this.flashTimer > 0 || (this.fuseActive && Math.floor(this.fuseTimer * 24) % 2 === 0)) {
        ctx.globalAlpha = 0.55;
      }

      const frames = DBP.sprites.enemies[this.type];
      const idx = Math.floor(this.timer * 6) % 2;
      ctx.drawImage(frames[idx][dir], sx, sy);

      if (this.fuseActive) {
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx + 8, sy + 8, 12, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (this.aiming) {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.75)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx + 8, sy + 5);
        ctx.lineTo(sx + 8 + this.facing * 90, sy + 5);
        ctx.stroke();
      }

      if (this.type === "friezaDrone" && this.shieldOn) {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx + 8, sy + 8, 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      if ((this.type === "yakon" || this.type === "android19") && this.absorbedBoost > 0) {
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 1;
        ctx.strokeRect(sx - 1, sy - 1, 18, 19);
      }

      ctx.restore();
    }
  }

  // Configuraciones de Fases de cada Jefe
  const BOSS_PHASE_SCRIPTS = {
    raditz: [
      { name: "RADITZ", sprite: "raditz", hp: 18, color: "#a855f7", mode: "raditz" },
    ],
    vegeta: [
      { name: "VEGETA", sprite: "vegeta", hp: 26, color: "#8b5cf6", mode: "vegeta" },
    ],
    freezerLow: [
      { name: "FREEZER (1.ª FORMA)", sprite: "freezer1", hp: 14, color: "#a855f7", mode: "freezer1" },
      { name: "FREEZER (2.ª FORMA)", sprite: "freezer2", hp: 16, color: "#ec4899", mode: "freezer2" },
    ],
    freezerHigh: [
      { name: "FREEZER (3.ª FORMA)", sprite: "freezer3", hp: 16, color: "#c084fc", mode: "freezer3" },
      { name: "FREEZER (FORMA FINAL)", sprite: "freezerFinal", hp: 20, color: "#f43f5e", mode: "freezerFinal" },
    ],
    android17: [
      { name: "ANDROIDE #17", sprite: "android17", hp: 16, color: "#22c55e", mode: "android17" },
    ],
    android18: [
      { name: "ANDROIDE #18", sprite: "android18", hp: 16, color: "#facc15", mode: "android18" },
    ],
    cellSaga: [
      { name: "CELL (IMPERFECTO)", sprite: "cell1", hp: 14, color: "#22c55e", mode: "cell1" },
      { name: "CELL (SEMIPERFECTO)", sprite: "cell2", hp: 16, color: "#f97316", mode: "cell2" },
      { name: "CELL (FORMA PERFECTA)", sprite: "cell3", hp: 20, color: "#38bdf8", mode: "cell3" },
    ],
    daburaVegeta: [
      { name: "DABURA (REY DEMONIO)", sprite: "dabura", hp: 18, color: "#ef4444", mode: "dabura" },
      { name: "MAJIN VEGETA", sprite: "majinVegeta", hp: 22, color: "#facc15", mode: "majinVegeta" },
    ],
    majinBuuSaga: [
      { name: "MAJIN BUU (GORDO)", sprite: "buuFat", hp: 12, color: "#f472b6", mode: "buuFat" },
      { name: "BUU (PURA MALDAD)", sprite: "buuEvil", hp: 12, color: "#94a3b8", mode: "buuEvil" },
      { name: "SUPER BUU", sprite: "buuSuper", hp: 14, color: "#ec4899", mode: "buuSuper", dropSenzu: true },
      { name: "SUPER BUU (GOHAN ABS.)", sprite: "buuGohan", hp: 16, color: "#f97316", mode: "buuGohan" },
      { name: "KID BUU (FORMA PURA)", sprite: "buuKid", hp: 18, color: "#f43f5e", mode: "buuKid", dropSenzu: true },
    ],
  };

  class WorldBoss {
    constructor(bossKey, x, y, uid = "main") {
      this.id = `boss-${bossKey}-${uid}`;
      this.bossKey = bossKey;
      this.phases = BOSS_PHASE_SCRIPTS[bossKey] || BOSS_PHASE_SCRIPTS.raditz;
      this.phaseIndex = 0;

      this.x = x;
      this.y = y;
      this.baseY = y;
      this.w = 22;
      this.h = 26;
      this.vx = 0;
      this.vy = 0;
      this.facing = -1;
      this.active = false;
      this.dead = false;
      this.state = "idle";
      this.stateTimer = 0.85;
      this.flashTimer = 0;
      this.timer = 0;

      this.applyPhase(0, null);
    }

    applyPhase(idx, game) {
      this.phaseIndex = idx;
      const p = this.phases[idx];
      this.name = p.name;
      this.spriteKey = p.sprite;
      this.hp = p.hp;
      this.maxHp = p.hp;
      this.barColor = p.color;
      this.mode = p.mode;
      this.state = "idle";
      this.stateTimer = 0.85;

      if (game) {
        DBP.audio.bossTransform();
        game.addShake(6);
        game.animeFlashTimer = 0.25;
        game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, this.barColor, 26);
        game.showBanner(`¡TRANSFORMACIÓN! ${this.name}`);
        if (p.dropSenzu) {
          game.items.push({
            type: "senzu",
            x: this.x,
            y: this.y - 24,
            w: 12,
            h: 12,
            vx: -35,
            vy: -120,
          });
        }
      }
    }

    takeDamage(amount, game) {
      if (!this.active || this.dead) return;
      this.hp = Math.max(0, this.hp - amount);
      this.flashTimer = 0.14;
      DBP.audio.enemyDefeat();
      game.addShake(4);
      game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, this.barColor, 7);

      if (this.hp <= 0) {
        if (this.phaseIndex + 1 < this.phases.length) {
          game.addScore(1000);
          this.applyPhase(this.phaseIndex + 1, game);
        } else {
          this.dead = true;
          game.addScore(3000);
          DBP.audio.explosion();
          game.spawnParticles(this.x + this.w / 2, this.y + this.h / 2, "#fde047", 30);
          game.checkAllBossesDefeated();
        }
      }
    }

    update(dt, game) {
      if (this.dead) return;
      this.timer += dt;

      if (!this.active) {
        if (Math.abs(game.player.x - this.x) < 235) {
          this.active = true;
          game.showBanner(`¡COMBATE CONTRA ${this.name}!`);
          DBP.audio.playMusic("boss");
        }
        return;
      }

      if (this.flashTimer > 0) this.flashTimer -= dt;
      this.stateTimer -= dt;
      const dx = game.player.x - this.x;
      const dy = game.player.y - this.y;

      // Jefes voladores (Freezer Final, Androide 18)
      if (this.mode === "freezerFinal" || this.mode === "android18") {
        const hoverY = this.baseY - 26 + Math.sin(this.timer * 3.1) * 14;
        this.y += (hoverY - this.y) * Math.min(1, dt * 4);
        this.x += this.vx * dt;
        const minArenaX = game.level.pixelWidth - 490;
        this.x = Math.max(minArenaX, Math.min(game.level.pixelWidth - 36, this.x));

        if (this.state === "idle") {
          this.facing = dx >= 0 ? 1 : -1;
          this.vx = Math.sin(this.timer * 2.2) * 60;
          if (this.stateTimer <= 0) {
            this.fireSpecial(game, dx, dy);
          }
        } else if (this.stateTimer <= 0) {
          this.state = "idle";
          this.stateTimer = 0.72;
        }
        return;
      }

      // Jefes terrestres / teletransporte / rebote
      if (this.state === "idle") {
        this.facing = dx >= 0 ? 1 : -1;
        this.vx *= 0.85;
        if (this.stateTimer <= 0) {
          this.fireSpecial(game, dx, dy);
        }
      } else if (this.state === "bounceBall") {
        if (this.vy === 0) {
          this.vy = -250;
          DBP.audio.shockwave();
        }
        if (this.stateTimer <= 0) {
          this.state = "idle";
          this.stateTimer = 0.65;
        }
      } else if (this.stateTimer <= 0) {
        this.state = "idle";
        this.stateTimer = this.mode === "buuKid" || this.mode === "buuEvil" ? 0.5 : 0.7;
      }

      this.vy = Math.min(370, this.vy + 780 * dt);
      if (game.moveEnemy(this, dt)) {
        this.vx = -this.vx;
      }
    }

    fireSpecial(game, dx, dy) {
      const dir = dx >= 0 ? 1 : -1;
      this.facing = dir;
      const roll = Math.random();

      if (this.mode === "raditz" || this.mode === "freezer1" || this.mode === "cell1") {
        if (roll < 0.5) {
          this.state = "attack";
          this.stateTimer = 0.85;
          [-26, 18].forEach((vy) => {
            game.projectiles.push({
              fromPlayer: false,
              type: "darkOrb",
              x: this.x + (dir === 1 ? this.w : -8),
              y: this.y + 10,
              w: 8,
              h: 8,
              vx: dir * 165,
              vy,
              color: this.barColor,
              life: 2.2,
            });
          });
          DBP.audio.kiBlast();
        } else {
          this.state = "leap";
          this.stateTimer = 1.0;
          this.vy = -265;
          this.vx = dir * 135;
        }
        return;
      }

      if (this.mode === "vegeta" || this.mode === "majinVegeta") {
        if (roll < 0.45) {
          // Galick Ho / Final Impact
          this.state = "attack";
          this.stateTimer = 0.9;
          for (let k = -1; k <= 1; k++) {
            game.projectiles.push({
              fromPlayer: false,
              type: "deathBeam",
              x: this.x + (dir === 1 ? this.w : -10),
              y: this.y + 9 + k * 7,
              w: 11,
              h: 5,
              vx: dir * 210,
              vy: k * 25,
              color: this.mode === "majinVegeta" ? "#facc15" : "#a855f7",
              life: 2.0,
            });
          }
          DBP.audio.kamehameha();
        } else {
          // Embestida rápida Saiyajin
          this.state = "dash";
          this.stateTimer = 0.72;
          this.vx = dir * 215;
          this.vy = -120;
          DBP.audio.teleport();
        }
        return;
      }

      if (this.mode === "freezer2" || this.mode === "dabura" || this.mode === "cell2") {
        if (roll < 0.5) {
          this.state = "attack";
          this.stateTimer = 0.95;
          [-1, 1].forEach((s) => {
            game.projectiles.push({
              fromPlayer: false,
              type: "shockwave",
              x: this.x + this.w / 2,
              y: this.y + this.h - 7,
              w: 10,
              h: 7,
              vx: s * 155,
              vy: 0,
              color: this.barColor,
              life: 1.5,
            });
          });
          game.projectiles.push({
            fromPlayer: false,
            type: "gravityOrb",
            gravity: 340,
            x: this.x + this.w / 2,
            y: this.y + 4,
            w: 8,
            h: 8,
            vx: dir * 130,
            vy: -195,
            color: this.barColor,
            life: 2.3,
          });
          DBP.audio.shockwave();
        } else {
          this.state = "dash";
          this.stateTimer = 0.78;
          this.vx = dir * 190;
        }
        return;
      }

      if (this.mode === "freezer3" || this.mode === "android17") {
        this.state = "attack";
        this.stateTimer = 0.85;
        if (roll < 0.55) {
          // Ráfaga múltiple Crazy Finger Beam / Energía Android
          [-45, 0, 45].forEach((vy) => {
            game.projectiles.push({
              fromPlayer: false,
              type: "deathBeam",
              x: this.x + (dir === 1 ? this.w : -8),
              y: this.y + 10,
              w: 10,
              h: 4,
              vx: dir * 205,
              vy,
              color: this.barColor,
              life: 1.9,
            });
          });
          DBP.audio.kiBlast();
        } else {
          this.state = "dash";
          this.stateTimer = 0.75;
          this.vx = dir * 185;
        }
        return;
      }

      if (this.mode === "freezerFinal" || this.mode === "android18") {
        this.state = "attack";
        this.stateTimer = 0.95;
        if (roll < 0.4) {
          game.projectiles.push({
            fromPlayer: false,
            type: "deathBeam",
            x: this.x + (dir === 1 ? this.w : -10),
            y: this.y + 10,
            w: 12,
            h: 4,
            vx: dir * 240,
            vy: 0,
            color: this.barColor,
            life: 1.8,
          });
          DBP.audio.kiBlast();
        } else if (roll < 0.75) {
          game.projectiles.push({
            fromPlayer: false,
            type: "boomerang",
            accelX: -dir * 210,
            x: this.x + (dir === 1 ? this.w : -10),
            y: this.y + 14,
            w: 11,
            h: 5,
            vx: dir * 195,
            vy: 0,
            color: "#f43f5e",
            life: 2.3,
          });
          DBP.audio.poleSwing();
        } else {
          game.projectiles.push({
            fromPlayer: false,
            type: "supernova",
            x: game.player.x,
            y: 20,
            w: 16,
            h: 16,
            vx: 0,
            vy: 130,
            color: "#f97316",
            life: 2.4,
          });
          DBP.audio.kamehameha();
        }
        return;
      }

      if (this.mode === "cell3") {
        if (roll < 0.45) {
          // Teletransporte + Solar Kamehameha horizontal
          DBP.audio.teleport();
          game.spawnParticles(this.x + 10, this.y + 12, "#38bdf8", 10);
          const targetX = Math.max(
            game.level.pixelWidth - 460,
            Math.min(game.level.pixelWidth - 44, game.player.x + (Math.random() > 0.5 ? 110 : -110))
          );
          this.x = targetX;
          this.state = "attack";
          this.stateTimer = 0.95;
          const d2 = game.player.x >= this.x ? 1 : -1;
          this.facing = d2;
          game.projectiles.push({
            fromPlayer: false,
            type: "deathBeam",
            x: this.x + (d2 === 1 ? this.w : -14),
            y: this.y + 8,
            w: 18,
            h: 8,
            vx: d2 * 245,
            vy: 0,
            color: "#fde047",
            life: 1.8,
          });
          DBP.audio.kamehameha();
        } else {
          this.state = "attack";
          this.stateTimer = 0.9;
          const ang = Math.atan2(dy, dx);
          [-0.22, 0, 0.22].forEach((off) => {
            game.projectiles.push({
              fromPlayer: false,
              type: "plasma",
              x: this.x + this.w / 2,
              y: this.y + 8,
              w: 8,
              h: 8,
              vx: Math.cos(ang + off) * 180,
              vy: Math.sin(ang + off) * 180,
              color: "#38bdf8",
              life: 2.0,
            });
          });
          DBP.audio.kiBlast();
        }
        return;
      }

      // MAJIN BUU (5 FORMAS)
      if (this.mode === "buuFat") {
        if (roll < 0.5) {
          this.state = "bounceBall";
          this.stateTimer = 1.5;
          this.vx = dir * 185;
          this.vy = -255;
          DBP.audio.jump(true);
        } else {
          this.state = "attack";
          this.stateTimer = 0.95;
          [-105, -35, 35, 105].forEach((vx) => {
            game.projectiles.push({
              fromPlayer: false,
              type: "gravityOrb",
              gravity: 340,
              x: this.x + this.w / 2,
              y: this.y,
              w: 7,
              h: 7,
              vx,
              vy: -215,
              color: "#f472b6",
              life: 2.4,
            });
          });
          DBP.audio.kiBlast();
        }
      } else if (this.mode === "buuEvil") {
        if (roll < 0.5) {
          this.state = "dash";
          this.stateTimer = 0.6;
          this.vx = dir * 230;
          DBP.audio.teleport();
        } else {
          this.state = "attack";
          this.stateTimer = 0.75;
          game.projectiles.push({
            fromPlayer: false,
            type: "deathBeam",
            x: this.x + (dir === 1 ? this.w : -10),
            y: this.y + 10,
            w: 12,
            h: 4,
            vx: dir * 235,
            vy: 0,
            color: "#a855f7",
            life: 1.8,
          });
          DBP.audio.kiBlast();
        }
      } else if (this.mode === "buuSuper") {
        if (roll < 0.5) {
          // Exterminio Humano: lluvia de rayos
          this.state = "attack";
          this.stateTimer = 1.0;
          for (let i = -2; i <= 2; i++) {
            game.projectiles.push({
              fromPlayer: false,
              type: "supernova",
              x: Math.max(game.level.pixelWidth - 460, game.player.x + i * 44),
              y: 16,
              w: 7,
              h: 12,
              vx: 0,
              vy: 155,
              color: "#ec4899",
              life: 2.2,
            });
          }
          DBP.audio.kamehameha();
        } else {
          this.state = "dash";
          this.stateTimer = 0.75;
          this.vx = dir * 200;
        }
      } else if (this.mode === "buuGohan") {
        this.state = "attack";
        this.stateTimer = 0.95;
        if (roll < 0.5) {
          // Super Ghost Kamikaze (orbes que persiguen suave)
          [-1, 1].forEach((side) => {
            game.projectiles.push({
              fromPlayer: false,
              type: "ghost",
              homing: true,
              x: this.x + side * 16,
              y: this.y - 6,
              w: 9,
              h: 9,
              vx: side * 65,
              vy: -50,
              color: "#ffffff",
              life: 2.6,
            });
          });
          DBP.audio.teleport();
        } else {
          // Super Kamehameha naranja-rosa
          game.projectiles.push({
            fromPlayer: false,
            type: "deathBeam",
            x: this.x + (dir === 1 ? this.w : -14),
            y: this.y + 8,
            w: 18,
            h: 8,
            vx: dir * 240,
            vy: 0,
            color: "#f97316",
            life: 1.8,
          });
          DBP.audio.kamehameha();
        }
      } else {
        // KID BUU: teletransporte caótico + Planeta Burst + rebote
        if (roll < 0.38) {
          DBP.audio.teleport();
          game.spawnParticles(this.x + 10, this.y + 12, "#f43f5e", 10);
          this.x = Math.max(
            game.level.pixelWidth - 460,
            Math.min(game.level.pixelWidth - 40, game.player.x + (Math.random() > 0.5 ? 90 : -90))
          );
          this.state = "bounceBall";
          this.stateTimer = 1.25;
          this.vx = (game.player.x >= this.x ? 1 : -1) * 205;
          this.vy = -255;
        } else {
          this.state = "attack";
          this.stateTimer = 0.85;
          game.projectiles.push({
            fromPlayer: false,
            type: "supernova",
            x: game.player.x,
            y: 16,
            w: 16,
            h: 16,
            vx: 0,
            vy: 145,
            color: "#f43f5e",
            life: 2.3,
          });
          DBP.audio.kamehameha();
        }
      }
    }

    draw(ctx, camX, camY) {
      if (this.dead) return;
      const sx = Math.round(this.x - camX - 1);
      const sy = Math.round(this.y - camY - 2);
      const dir = this.facing === 1 ? "right" : "left";

      ctx.save();
      if (this.flashTimer > 0) ctx.globalAlpha = 0.55;
      if (this.state === "bounceBall") {
        ctx.fillStyle = "#f472b6";
        ctx.beginPath();
        ctx.arc(sx + 12, sy + 14, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        const sprite = DBP.sprites.bosses[this.spriteKey];
        ctx.drawImage(sprite[dir], sx, sy);
      }
      ctx.restore();
    }
  }

  DBP.aabb = aabb;
  DBP.Player = Player;
  DBP.Enemy = Enemy;
  DBP.WorldBoss = WorldBoss;
})();
