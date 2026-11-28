(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const isBaseCharacter = (game) => ['firebug', 'waterbug'].includes(game.player.character);

  function prepare(game) {
    const player = game.player;
    player.buffTime = 0;
    player.buffActionSpeed = 1;
    player.buffDamage = 1;
    player.shieldTime = 0;
    player.shieldMultiplier = 1;
    player.counterTimer = 20;
    player.reflectShield = 0;
    player.damageGrowth = 0;
    player.killGrowth = 0;
    player.faith = 0;
    player.faithVictims = new Set();
    player.echoDamage = 0;
    player.history = [];
    player.historyTimer = 0;
    player.drainTimer = 1;
    player.blackFireTimer = 10;
    player.goldRate = 1;
    player.xpRate = 1;
    player.reviveRate = 1;
    player.damageTaken = 1;
    player.analyzeDuration = 6;
    player.stunDuration = 3;
    player.charmChance = 0.08;
    player.charmDuration = 6;
    player.reflectChance = 0.15;
    player.lightDamageMultiplier = 1.15;
    player.killGrowthRate = 0.00085;
    player.drainAmount = 3;
    player.faithPower = 1;
    player.rewindSeconds = 3;
    player.inkDuration = 5;
    player.weaknessDuration = 6;
    player.markDamage = 0.25;
    player.poisonDuration = 4;
    player.blackFireInterval = 10;
    player.qCooldownRate = 1;
    player.rangedDefense = 0.8;
    if (player.character === 'luoluo') { player.lifesteal = 0.17; player.damageTaken = 0.98; player.flameRadius = 100; }
    if (player.character === 'nannan') { player.attack *= 1.1; player.speed *= 1.1; player.lifesteal = 0.5; player.damageTaken = 1.12; }
    if (player.character === 'baiyue') player.lifesteal = 0;
    if (player.character === 'aoyin') { player.attack *= 0.95; player.reviveRate = 0.9; player.damageTaken = 1.1; }
    if (player.character === 'shili') { player.goldRate = 1.2; player.damageTaken = 0.7; }
    if (player.character === 'shumo') { player.reviveRate = 0.8; player.xpRate = 0.8; player.damageTaken = 1.15; }
  }

  function shoot(game, target, piercing, options) {
    const player = game.player;
    const angle = Math.atan2(target.y - player.y, target.x - player.x);
    game.projectiles.push({
      x: player.x, y: player.y - 5,
      vx: Math.cos(angle) * (options.speed || 360), vy: Math.sin(angle) * (options.speed || 360),
      radius: options.radius || 2,
      damage: player.attack * (piercing ? options.pierceDamage : options.damage),
      element: player.elementAura && !piercing ? target.weak : options.element ?? target.weak,
      life: options.life || 1.2,
      piercing: piercing ? options.pierceCount : 1,
      hit: new Set(), color: options.color
    });
    player.facing = angle - Math.PI / 2;
    game.audio.shot();
    game.muzzleParticles(angle);
  }

  function fireAt(game, target, piercing) {
    const player = game.player;
    if (isBaseCharacter(game)) return false;
    const styles = {
      chinanyou: { damage: 1, pierceDamage: 1.5, pierceCount: 2, element: 4, color: '#f0d88a', speed: 390 },
      luoluo: { damage: 1.1, pierceDamage: 2, pierceCount: 3, element: 0, color: '#ef856d', speed: 380, life: 0.8 },
      kuiwu: { damage: 1.05, pierceDamage: 1.6, pierceCount: 3, element: 6, color: '#c1a176', speed: 350 },
      nannan: { damage: 1, pierceDamage: 1.5, pierceCount: 3, element: 1, color: '#b9a4f2', speed: 440 },
      baiyue: { damage: 1, pierceDamage: 1.5, pierceCount: 3, element: 4, color: '#f0d88a', speed: 390 },
      aoyin: { damage: 1, pierceDamage: 1.65, pierceCount: 3, element: target.weak, color: '#e4edf2', speed: 410 },
      shili: { damage: 1, pierceDamage: 1.4, pierceCount: 2, element: 2, color: '#82dce8', speed: 420 },
      shumo: { damage: 1, pierceDamage: 1.35, pierceCount: 2, element: 3, color: '#89c979', speed: 330 }
    };
    shoot(game, target, piercing, styles[player.character]);
    return true;
  }

  function cooldown(game, key) {
    const base = game.character()[key] * (key === 'qCooldown' ? game.player.qCooldownRate : 1);
    return CardSystem.cooldown(game, base);
  }

  function castDual(game) {
    const player = game.player;
    if (isBaseCharacter(game) || game.mode !== 'playing' || player.dualCooldown > 0) return false;
    const enemies = game.enemies.filter((enemy) => !enemy.dead);
    player.dualCooldown = cooldown(game, 'qCooldown');
    if (player.character === 'chinanyou') {
      for (const enemy of enemies) if (distance(player, enemy) < 330) enemy.analyzed = player.analyzeDuration;
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: 170, life: 0.7, color: '#f0d88a' });
    } else if (player.character === 'luoluo') {
      player.buffTime = 6;
      player.buffActionSpeed = 1.5;
      player.buffDamage = 1.25;
    } else if (player.character === 'kuiwu') {
      for (const enemy of enemies) if (distance(player, enemy) < 135) enemy.stunned = player.stunDuration;
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: 135, life: 0.65, color: '#87b978' });
    } else if (player.character === 'nannan') {
      const target = game.nearestEnemy(500);
      let dx = game.touchMove.x;
      let dy = game.touchMove.y;
      if (game.keys.has('KeyA') || game.keys.has('ArrowLeft')) dx -= 1;
      if (game.keys.has('KeyD') || game.keys.has('ArrowRight')) dx += 1;
      if (game.keys.has('KeyW') || game.keys.has('ArrowUp')) dy -= 1;
      if (game.keys.has('KeyS') || game.keys.has('ArrowDown')) dy += 1;
      if (!dx && !dy && target) { dx = player.x - target.x; dy = player.y - target.y; }
      if (!dx && !dy) { dx = Math.cos(player.facing + Math.PI / 2); dy = Math.sin(player.facing + Math.PI / 2); }
      const length = Math.max(1, Math.hypot(dx, dy));
      player.x = clamp(player.x + dx / length * 115, -780, 780);
      player.y = clamp(player.y + dy / length * 115, -780, 780);
      player.invulnerable = 0.65;
      game.rings.push({ x: player.x, y: player.y, radius: 6, maxRadius: 45, life: 0.4, color: '#b9a4f2' });
    } else if (player.character === 'baiyue') {
      player.buffTime = 8;
      player.buffActionSpeed = 1.25;
      player.buffDamage = 1.35;
    } else if (player.character === 'aoyin') {
      const target = game.nearestEnemy(450);
      game.areas.push({ type: 'ink', x: target ? target.x : player.x, y: target ? target.y : player.y, radius: 82, life: player.inkDuration, tick: 0 });
      game.rings.push({ x: target ? target.x : player.x, y: target ? target.y : player.y, radius: 8, maxRadius: 82, life: 0.6, color: '#9aa7c7' });
    } else if (player.character === 'shili') {
      for (const enemy of enemies) if (distance(player, enemy) < 185) {
        if (enemy.originalWeak === undefined) enemy.originalWeak = enemy.weak;
        enemy.weak = 2;
        enemy.weaknessTime = player.weaknessDuration;
      }
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: 185, life: 0.7, color: '#82dce8' });
    } else if (player.character === 'shumo') {
      for (const enemy of enemies) if (distance(player, enemy) < 145) enemy.charmed = player.charmDuration;
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: 145, life: 0.7, color: '#b18ad2' });
    }
    game.audio.skill();
    game.shake = 3;
    return true;
  }

  function castFlame(game) {
    const player = game.player;
    if (isBaseCharacter(game) || game.mode !== 'playing' || player.flameCooldown > 0) return false;
    player.flameCooldown = cooldown(game, 'eCooldown');
    const enemies = game.enemies.filter((enemy) => !enemy.dead);
    if (player.character === 'chinanyou') {
      for (const enemy of enemies) if (distance(player, enemy) < 190) enemy.stunned = player.stunDuration;
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: 190, life: 0.7, color: '#f0d88a' });
    } else if (player.character === 'luoluo') {
      let hits = 0;
      for (const enemy of enemies) if (distance(player, enemy) < player.flameRadius) {
        game.damageEnemy(enemy, player.attack * 2.2, 0);
        hits += 1;
      }
      player.damageGrowth += hits * 0.005;
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: player.flameRadius, life: 0.65, color: '#ef856d' });
    } else if (player.character === 'kuiwu') {
      player.shieldTime = 6;
      player.shieldMultiplier = 0.5;
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 55, life: 0.6, color: '#87b978' });
    } else if (player.character === 'nannan') {
      player.buffTime = 5;
      player.buffActionSpeed = 1.7;
      player.buffDamage = 1.5;
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 70, life: 0.5, color: '#b9a4f2' });
    } else if (player.character === 'baiyue') {
      player.shieldTime = 5;
      player.shieldMultiplier = 0.35;
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 60, life: 0.6, color: '#f0d88a' });
    } else if (player.character === 'aoyin') {
      const history = player.history.find((entry) => player.historyTime - entry.time >= player.rewindSeconds);
      if (history) {
        player.x = history.x;
        player.y = history.y;
        player.hp = Math.min(player.maxHp, Math.max(player.hp, history.hp));
      } else {
        player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.2);
      }
      player.invulnerable = 1;
      game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 75, life: 0.65, color: '#d8e1f0' });
    } else if (player.character === 'shili') {
      for (const enemy of enemies) if (distance(player, enemy) < 115) game.damageEnemy(enemy, player.attack * 4, 2);
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: 115, life: 0.75, color: '#82dce8' });
    } else if (player.character === 'shumo') {
      for (const enemy of enemies) if (distance(player, enemy) < 110) game.damageEnemy(enemy, player.attack * 2 + player.echoDamage * 0.5, 3);
      player.echoDamage = 0;
      game.rings.push({ x: player.x, y: player.y, radius: 12, maxRadius: 110, life: 0.65, color: '#89c979' });
    }
    game.audio.skill();
    game.shake = 5;
    return true;
  }

  function update(game, dt) {
    const player = game.player;
    if (isBaseCharacter(game)) return;
    player.buffTime = Math.max(0, player.buffTime - dt);
    player.shieldTime = Math.max(0, player.shieldTime - dt);
    player.reflectShield = Math.max(0, player.reflectShield - dt);
    player.echoDamage = Math.max(0, player.echoDamage - dt * 3);
    player.historyTime = (player.historyTime || 0) + dt;
    if (player.character === 'chinanyou') {
      player.counterTimer -= dt;
      if (player.counterTimer <= 0) { player.counterTimer = 20; player.reflectShield = 4; }
    }
    if (player.character === 'baiyue') {
      player.drainTimer -= dt;
      if (player.drainTimer <= 0) { player.drainTimer = 1; game.hurtPlayer(player.drainAmount, null, null, true); }
    }
    if (player.character === 'aoyin') {
      player.historyTimer -= dt;
      if (player.historyTimer <= 0) {
        player.historyTimer = 0.5;
        player.history.push({ time: player.historyTime, x: player.x, y: player.y, hp: player.hp });
        player.history = player.history.filter((entry) => player.historyTime - entry.time <= 5);
      }
    }
    if (player.character === 'shumo') {
      player.blackFireTimer -= dt;
      if (player.blackFireTimer <= 0) {
        player.blackFireTimer = player.blackFireInterval;
        for (const enemy of game.enemies) if (!enemy.dead && distance(player, enemy) < 85) game.damageEnemy(enemy, player.attack * 1.2, 3, false);
        game.rings.push({ x: player.x, y: player.y, radius: 10, maxRadius: 85, life: 0.5, color: '#9a78ba' });
      }
    }
    for (const area of game.areas) {
      area.life -= dt;
      area.tick -= dt;
      if (area.type === 'ink') {
        for (const enemy of game.enemies) if (!enemy.dead && distance(area, enemy) < area.radius) {
          enemy.slowed = 0.25;
          if (area.tick <= 0) game.damageEnemy(enemy, player.attack * 0.35, enemy.weak, false);
        }
      }
      if (area.tick <= 0) area.tick = 0.5;
    }
    game.areas = game.areas.filter((area) => area.life > 0);
  }

  function updateEnemy(game, enemy, dt) {
    if (enemy.analyzed > 0) enemy.analyzed -= dt;
    if (enemy.weaknessTime > 0) {
      enemy.weaknessTime -= dt;
      if (enemy.weaknessTime <= 0 && enemy.originalWeak !== undefined) enemy.weak = enemy.originalWeak;
    }
    if (enemy.slowed > 0) enemy.slowed -= dt;
    if (enemy.stunned > 0) { enemy.stunned -= dt; return true; }
    if (enemy.marked > 0) {
      enemy.marked -= dt;
      enemy.markTick = (enemy.markTick || 0) - dt;
      if (enemy.markTick <= 0) { enemy.markTick = 0.5; game.damageEnemy(enemy, game.player.attack * game.player.markDamage * game.player.statusDamage, 2, false); }
    }
    if (enemy.poison > 0) {
      enemy.poison -= dt;
      enemy.poisonTick = (enemy.poisonTick || 0) - dt;
      if (enemy.poisonTick <= 0) { enemy.poisonTick = 0.5; game.damageEnemy(enemy, game.player.attack * 0.22 * game.player.statusDamage, 3, false); }
    }
    if (enemy.charmed > 0) {
      enemy.charmed -= dt;
      let target = null;
      let best = 180;
      for (const candidate of game.enemies) {
        if (candidate === enemy || candidate.dead || candidate.charmed > 0) continue;
        const current = distance(enemy, candidate);
        if (current < best) { best = current; target = candidate; }
      }
      if (target) {
        const dx = target.x - enemy.x;
        const dy = target.y - enemy.y;
        const length = Math.max(1, Math.hypot(dx, dy));
        enemy.facing = Math.atan2(dy, dx) - Math.PI / 2;
        if (length > enemy.radius + target.radius + 2) {
          enemy.x += dx / length * enemy.speed * dt;
          enemy.y += dy / length * enemy.speed * dt;
        } else if (enemy.attackTimer <= 0) {
          enemy.attackTimer = 0.85;
          target.hp -= enemy.damage * 1.2;
          target.hitFlash = 1;
          if (target.hp <= 0) game.killEnemy(target);
        }
      }
      return true;
    }
    return false;
  }

  function outgoing(game, element) {
    const player = game.player;
    if (isBaseCharacter(game)) return 1;
    let multiplier = player.buffTime > 0 ? player.buffDamage : 1;
    if (player.character === 'luoluo') multiplier *= (1 + 0.4 * (1 - Math.max(0, player.hp) / player.maxHp)) * (1 + player.damageGrowth);
    if (player.character === 'nannan') multiplier *= 1 + player.killGrowth;
    if (player.character === 'baiyue') multiplier *= 1 + player.faith * 0.0042 * player.faithPower;
    if (player.character === 'aoyin' && element === game.enemyElement) multiplier *= 1.05;
    if (player.character === 'shili' && element === game.enemyElement) multiplier *= 1.4;
    if (player.character === 'shumo' && element === game.enemyElement) multiplier *= 1.25;
    if (player.character === 'luoluo' && element === game.enemyElement) multiplier *= 1.1;
    return multiplier;
  }

  function incoming(game, amount, element, attacker) {
    const player = game.player;
    if (isBaseCharacter(game)) return amount;
    amount *= player.damageTaken;
    if (player.shieldTime > 0) amount *= player.shieldMultiplier;
    if (player.character === 'chinanyou' && element !== null) amount *= 0.9;
    if (player.character === 'kuiwu') amount *= element === 4 ? player.lightDamageMultiplier : 0.93;
    if (player.character === 'shili' && attacker) amount *= distance(player, attacker) > 120 ? player.rangedDefense : 1.15;
    return amount;
  }

  function onHurt(game, attacker, amount) {
    const player = game.player;
    if (!attacker || attacker.dead) return;
    if (player.character === 'chinanyou' && game.random() < player.charmChance) attacker.charmed = player.charmDuration + 2;
    if (player.character === 'kuiwu' && game.random() < player.reflectChance) rawDamage(game, attacker, amount);
    if (player.character === 'chinanyou' && player.reflectShield > 0) rawDamage(game, attacker, amount);
  }

  function rawDamage(game, enemy, amount) {
    enemy.hp -= amount;
    enemy.hitFlash = 1;
    if (enemy.hp <= 0) game.killEnemy(enemy);
  }

  function afterDamage(game, enemy, damage, healed) {
    const player = game.player;
    if (player.character === 'shumo') player.echoDamage = Math.min(200, player.echoDamage + damage * 0.2);
    if (player.character === 'baiyue' && healed && !player.faithVictims.has(enemy.id)) {
      player.faithVictims.add(enemy.id);
      player.faith += 1;
    }
  }

  function onKill(game) {
    if (game.player.character === 'nannan') game.player.killGrowth += game.player.killGrowthRate;
  }

  function onHit(game, enemy) {
    if (game.player.character === 'shili') { enemy.marked = 4; enemy.markTick = 0.5; }
    if (game.player.character === 'shumo') { enemy.poison = game.player.poisonDuration; enemy.poisonTick = 0.5; }
  }

  window.CharacterRules = {
    prepare, fireAt, castDual, castFlame, update, updateEnemy,
    outgoing, incoming, onHurt, afterDamage, onKill, onHit,
    weakHidden: (game) => game.player.character === 'chinanyou',
    goldMultiplier: (game) => game.player.goldRate || 1,
    xpMultiplier: (game) => game.player.xpRate || 1,
    reviveMultiplier: (game) => game.player.reviveRate || 1,
    actionSpeed: (game) => game.player.buffTime > 0 ? game.player.buffActionSpeed : 1,
    moveMultiplier: (game) => game.player.character === 'baiyue' ? 1 + game.player.faith * 0.01 : 1,
    defenseMultiplier: (game) => game.player.character === 'nannan' ? 1 / (1 + game.player.killGrowth) : 1
  };
})();
