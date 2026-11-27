export const COOP_CONSTANTS = Object.freeze({
  arena: 780,
  waveDuration: 18,
  finalWave: 6,
  tickRate: 20,
  maxEnemies: 130
});

const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const CHARACTER_STATS = {
  firebug: { name: '火虫', hp: 150, attack: 12, speed: 92, interval: 0.48, element: 0, dual: '双枪', flame: '焰爆' },
  waterbug: { name: '水虫', hp: 125, attack: 16, speed: 103, interval: 0.62, element: 5, dual: '飞镖', flame: '暗噬' }
};

export class CoopSimulation {
  constructor(playerInfos, seed = 32020310) {
    this.seed = seed >>> 0;
    this.status = 'playing';
    this.time = 0;
    this.wave = 1;
    this.waveTimer = 0;
    this.level = 1;
    this.xp = 0;
    this.nextXp = 24;
    this.kills = 0;
    this.gold = 0;
    this.spawnTimer = 0.3;
    this.nextId = 1;
    this.enemies = [];
    this.projectiles = [];
    this.gems = [];
    this.rings = [];
    this.events = [{ type: 'wave', wave: 1, text: '协同训练开始' }];
    this.players = playerInfos.slice(0, 2).map((info, index) => this.createPlayer(info, index));
    this.spawnEnemy('normal');
    this.spawnEnemy('normal');
  }

  createPlayer(info, index) {
    const character = info.character === 'waterbug' || index === 1 ? 'waterbug' : 'firebug';
    const stats = CHARACTER_STATS[character];
    return {
      id: info.id,
      name: String(info.name || stats.name).slice(0, 12),
      slot: index,
      character,
      x: index === 0 ? -28 : 28,
      y: 0,
      radius: 7,
      hp: stats.hp,
      maxHp: stats.hp,
      attack: stats.attack,
      speed: stats.speed,
      interval: stats.interval,
      level: 1,
      facing: 0,
      moving: false,
      animationTime: 0,
      shootTimer: 0.2,
      pierceTimer: character === 'firebug' ? 2.6 : 3.5,
      dualCooldown: 0,
      flameCooldown: 0,
      queuedDual: false,
      queuedFlame: false,
      invulnerable: 0,
      overdrive: 0,
      passiveUsed: false,
      reviveChance: 0.5,
      downed: false,
      dead: false,
      bleedout: 20,
      rescue: 0,
      kills: 0,
      input: { up: false, down: false, left: false, right: false, aim: 0 }
    };
  }

  random() {
    this.seed = (this.seed + 0x6D2B79F5) >>> 0;
    let value = this.seed;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  }

  range(min, max) { return min + this.random() * (max - min); }

  player(id) { return this.players.find((player) => player.id === id); }

  setInput(id, input) {
    const player = this.player(id);
    if (!player || !input || typeof input !== 'object') return;
    for (const key of ['up', 'down', 'left', 'right']) player.input[key] = input[key] === true;
    if (Number.isFinite(input.aim)) player.input.aim = clamp(input.aim, -TAU, TAU);
  }

  queueSkill(id, skill) {
    const player = this.player(id);
    if (!player || player.downed || player.dead) return;
    if (skill === 'dual') player.queuedDual = true;
    if (skill === 'flame') player.queuedFlame = true;
  }

  step(dt) {
    if (this.status !== 'playing') return;
    dt = clamp(dt, 0, 0.05);
    this.time += dt;
    this.waveTimer += dt;
    this.updatePlayers(dt);
    this.updateSpawning(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateGems(dt);
    this.rings = this.rings.filter((ring) => {
      ring.life -= dt;
      ring.radius += (ring.maxRadius - ring.radius) * dt * 9;
      return ring.life > 0;
    });
    this.enemies = this.enemies.filter((enemy) => !enemy.dead);
    this.projectiles = this.projectiles.filter((projectile) => projectile.life > 0);
    this.gems = this.gems.filter((gem) => !gem.collected);

    if (this.players.every((player) => player.downed || player.dead)) {
      this.status = 'defeat';
      this.events.push({ type: 'result', text: '协同训练失败' });
    } else if (this.waveTimer >= COOP_CONSTANTS.waveDuration) {
      if (this.wave >= COOP_CONSTANTS.finalWave) {
        this.status = 'victory';
        this.events.push({ type: 'result', text: '协同训练完成' });
      } else {
        this.wave += 1;
        this.waveTimer = 0;
        this.events.push({ type: 'wave', wave: this.wave, text: `第 ${this.wave} 波` });
        if (this.wave === 3 || this.wave === 6) this.spawnEnemy('elite');
      }
    }
  }

  updatePlayers(dt) {
    for (const player of this.players) {
      player.invulnerable = Math.max(0, player.invulnerable - dt);
      player.overdrive = Math.max(0, player.overdrive - dt);
      player.dualCooldown = Math.max(0, player.dualCooldown - dt);
      player.flameCooldown = Math.max(0, player.flameCooldown - dt);
      player.shootTimer -= dt;
      player.pierceTimer -= dt;

      if (player.dead) continue;
      if (player.downed) {
        this.updateRescue(player, dt);
        continue;
      }

      let dx = Number(player.input.right) - Number(player.input.left);
      let dy = Number(player.input.down) - Number(player.input.up);
      player.moving = dx !== 0 || dy !== 0;
      if (player.moving) {
        const length = Math.hypot(dx, dy);
        player.x = clamp(player.x + dx / length * player.speed * dt, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena);
        player.y = clamp(player.y + dy / length * player.speed * dt, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena);
        player.animationTime += dt * 9;
      }
      player.facing = player.input.aim - Math.PI / 2;

      const target = this.nearestEnemy(player, 430);
      if (target) {
        if (!player.moving || Math.abs(player.input.aim) < 0.001) {
          player.facing = Math.atan2(target.y - player.y, target.x - player.x) - Math.PI / 2;
        }
        if (player.shootTimer <= 0) {
          this.fireAt(player, target, false);
          player.shootTimer = player.interval;
        }
        if (player.pierceTimer <= 0) {
          this.fireAt(player, target, true);
          player.pierceTimer = player.character === 'firebug' ? 2.6 : 3.5;
        }
      }
      if (player.queuedDual) {
        player.queuedDual = false;
        this.castDual(player);
      }
      if (player.queuedFlame) {
        player.queuedFlame = false;
        this.castFlame(player);
      }
    }
  }

  updateRescue(player, dt) {
    player.moving = false;
    player.bleedout -= dt;
    const partner = this.players.find((candidate) => candidate.id !== player.id && !candidate.downed && !candidate.dead);
    if (partner && distance(player, partner) <= 34) {
      player.rescue += dt;
      if (player.rescue >= 2.5) {
        player.downed = false;
        player.hp = player.maxHp * 0.4;
        player.invulnerable = 2;
        player.bleedout = 20;
        player.rescue = 0;
        this.events.push({ type: 'rescue', playerId: player.id, text: `${player.name} 已被救援` });
        this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 8, maxRadius: 70, life: 0.8, color: '#c9ff52' });
      }
    } else {
      player.rescue = Math.max(0, player.rescue - dt * 1.5);
    }
    if (player.bleedout <= 0) {
      player.dead = true;
      player.downed = false;
      player.hp = 0;
      this.events.push({ type: 'death', playerId: player.id, text: `${player.name} 的数据已丢失` });
    }
  }

  nearestEnemy(player, range) {
    let result = null;
    let best = range;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const current = distance(player, enemy);
      if (current < best) { best = current; result = enemy; }
    }
    return result;
  }

  nearestPlayer(enemy) {
    let result = null;
    let best = Infinity;
    for (const player of this.players) {
      if (player.downed || player.dead) continue;
      const current = distance(enemy, player);
      if (current < best) { best = current; result = player; }
    }
    return result;
  }

  fireAt(player, target, piercing) {
    const angle = Math.atan2(target.y - player.y, target.x - player.x);
    const water = player.character === 'waterbug';
    const element = water ? 5 : piercing ? 1 : target.weak;
    this.projectiles.push({
      id: this.nextId++, ownerId: player.id,
      x: player.x, y: player.y - 5,
      vx: Math.cos(angle) * (piercing ? 430 : 340),
      vy: Math.sin(angle) * (piercing ? 430 : 340),
      radius: piercing ? 3 : 2,
      damage: player.attack * (piercing ? 1.8 : 1),
      element,
      color: water ? '#b18ad2' : piercing ? '#b9a4f2' : '#82dce8',
      life: 1.3, piercing: piercing ? 5 : 1, hit: []
    });
  }

  castDual(player) {
    if (player.dualCooldown > 0) return;
    const water = player.character === 'waterbug';
    player.dualCooldown = water ? 11 : 10;
    const target = this.nearestEnemy(player, 500);
    const base = target ? Math.atan2(target.y - player.y, target.x - player.x) : player.input.aim;
    for (let i = 0; i < 12; i += 1) {
      const angle = base + (i / 11 - 0.5) * (water ? TAU : 2.2);
      this.projectiles.push({
        id: this.nextId++, ownerId: player.id, x: player.x, y: player.y - 5,
        vx: Math.cos(angle) * 310, vy: Math.sin(angle) * 310,
        radius: 2.4, damage: player.attack * 1.45,
        element: water ? 5 : i % 6, color: water ? '#bd8bdd' : ['#ef856d', '#b9a4f2', '#82dce8', '#89c979', '#f0d88a', '#9a78ba'][i % 6],
        life: 1.35, piercing: 2, hit: []
      });
    }
    this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 8, maxRadius: 55, life: 0.35, color: water ? '#b18ad2' : '#a9e8ed' });
  }

  castFlame(player) {
    if (player.flameCooldown > 0) return;
    const water = player.character === 'waterbug';
    player.flameCooldown = water ? 8 : 9;
    const radius = water ? 76 : 94;
    for (const enemy of this.enemies) {
      if (!enemy.dead && distance(player, enemy) <= radius + enemy.radius) {
        this.damageEnemy(enemy, player.attack * (water ? 2.4 : 3.1), water ? 5 : 0, player);
        if (water) player.hp = Math.min(player.maxHp, player.hp + player.attack * 0.8);
      }
    }
    this.rings.push({ id: this.nextId++, x: player.x, y: player.y, radius: 10, maxRadius: radius, life: 0.55, color: water ? '#9a78ba' : '#ef856d' });
  }

  updateSpawning(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < COOP_CONSTANTS.maxEnemies) {
      this.spawnEnemy('normal');
      this.spawnTimer = Math.max(0.3, 1.25 - this.wave * 0.11) * this.range(0.75, 1.25);
    }
  }

  spawnEnemy(type) {
    const living = this.players.filter((player) => !player.dead);
    const anchor = living[Math.floor(this.random() * living.length)] || { x: 0, y: 0 };
    const angle = this.random() * TAU;
    const spawnDistance = this.range(245, 340);
    const elite = type === 'elite';
    const scale = 1 + (this.wave - 1) * 0.1;
    const hp = (elite ? 300 : 28 + this.wave * 5) * scale;
    this.enemies.push({
      id: this.nextId++, type,
      x: clamp(anchor.x + Math.cos(angle) * spawnDistance, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena),
      y: clamp(anchor.y + Math.sin(angle) * spawnDistance, -COOP_CONSTANTS.arena, COOP_CONSTANTS.arena),
      radius: elite ? 12 : 7, hp, maxHp: hp,
      speed: elite ? 28 : this.range(35, 44) + this.wave,
      damage: elite ? 18 : 7 + this.wave,
      attackTimer: this.range(0, 0.5),
      weak: Math.floor(this.random() * 6),
      facing: 0, animationTime: this.range(0, 10), hitFlash: 0, dead: false
    });
    if (elite) this.events.push({ type: 'elite', text: '精英反应进入训练场' });
  }

  updateEnemies(dt) {
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      enemy.animationTime += dt * (enemy.type === 'elite' ? 4 : 7);
      enemy.attackTimer -= dt;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 8);
      const target = this.nearestPlayer(enemy);
      if (!target) continue;
      const dx = target.x - enemy.x;
      const dy = target.y - enemy.y;
      const length = Math.max(0.001, Math.hypot(dx, dy));
      enemy.facing = Math.atan2(dy, dx) - Math.PI / 2;
      if (length > target.radius + enemy.radius + 1) {
        enemy.x += dx / length * enemy.speed * dt;
        enemy.y += dy / length * enemy.speed * dt;
      } else if (enemy.attackTimer <= 0) {
        enemy.attackTimer = enemy.type === 'elite' ? 1.05 : 0.85;
        this.hurtPlayer(target, enemy.damage);
      }
    }
  }

  updateProjectiles(dt) {
    for (const projectile of this.projectiles) {
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.life -= dt;
      for (const enemy of this.enemies) {
        if (enemy.dead || projectile.hit.includes(enemy.id)) continue;
        if (distance(projectile, enemy) <= projectile.radius + enemy.radius) {
          projectile.hit.push(enemy.id);
          this.damageEnemy(enemy, projectile.damage, projectile.element, this.player(projectile.ownerId));
          projectile.piercing -= 1;
          if (projectile.piercing <= 0) { projectile.life = 0; break; }
        }
      }
    }
  }

  damageEnemy(enemy, amount, element, player) {
    if (enemy.dead) return;
    const weak = element === enemy.weak ? 1.35 : 1;
    const overdrive = player && player.overdrive > 0 ? 7 : 1;
    enemy.hp -= Math.max(1, Math.round(amount * weak * overdrive));
    enemy.hitFlash = 1;
    if (enemy.hp <= 0) {
      enemy.dead = true;
      this.kills += 1;
      if (player) player.kills += 1;
      const elite = enemy.type === 'elite';
      this.gold += elite ? 45 : 4;
      this.gems.push({ id: this.nextId++, x: enemy.x, y: enemy.y, value: elite ? 10 : 2, time: 0 });
    }
  }

  hurtPlayer(player, amount) {
    if (player.invulnerable > 0 || player.downed || player.dead) return;
    player.hp -= amount;
    player.invulnerable = 0.35;
    if (player.hp > 0) return;

    if (player.character === 'firebug' && !player.passiveUsed) {
      player.passiveUsed = true;
      player.hp = player.maxHp * 0.5;
      player.invulnerable = 2;
      player.overdrive = 20;
      this.events.push({ type: 'passive', playerId: player.id, text: `${player.name} 触发「掌握之中」` });
      return;
    }
    if (player.character === 'waterbug' && this.random() < player.reviveChance) {
      player.reviveChance = Math.max(0, player.reviveChance - 0.05);
      player.hp = player.maxHp * 0.5;
      player.invulnerable = 2;
      this.events.push({ type: 'passive', playerId: player.id, text: `${player.name} 触发「肉毁魂生」` });
      return;
    }
    player.hp = 0;
    player.downed = true;
    player.bleedout = 20;
    player.rescue = 0;
    this.events.push({ type: 'downed', playerId: player.id, text: `${player.name} 倒地，靠近救援` });
  }

  updateGems(dt) {
    for (const gem of this.gems) {
      gem.time += dt;
      let target = null;
      let best = 70;
      for (const player of this.players) {
        if (player.downed || player.dead) continue;
        const current = distance(gem, player);
        if (current < best) { best = current; target = player; }
      }
      if (target) {
        const speed = 100 + (70 - best) * 5;
        gem.x += (target.x - gem.x) / Math.max(1, best) * speed * dt;
        gem.y += (target.y - gem.y) / Math.max(1, best) * speed * dt;
        if (best < 10) {
          gem.collected = true;
          this.xp += gem.value;
        }
      }
    }
    if (this.xp >= this.nextXp) {
      this.xp -= this.nextXp;
      this.level += 1;
      this.nextXp = Math.floor(18 + this.level * 8);
      for (const player of this.players) {
        player.attack *= 1.05;
        player.maxHp += 4;
        player.hp = Math.min(player.maxHp, player.hp + 8);
      }
      this.events.push({ type: 'level', text: `协同等级提升至 ${this.level}` });
    }
  }

  snapshot() {
    return {
      type: 'snapshot',
      status: this.status,
      time: this.time,
      wave: this.wave,
      waveTimer: this.waveTimer,
      waveDuration: COOP_CONSTANTS.waveDuration,
      finalWave: COOP_CONSTANTS.finalWave,
      level: this.level,
      xp: this.xp,
      nextXp: this.nextXp,
      kills: this.kills,
      gold: this.gold,
      players: this.players.map((player) => ({
        id: player.id, name: player.name, slot: player.slot, character: player.character,
        x: player.x, y: player.y, hp: player.hp, maxHp: player.maxHp,
        facing: player.facing, moving: player.moving, animationTime: player.animationTime,
        downed: player.downed, dead: player.dead, bleedout: player.bleedout, rescue: player.rescue,
        overdrive: player.overdrive, dualCooldown: player.dualCooldown, flameCooldown: player.flameCooldown,
        kills: player.kills
      })),
      enemies: this.enemies.filter((enemy) => !enemy.dead).map((enemy) => ({
        id: enemy.id, type: enemy.type, x: enemy.x, y: enemy.y, hp: enemy.hp, maxHp: enemy.maxHp,
        weak: enemy.weak, facing: enemy.facing, animationTime: enemy.animationTime, hitFlash: enemy.hitFlash
      })),
      projectiles: this.projectiles.map((projectile) => ({
        id: projectile.id, x: projectile.x, y: projectile.y, vx: projectile.vx, vy: projectile.vy,
        radius: projectile.radius, color: projectile.color
      })),
      gems: this.gems.map((gem) => ({ id: gem.id, x: gem.x, y: gem.y, value: gem.value, time: gem.time })),
      rings: this.rings.map((ring) => ({ ...ring })),
      events: this.events.splice(0)
    };
  }
}
