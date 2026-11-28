(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const maps = {
    standard: {
      id: 'standard', name: '标准训练场', english: 'STANDARD PROGRAM', weather: 'none',
      floor: '#081117', grid: '#14252e', major: '#203843', accent: '#c9ff52', secondary: '#72dce8',
      description: '精密校准甲板。每 12 秒切换同步节点；在高亮环内停留 1.2 秒，释放无属性冲击并获得 6 秒减伤 20%、移速 +15%。',
      relays: [{ x: -220, y: -80 }, { x: 220, y: -80 }, { x: 0, y: 190 }]
    },
    rain: {
      id: 'rain', name: '雨夜观测站', english: 'RAIN OBSERVATORY', weather: 'storm',
      floor: '#080d19', grid: '#181e33', major: '#292b49', accent: '#f0d88a', secondary: '#b9a4f2',
      description: '雷暴、积水与三座避雷塔。塔周 46 范围免疫落雷；雷击连接附近积水，对积水内怪物追加伤害并短路减速。',
      pylons: [{ x: -270, y: -150 }, { x: 270, y: -150 }, { x: 0, y: 245 }],
      pools: [{ x: -170, y: 80, radius: 64 }, { x: 170, y: 80, radius: 64 }, { x: 0, y: -215, radius: 58 }]
    },
    ward: {
      id: 'ward', name: '零号病栋', english: 'WARD ZERO', weather: 'ward',
      floor: '#081419', grid: '#132a32', major: '#20404a', accent: '#82dce8', secondary: '#c9ff52',
      description: '沿轨道转移的消毒灯区与四座隔离力场。力场可消除敌方弹丸但不阻挡移动；灯区外积累污染，灯区内怪物减速。',
      covers: [{ x: -230, y: -120 }, { x: 230, y: -120 }, { x: -230, y: 155 }, { x: 230, y: 155 }]
    },
    garden: {
      id: 'garden', name: '沉默温室', english: 'SILENT CONSERVATORY', weather: 'garden',
      floor: '#08140f', grid: '#152a20', major: '#254334', accent: '#a9e691', secondary: '#82dce8',
      description: '玻璃生态舱。轮换培养区同时回复玩家与普通怪；两条藤蔓带使普通怪减速 38%、玩家减速 12%，可用于绕行风筝。',
      vines: [{ x: 0, y: -145, radius: 92 }, { x: 0, y: 150, radius: 92 }]
    }
  };

  class FirebugTerrain {
    constructor(width = 640, height = 360, arena = 780) {
      this.width = width;
      this.height = height;
      this.arena = arena;
      let seed = 32020310;
      const random = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      this.decor = Array.from({ length: 110 }, () => ({
        x: (random() - 0.5) * arena * 2,
        y: (random() - 0.5) * arena * 2,
        size: 3 + Math.floor(random() * 10),
        type: Math.floor(random() * 4)
      }));
    }

    point(camera, x, y) {
      return { x: x - camera.x + this.width / 2, y: y - camera.y + this.height / 2 };
    }

    visible(point, margin = 80) {
      return point.x >= -margin && point.x <= this.width + margin && point.y >= -margin && point.y <= this.height + margin;
    }

    circle(context, point, radius) {
      context.beginPath();
      context.arc(point.x, point.y, radius, 0, TAU);
    }

    drawFloor(context, mapId, camera, time) {
      const map = maps[mapId] || maps.standard;
      const left = camera.x - this.width / 2;
      const top = camera.y - this.height / 2;
      context.fillStyle = map.floor;
      context.fillRect(0, 0, this.width, this.height);
      context.lineWidth = 1;
      context.strokeStyle = map.grid;
      context.beginPath();
      for (let x = Math.floor(left / 32) * 32; x < left + this.width + 32; x += 32) {
        const point = this.point(camera, x, 0);
        context.moveTo(Math.round(point.x) + 0.5, 0);
        context.lineTo(Math.round(point.x) + 0.5, this.height);
      }
      for (let y = Math.floor(top / 32) * 32; y < top + this.height + 32; y += 32) {
        const point = this.point(camera, 0, y);
        context.moveTo(0, Math.round(point.y) + 0.5);
        context.lineTo(this.width, Math.round(point.y) + 0.5);
      }
      context.stroke();
      context.strokeStyle = map.major;
      context.beginPath();
      for (let x = Math.floor(left / 128) * 128; x < left + this.width + 128; x += 128) {
        const point = this.point(camera, x, 0);
        context.moveTo(Math.round(point.x) + 0.5, 0);
        context.lineTo(Math.round(point.x) + 0.5, this.height);
      }
      for (let y = Math.floor(top / 128) * 128; y < top + this.height + 128; y += 128) {
        const point = this.point(camera, 0, y);
        context.moveTo(0, Math.round(point.y) + 0.5);
        context.lineTo(this.width, Math.round(point.y) + 0.5);
      }
      context.stroke();

      for (const item of this.decor) {
        const point = this.point(camera, item.x, item.y);
        if (!this.visible(point, 24)) continue;
        context.strokeStyle = map.major;
        context.fillStyle = map.major;
        if (item.type === 0) {
          context.strokeRect(Math.round(point.x), Math.round(point.y), item.size * 2, item.size);
          context.fillRect(Math.round(point.x) + 2, Math.round(point.y) + 2, 2, 2);
        } else if (item.type === 1) {
          for (let line = 0; line < 3; line += 1) context.fillRect(Math.round(point.x), Math.round(point.y) + line * 3, item.size * 2, 1);
        } else if (item.type === 2) {
          context.fillRect(Math.round(point.x), Math.round(point.y), 2, 2);
          context.fillRect(Math.round(point.x) + 6, Math.round(point.y), 8, 1);
        } else {
          context.beginPath();
          context.moveTo(point.x - 4, point.y); context.lineTo(point.x + 4, point.y);
          context.moveTo(point.x, point.y - 4); context.lineTo(point.x, point.y + 4);
          context.stroke();
        }
      }
      this.drawBoundary(context, map, camera);
      this.drawArchitecture(context, map, camera, time);
      const light = context.createRadialGradient(this.width / 2, this.height / 2, 35, this.width / 2, this.height / 2, 290);
      light.addColorStop(0, 'rgba(90,140,145,.035)');
      light.addColorStop(1, 'rgba(0,0,0,.18)');
      context.fillStyle = light;
      context.fillRect(0, 0, this.width, this.height);
    }

    drawBoundary(context, map, camera) {
      const topLeft = this.point(camera, -this.arena, -this.arena);
      const bottomRight = this.point(camera, this.arena, this.arena);
      context.save();
      context.strokeStyle = map.major;
      context.lineWidth = 3;
      context.strokeRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
      context.strokeStyle = map.accent;
      context.globalAlpha = 0.22;
      context.setLineDash([12, 12]);
      context.lineDashOffset = -Math.floor(this.arena / 12) * 6;
      context.strokeRect(topLeft.x + 5, topLeft.y + 5, bottomRight.x - topLeft.x - 10, bottomRight.y - topLeft.y - 10);
      context.restore();
    }

    drawArchitecture(context, map, camera, time) {
      const center = this.point(camera, 0, 0);
      context.save();
      context.font = '7px ui-monospace, monospace';
      context.textAlign = 'center';
      if (map.id === 'standard') {
        context.strokeStyle = 'rgba(114,220,232,.18)';
        for (const radius of [64, 72, 112]) {
          this.circle(context, center, radius);
          context.stroke();
        }
        context.setLineDash([3, 8]);
        context.lineDashOffset = -time * 8;
        context.strokeStyle = 'rgba(201,255,82,.28)';
        this.circle(context, center, 82);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = 'rgba(201,255,82,.22)';
        context.font = '28px ui-monospace, monospace';
        context.fillText('00', center.x, center.y + 10);
        for (const y of [-280, 280]) {
          const lane = this.point(camera, 0, y);
          context.strokeStyle = 'rgba(114,220,232,.13)';
          context.strokeRect(lane.x - 250, lane.y - 18, 500, 36);
          for (let x = -220; x <= 220; x += 44) {
            const tick = this.point(camera, x, y);
            context.fillRect(tick.x, tick.y - 3, 18, 1);
          }
        }
      } else if (map.id === 'rain') {
        context.strokeStyle = 'rgba(185,164,242,.18)';
        for (const radius of [86, 122, 168]) {
          context.beginPath();
          context.arc(center.x, center.y, radius, -Math.PI * 0.9, -Math.PI * 0.1);
          context.stroke();
        }
        const sweep = time * 0.28;
        context.strokeStyle = 'rgba(185,164,242,.2)';
        context.beginPath(); context.moveTo(center.x, center.y); context.lineTo(center.x + Math.cos(sweep) * 168, center.y + Math.sin(sweep) * 168); context.stroke();
        for (const x of [-360, 360]) {
          const drain = this.point(camera, x, 0);
          context.strokeStyle = '#252b43';
          context.strokeRect(drain.x - 12, drain.y - 310, 24, 620);
          for (let y = -280; y <= 280; y += 32) {
            const slit = this.point(camera, x, y);
            context.fillStyle = '#303550'; context.fillRect(slit.x - 8, slit.y, 16, 2);
          }
        }
        context.strokeStyle = 'rgba(150,180,220,.16)';
        context.beginPath();
        for (let index = 0; index < 54; index += 1) {
          const x = (index * 89 + time * 115) % (this.width + 80) - 40;
          const y = (index * 53 + time * 210) % (this.height + 40) - 20;
          context.moveTo(x, y); context.lineTo(x - 4, y + 11);
        }
        context.stroke();
      } else if (map.id === 'ward') {
        context.strokeStyle = 'rgba(130,220,232,.16)';
        context.setLineDash([10, 6]);
        for (const x of [-240, 0, 240]) {
          const rail = this.point(camera, x, 0);
          context.beginPath(); context.moveTo(rail.x, rail.y - 400); context.lineTo(rail.x, rail.y + 400); context.stroke();
        }
        for (const y of [-240, 0, 240]) {
          const rail = this.point(camera, 0, y);
          context.beginPath(); context.moveTo(rail.x - 400, rail.y); context.lineTo(rail.x + 400, rail.y); context.stroke();
        }
        context.setLineDash([]);
        for (const [x, y] of [[-360,-250],[360,-250],[-360,280],[360,280],[-390,0],[390,0]]) {
          const bed = this.point(camera, x, y);
          if (!this.visible(bed)) continue;
          context.strokeStyle = '#25434a'; context.strokeRect(bed.x - 25, bed.y - 12, 50, 24);
          context.strokeRect(bed.x - 20, bed.y - 17, 40, 5);
          context.fillStyle = 'rgba(130,220,232,.25)';
          context.fillRect(bed.x - 3, bed.y - 7, 6, 14); context.fillRect(bed.x - 9, bed.y - 3, 18, 6);
        }
        context.fillStyle = 'rgba(130,220,232,.26)';
        context.fillText('QUARANTINE / WARD 00', center.x, center.y - 145);
      } else if (map.id === 'garden') {
        context.strokeStyle = 'rgba(130,220,232,.12)';
        for (const offset of [-260, 0, 260]) {
          const arch = this.point(camera, offset, 0);
          context.beginPath(); context.ellipse(arch.x, arch.y, 105, 330, 0, 0, TAU); context.stroke();
        }
        for (const x of [-330, 330]) {
          const planter = this.point(camera, x, 0);
          context.strokeStyle = '#294738'; context.strokeRect(planter.x - 34, planter.y - 310, 68, 620);
          for (let y = -270; y <= 270; y += 60) {
            const leaf = this.point(camera, x, y);
            context.fillStyle = 'rgba(137,201,121,.18)';
            context.beginPath(); context.ellipse(leaf.x, leaf.y, 18, 7, y * 0.01, 0, TAU); context.fill();
          }
        }
        context.fillStyle = 'rgba(169,230,145,.22)';
        context.fillText('BIOCONTAINMENT / SILENT', center.x, center.y - 260);
      }
      context.restore();
    }

    drawDynamics(context, mapId, camera, time, state = {}) {
      const map = maps[mapId] || maps.standard;
      context.save();
      context.lineWidth = 1;
      if (mapId === 'standard') this.drawRelays(context, map, camera, time, state.relay);
      if (mapId === 'rain') this.drawRainTerrain(context, map, camera, time);
      if (mapId === 'ward') this.drawCovers(context, map, camera, time);
      if (mapId === 'garden') this.drawVines(context, map, camera, time);
      context.restore();
    }

    drawRelays(context, map, camera, time, relay = { index: 0, time: 0, charge: [0], claimed: [false] }) {
      map.relays.forEach((node, index) => {
        const point = this.point(camera, node.x, node.y);
        if (!this.visible(point, 50)) return;
        const active = relay.index === index;
        const charge = active ? Math.max(0, ...(relay.charge || [0])) / 1.2 : 0;
        const claimed = active && (relay.claimed || []).every(Boolean);
        const claimedCount = (relay.claimed || []).filter(Boolean).length;
        context.save();
        context.fillStyle = active ? 'rgba(201,255,82,.07)' : 'rgba(60,90,100,.045)';
        context.strokeStyle = active ? map.accent : '#36505a';
        context.lineWidth = active ? 2 : 1;
        this.circle(context, point, 34); context.fill(); context.stroke();
        context.strokeStyle = active ? map.secondary : '#263c45';
        context.setLineDash([4, 5]); context.lineDashOffset = active ? -time * 14 : 0;
        this.circle(context, point, 27); context.stroke(); context.setLineDash([]);
        if (active && !claimed) {
          context.strokeStyle = '#efffc4'; context.lineWidth = 3;
          context.beginPath(); context.arc(point.x, point.y, 30, -Math.PI / 2, -Math.PI / 2 + charge * TAU); context.stroke();
        }
        context.fillStyle = active ? map.accent : '#49616a';
        context.fillRect(point.x - 8, point.y - 1, 16, 2); context.fillRect(point.x - 1, point.y - 8, 2, 16);
        context.font = '7px ui-monospace, monospace'; context.textAlign = 'center';
        context.fillText(claimed ? 'LINKED' : active && claimedCount ? `LINKED ${claimedCount}/${relay.claimed.length}` : active ? `SYNC 0${index + 1}` : `NODE 0${index + 1}`, point.x, point.y + 45);
        if (active) {
          const pulse = (time * 24) % 58;
          context.globalAlpha = 1 - pulse / 58;
          context.strokeStyle = map.accent; context.lineWidth = 1;
          this.circle(context, point, 34 + pulse); context.stroke();
        }
        context.restore();
      });
    }

    drawRainTerrain(context, map, camera, time) {
      for (const pool of map.pools) {
        const point = this.point(camera, pool.x, pool.y);
        if (!this.visible(point, pool.radius)) continue;
        context.fillStyle = 'rgba(92,110,166,.09)';
        context.strokeStyle = 'rgba(185,164,242,.3)';
        this.circle(context, point, pool.radius); context.fill(); context.stroke();
        context.strokeStyle = 'rgba(240,216,138,.28)';
        for (let ring = 0; ring < 3; ring += 1) {
          const radius = 14 + ((time * 13 + ring * 19) % 48);
          context.globalAlpha = 1 - radius / 70;
          context.beginPath(); context.ellipse(point.x + (ring - 1) * 13, point.y, radius, radius * 0.35, 0, 0, TAU); context.stroke();
        }
        context.globalAlpha = 1;
        context.fillStyle = 'rgba(240,216,138,.5)'; context.font = '7px ui-monospace, monospace'; context.textAlign = 'center';
        context.fillText('CONDUCTIVE', point.x, point.y + 4);
      }
      for (const pylon of map.pylons) {
        const point = this.point(camera, pylon.x, pylon.y);
        if (!this.visible(point, 70)) continue;
        context.fillStyle = 'rgba(240,216,138,.045)'; context.strokeStyle = 'rgba(240,216,138,.6)';
        this.circle(context, point, 46); context.fill(); context.stroke();
        context.setLineDash([2, 5]); this.circle(context, point, 39); context.stroke(); context.setLineDash([]);
        context.strokeStyle = '#80745a'; context.lineWidth = 3;
        context.beginPath(); context.moveTo(point.x - 13, point.y + 8); context.lineTo(point.x, point.y - 38); context.lineTo(point.x + 13, point.y + 8); context.stroke();
        context.strokeStyle = map.accent; context.lineWidth = 1;
        context.beginPath(); context.moveTo(point.x - 18, point.y + 8); context.lineTo(point.x + 18, point.y + 8); context.moveTo(point.x, point.y - 43); context.lineTo(point.x, point.y - 34); context.stroke();
        context.fillStyle = Math.sin(time * 5) > 0 ? map.accent : '#796f50'; context.fillRect(point.x - 2, point.y - 46, 4, 4);
        context.fillStyle = 'rgba(240,216,138,.55)'; context.font = '7px ui-monospace, monospace'; context.textAlign = 'center'; context.fillText('GROUND / SAFE', point.x, point.y + 57);
      }
    }

    drawCovers(context, map, camera, time) {
      for (const cover of map.covers) {
        const point = this.point(camera, cover.x, cover.y);
        if (!this.visible(point, 55)) continue;
        const pulse = 0.4 + Math.sin(time * 3 + cover.x) * 0.12;
        context.fillStyle = `rgba(130,220,232,${pulse * 0.09})`;
        context.strokeStyle = `rgba(130,220,232,${pulse + 0.2})`;
        this.circle(context, point, 28); context.fill(); context.stroke();
        context.setLineDash([3, 4]); this.circle(context, point, 22); context.stroke(); context.setLineDash([]);
        for (const side of [-1, 1]) {
          context.fillStyle = '#18353e'; context.fillRect(point.x + side * 24 - 3, point.y - 18, 6, 27);
          context.fillStyle = map.accent; context.fillRect(point.x + side * 24 - 2, point.y - 20, 4, 4);
          context.strokeStyle = 'rgba(130,220,232,.35)'; context.beginPath(); context.moveTo(point.x + side * 24, point.y - 15); context.lineTo(point.x + side * 24, point.y + 5); context.stroke();
        }
        context.fillStyle = 'rgba(130,220,232,.5)'; context.font = '6px ui-monospace, monospace'; context.textAlign = 'center'; context.fillText('BULLET SEAL', point.x, point.y + 40);
      }
    }

    drawVines(context, map, camera, time) {
      for (const patch of map.vines) {
        const point = this.point(camera, patch.x, patch.y);
        if (!this.visible(point, patch.radius)) continue;
        context.fillStyle = 'rgba(81,130,76,.1)'; context.strokeStyle = 'rgba(137,201,121,.48)';
        this.circle(context, point, patch.radius); context.fill(); context.stroke();
        context.strokeStyle = 'rgba(169,230,145,.38)';
        for (let vine = 0; vine < 9; vine += 1) {
          const angle = vine / 9 * TAU + Math.sin(time * 0.5 + vine) * 0.08;
          const inner = 12 + vine % 3 * 9;
          const outer = patch.radius - 10;
          context.beginPath();
          context.moveTo(point.x + Math.cos(angle) * inner, point.y + Math.sin(angle) * inner);
          context.quadraticCurveTo(point.x + Math.cos(angle + 0.35) * outer * 0.65, point.y + Math.sin(angle + 0.35) * outer * 0.65, point.x + Math.cos(angle) * outer, point.y + Math.sin(angle) * outer);
          context.stroke();
          const leafX = point.x + Math.cos(angle + 0.2) * outer * 0.7;
          const leafY = point.y + Math.sin(angle + 0.2) * outer * 0.7;
          context.fillStyle = 'rgba(169,230,145,.35)'; context.fillRect(leafX - 2, leafY - 2, 5, 3);
        }
        context.fillStyle = 'rgba(169,230,145,.65)'; context.font = '7px ui-monospace, monospace'; context.textAlign = 'center'; context.fillText('ROOT SNARE / 62%', point.x, point.y + 4);
      }
    }

    drawOutlines(context, mapId, camera, time, state = {}) {
      const map = maps[mapId] || maps.standard;
      context.save();
      context.lineWidth = 2;
      if (mapId === 'standard' && state.relay) {
        const node = map.relays[state.relay.index] || map.relays[0];
        context.strokeStyle = 'rgba(201,255,82,.8)';
        this.circle(context, this.point(camera, node.x, node.y), 34); context.stroke();
      }
      if (mapId === 'ward' && (state.ward || state.wardZone)) {
        const ward = state.wardZone || state.ward;
        context.strokeStyle = 'rgba(201,255,82,.72)';
        this.circle(context, this.point(camera, ward.x, ward.y), 100); context.stroke();
        if (ward.time >= 9.5) {
          const next = this.point(camera, ward.nextX, ward.nextY);
          context.strokeStyle = 'rgba(240,216,138,.9)'; context.setLineDash([5, 4]);
          this.circle(context, next, 100); context.stroke(); context.setLineDash([]);
          const angle = Math.atan2(next.y - this.point(camera, ward.x, ward.y).y, next.x - this.point(camera, ward.x, ward.y).x);
          const arrow = this.point(camera, ward.x, ward.y);
          context.fillStyle = '#f0d88a'; context.beginPath();
          context.moveTo(arrow.x + Math.cos(angle) * 108, arrow.y + Math.sin(angle) * 108);
          context.lineTo(arrow.x + Math.cos(angle + 2.5) * 98, arrow.y + Math.sin(angle + 2.5) * 98);
          context.lineTo(arrow.x + Math.cos(angle - 2.5) * 98, arrow.y + Math.sin(angle - 2.5) * 98); context.fill();
        }
      }
      if (mapId === 'rain') {
        for (const strike of state.strikes || []) {
          const warning = strike.warning === undefined ? strike.time > 0 : !strike.struck;
          if (!warning) continue;
          const remaining = strike.warning === undefined ? strike.time : strike.warning;
          const duration = strike.duration || 1.25;
          const point = this.point(camera, strike.x, strike.y);
          context.strokeStyle = 'rgba(255,238,174,.92)';
          this.circle(context, point, strike.radius); context.stroke();
          context.beginPath(); context.arc(point.x, point.y, strike.radius + 5, -Math.PI / 2, -Math.PI / 2 + (1 - Math.max(0, remaining) / duration) * TAU); context.stroke();
        }
      }
      context.restore();
    }
  }

  globalThis.FIREBUG_MAPS = maps;
  globalThis.FirebugTerrain = FirebugTerrain;
})();
