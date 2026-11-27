(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const SIZE = 32;

  function makeCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function ellipse(x, y, rx, ry) {
    return (x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1;
  }

  function buildStack(frameCount, layerCount, voxel) {
    const frames = [];
    for (let frame = 0; frame < frameCount; frame += 1) {
      const layers = [];
      for (let z = 0; z < layerCount; z += 1) {
        const layer = makeCanvas(SIZE, SIZE);
        const context = layer.getContext('2d');
        for (let y = 0; y < SIZE; y += 1) {
          for (let x = 0; x < SIZE; x += 1) {
            const color = voxel(x - SIZE / 2, y - SIZE / 2, z, frame);
            if (!color) continue;
            context.fillStyle = color;
            context.fillRect(x, y, 1, 1);
          }
        }
        layers.push(layer);
      }
      frames.push(layers);
    }
    return frames;
  }

  function fireVoxel(x, y, z, frame) {
    const step = [0, 1, 0, -1][frame];
    const leftLeg = y >= -2 + step && y <= 2 + step && Math.abs(x + 3) <= 2;
    const rightLeg = y >= -2 - step && y <= 2 - step && Math.abs(x - 3) <= 2;

    if (z <= 2 && (leftLeg || rightLeg)) {
      if (z === 0 || Math.abs(x + 3) === 2 || Math.abs(x - 3) === 2) return '#111923';
      return '#27303c';
    }
    if (z >= 3 && z <= 7 && (leftLeg || rightLeg)) {
      if (x === -3 || x === 3) return '#4c5863';
      return z === 7 ? '#8c7554' : '#202b38';
    }

    const ponytail = z >= 12 && z <= 17 && ellipse(x, y + 5.5, z > 15 ? 2 : 1.5, 3);
    if (ponytail) return (x + z) % 3 === 0 ? '#aebdc8' : '#e5edf0';

    if (z >= 8 && z <= 10 && Math.abs(x) >= 8 && Math.abs(x) <= 11 && y >= 1 && y <= 6) {
      if (y === 6) return '#8ebbc8';
      if (Math.abs(x) === 11 || z === 8) return '#111820';
      return x < 0 ? '#425563' : '#5c4b4b';
    }

    if (z >= 9 && z <= 12 && Math.abs(x) >= 6 && Math.abs(x) <= 8 && y >= -2 && y <= 3) {
      if (z === 9 && y >= 2) return '#d3aa91';
      return Math.abs(x) === 8 ? '#111923' : '#2c3946';
    }

    if (z >= 8 && z <= 13 && ellipse(x, y, z > 11 ? 6 : 7, 4)) {
      if (!ellipse(x, y, 5.8, 3.1)) return '#101821';
      if (z === 9) return '#78644c';
      if (x === 0 && y >= 0) return '#a9c4cc';
      if ((x === -4 || x === 4) && y > 0) return '#8c7554';
      if (y < -2) return '#364551';
      return z % 2 === 0 ? '#25323f' : '#2d3b48';
    }

    if (z >= 14 && z <= 18 && ellipse(x, y, 5, 4)) {
      if (z === 16 && y >= 3 && (x === -2 || x === 2)) return '#62d6f2';
      if (z === 15 && y >= 3 && x === -4) return '#694f50';
      if (y <= -1 || Math.abs(x) >= 4 || z === 18) {
        return (x + y + z) % 4 === 0 ? '#b6c6cf' : '#e7edef';
      }
      return z === 14 ? '#b99180' : '#d8b39a';
    }

    if (z >= 19 && z <= 20 && ellipse(x, y + 0.5, z === 19 ? 4.5 : 3, z === 19 ? 3.7 : 2.5)) {
      return (x + y) % 4 === 0 ? '#b9c8cf' : '#edf2f3';
    }
    return null;
  }

  function waterVoxel(x, y, z, frame) {
    const step = [0, 1, 0, -1][frame];
    const leftLeg = y >= -2 + step && y <= 2 + step && Math.abs(x + 3) <= 2;
    const rightLeg = y >= -2 - step && y <= 2 - step && Math.abs(x - 3) <= 2;
    if (z <= 2 && (leftLeg || rightLeg)) return z === 0 ? '#0b0c14' : '#1d202c';
    if (z >= 3 && z <= 7 && (leftLeg || rightLeg)) return x === -3 || x === 3 ? '#343445' : '#171a26';
    if (z >= 8 && z <= 10 && Math.abs(x) >= 7 && Math.abs(x) <= 10 && y >= 1 && y <= 6) {
      if (y >= 5) return '#c5d0dc';
      return Math.abs(x) >= 9 ? '#252031' : '#674e77';
    }
    if (z >= 9 && z <= 12 && Math.abs(x) >= 6 && Math.abs(x) <= 8 && y >= -2 && y <= 3) {
      if (z === 9 && y >= 2) return '#c9a18e';
      return '#211b2d';
    }
    if (z >= 8 && z <= 13 && ellipse(x, y, z > 11 ? 6 : 7, 4)) {
      if (!ellipse(x, y, 5.8, 3.1)) return '#0d0e17';
      if (z === 9) return '#55425f';
      if (x === 0 && y >= 0) return '#8a6b9d';
      return z % 2 === 0 ? '#211b2d' : '#2a2237';
    }
    if (z >= 14 && z <= 18 && ellipse(x, y, 5, 4)) {
      if (z === 16 && y >= 3 && (x === -2 || x === 2)) return '#f0a3c2';
      if (y <= 0 || Math.abs(x) >= 4 || z >= 18) return (x + y + z) % 4 === 0 ? '#171923' : '#252936';
      return z === 14 ? '#ad887c' : '#cfa693';
    }
    if (z >= 19 && z <= 20 && ellipse(x, y + 0.5, z === 19 ? 4.5 : 3, z === 19 ? 3.7 : 2.5)) {
      return (x + y) % 4 === 0 ? '#151721' : '#292d39';
    }
    return null;
  }

  const CHARACTER_STYLES = {
    chinanyou: {
      hair: '#a83d32', hairLight: '#df6845', eyeLeft: '#f2c14e', eyeRight: '#a7adb2',
      coat: '#39434c', coatLight: '#4c5861', trim: '#b8a58c', pants: '#29333d',
      bandage: true, prop: 'tablet'
    },
    luoluo: {
      hair: '#38272a', hairLight: '#624047', eyeLeft: '#d8505d', eyeRight: '#d8505d',
      coat: '#31323e', coatLight: '#454554', trim: '#b9c5cd', pants: '#242631',
      threads: true
    },
    kuiwu: {
      hair: '#182d4a', hairLight: '#294b6b', eyeLeft: '#624778', eyeRight: '#624778',
      coat: '#283c3b', coatLight: '#36504a', trim: '#73906a', pants: '#202f32',
      wide: true, vines: true
    },
    nannan: {
      hair: '#c7cdd1', hairLight: '#f0f2ef', eyeLeft: '#ed9b45', eyeRight: '#66c68a',
      coat: '#34434e', coatLight: '#465c68', trim: '#7bc6cf', pants: '#273640',
      longHair: true, dataBlocks: [
        [-9, 0, 15, '#76dce7'], [9, 1, 12, '#82d6a0'], [7, -3, 18, '#e7a65c']
      ]
    },
    baiyue: {
      hair: '#b8d8b7', hairLight: '#e0edd2', eyeLeft: '#efb84e', eyeRight: '#efb84e',
      coat: '#e1ded0', coatLight: '#f2eddf', trim: '#d6ae4c', pants: '#7b8c7c',
      longHair: true, halo: true, wings: 'angel'
    },
    aoyin: {
      hair: '#171a22', hairLight: '#303541', eyeLeft: '#d94b55', eyeRight: '#d94b55',
      coat: '#333340', coatLight: '#474754', trim: '#8f786b', pants: '#242630',
      sideLocks: true, prop: 'book', pen: true
    },
    shili: {
      hair: '#1c1c27', hairLight: '#373442', eyeLeft: '#e6bb4e', eyeRight: '#e6bb4e',
      coat: '#3d4652', coatLight: '#515d6a', trim: '#8ccddd', pants: '#2b3440',
      streak: '#8256a0', brush: true
    },
    shumo: {
      hair: '#d88a35', hairLight: '#f2b84f', eyeLeft: '#65b87a', eyeRight: '#65b87a',
      coat: '#493445', coatLight: '#614354', trim: '#c77b4b', pants: '#332b3a',
      longHair: true, horns: true, wings: 'imp', tail: true
    }
  };

  function characterHair(style, x, y, z) {
    if (style.streak && (x === -2 || (x === -1 && y < 0))) return style.streak;
    return (x + y + z) % 5 === 0 ? style.hairLight : style.hair;
  }

  function characterWings(style, x, y, z) {
    if (!style.wings) return null;
    const angel = style.wings === 'angel';
    const centerZ = angel ? 13 : 12;
    const height = angel ? 3 : 2;
    const span = angel ? 12 : 9;
    const dz = Math.abs(z - centerZ);
    const ax = Math.abs(x);
    if (dz > height || ax < 5 || ax > span - dz || y < -4 || y > 1) return null;
    if (y === -4 && ax > 9) return null;
    const edge = angel ? '#c9a94f' : '#2a2033';
    const fill = angel ? '#eee9d7' : '#65455f';
    if (ax === span - dz || y === -4 || (ax + y + z) % 4 === 0) return edge;
    return fill;
  }

  function characterBackVoxel(style, x, y, z) {
    const wings = characterWings(style, x, y, z);
    if (wings) return wings;

    if (style.longHair && z >= 8 && z <= 19 && y <= 1 && ellipse(x, y + 0.5, z < 11 ? 4 : 5.5, 4)) {
      if (z <= 9 && (x + y) % 3 === 0) return null;
      return characterHair(style, x, y, z);
    }
    if (style.sideLocks && z >= 12 && z <= 18 && Math.abs(x) >= 4 && Math.abs(x) <= 5 && y >= 0 && y <= 3) {
      return characterHair(style, x, y, z);
    }
    if (style.tail && z >= 5 && z <= 8 && x >= 3 && x <= 11) {
      const tailY = -4 - Math.floor((x - 3) / 3) + (z < 7 ? 1 : 0);
      if (y === tailY || (x >= 10 && y === tailY - 1)) return x >= 10 ? '#9b5b69' : '#593044';
    }
    return null;
  }

  function characterDetailVoxel(style, x, y, z, frame) {
    if (style.bandage && z === 17 && y >= 3 && x >= -4 && x <= 0) {
      return x === -2 ? '#a9a49b' : '#e3ded1';
    }
    if (style.threads && z >= 7 && z <= 14) {
      const offset = (z + frame) % 3;
      if (y === 3 && (x === -8 + offset || x === 8 - offset)) return '#e4edf0';
      if ((z === 10 || z === 12) && y >= 3 && x >= -4 && x <= 4 && (x + z) % 3 === 0) return '#cbd7dd';
    }
    if (style.vines && z >= 8 && z <= 15 && y >= 3 && y <= 4) {
      const vineX = Math.round(Math.sin(z * 0.9) * 4);
      if (x === vineX) return '#557d4b';
      if ((z === 10 || z === 13) && Math.abs(x - vineX) === 1) return '#83a85f';
    }
    if (style.dataBlocks) {
      for (const block of style.dataBlocks) {
        if (Math.abs(x - block[0]) <= 1 && Math.abs(y - block[1]) <= 1 && Math.abs(z - block[2]) <= 1) {
          return x === block[0] - 1 || z === block[2] + 1 ? '#e6f5ed' : block[3];
        }
      }
    }
    if (style.halo && z === 22 && ellipse(x, y, 6, 6) && !ellipse(x, y, 4, 4)) {
      return y > 0 || (x + y) % 4 === 0 ? '#f4d66a' : '#b88c35';
    }
    if (style.horns) {
      if (z === 21 && Math.abs(x) >= 3 && Math.abs(x) <= 5 && y >= -2 && y <= 0) return '#633443';
      if (z === 22 && Math.abs(x) >= 4 && Math.abs(x) <= 5 && y >= -2 && y <= -1) return '#d5b08a';
    }
    if (style.prop && z >= 9 && z <= 13 && x >= -11 && x <= -7 && y >= 2 && y <= 5) {
      const edge = x === -11 || x === -7 || z === 9 || z === 13 || y === 5;
      if (style.prop === 'tablet') {
        if (edge) return '#171e27';
        return z === 11 && x === -9 ? '#b9d9d8' : '#597680';
      }
      if (edge) return '#67434a';
      return x === -9 ? '#b9a98d' : '#e5dcc4';
    }
    if (style.pen && z >= 10 && z <= 15 && y === 3 && x === 8 + Math.floor((z - 10) / 3)) {
      return z === 10 ? '#d8c9aa' : '#252733';
    }
    if (style.brush && z >= 9 && z <= 17 && y === 3 && x === 8 + Math.floor((z - 9) / 4)) {
      if (z >= 16) return '#b99ad4';
      if (z === 15) return '#e4f0ee';
      return '#82c9df';
    }
    return null;
  }

  function characterVoxel(style, x, y, z, frame) {
    const step = [0, 1, 0, -1][frame];
    const leftLeg = y >= -2 + step && y <= 2 + step && Math.abs(x + 3) <= 2;
    const rightLeg = y >= -2 - step && y <= 2 - step && Math.abs(x - 3) <= 2;
    if (z <= 2 && (leftLeg || rightLeg)) {
      if (z === 0 || Math.abs(x + 3) === 2 || Math.abs(x - 3) === 2) return '#111820';
      return style.pants;
    }
    if (z >= 3 && z <= 7 && (leftLeg || rightLeg)) {
      if (x === -3 || x === 3) return style.coatLight;
      return z === 7 ? style.trim : style.pants;
    }

    const back = characterBackVoxel(style, x, y, z);
    if (back) return back;
    const detail = characterDetailVoxel(style, x, y, z, frame);
    if (detail) return detail;

    const armSwing = x < 0 ? -step : step;
    const innerArm = style.wide ? 7 : 6;
    const outerArm = style.wide ? 9 : 8;
    if (z >= 9 && z <= 12 && Math.abs(x) >= innerArm && Math.abs(x) <= outerArm && y >= -2 + armSwing && y <= 3 + armSwing) {
      if (z === 9 && y >= 2 + armSwing) return '#d0a68f';
      return Math.abs(x) === outerArm ? '#141a22' : style.coat;
    }

    const bodyWidth = style.wide ? 8 : 7;
    if (z >= 8 && z <= 13 && ellipse(x, y, z > 11 ? bodyWidth - 1 : bodyWidth, 4)) {
      if (!ellipse(x, y, bodyWidth - 1.2, 3.1)) return '#111820';
      if (z === 9) return style.trim;
      if (x === 0 && y >= 0) return style.trim;
      return z % 2 === 0 ? style.coat : style.coatLight;
    }

    if (z >= 14 && z <= 18 && ellipse(x, y, 5, 4)) {
      if (z === 16 && y >= 3 && (x === -2 || x === 2)) return x === -2 ? style.eyeLeft : style.eyeRight;
      if (y <= -1 || Math.abs(x) >= 4 || z === 18) return characterHair(style, x, y, z);
      return z === 14 ? '#b88f7e' : '#d5ae96';
    }
    if (z >= 19 && z <= 20 && ellipse(x, y + 0.5, z === 19 ? 4.5 : 3, z === 19 ? 3.7 : 2.5)) {
      return characterHair(style, x, y, z);
    }

    return null;
  }

  function eliteVoxel(x, y, z, frame) {
    const sway = frame === 0 ? 0 : 1;
    if (z <= 4) {
      const left = Math.abs(x + 5) <= 3 && y >= -3 - sway && y <= 3 - sway;
      const right = Math.abs(x - 5) <= 3 && y >= -3 + sway && y <= 3 + sway;
      if (left || right) return z < 2 ? '#19131e' : '#44334f';
    }
    if (z >= 5 && z <= 12 && ellipse(x, y, z > 9 ? 9 : 7, 5)) {
      if (!ellipse(x, y, z > 9 ? 7.8 : 5.8, 3.8)) return '#1b1422';
      if (z === 8 && y >= 3 && Math.abs(x) <= 3) return '#f05d72';
      if ((x + y + z) % 7 === 0) return '#765482';
      return z % 2 ? '#4c365a' : '#583e63';
    }
    if (z >= 9 && z <= 13 && Math.abs(x) >= 8 && Math.abs(x) <= 11 && y >= -2 && y <= 4) {
      return z === 9 && y >= 2 ? '#bd7182' : '#33243e';
    }
    if (z >= 13 && z <= 17 && ellipse(x, y, 5, 4)) {
      if (z === 15 && y >= 3 && x >= -2 && x <= 2) return '#ff667c';
      if (y < 0 || z === 17) return '#251a2e';
      return '#8b647e';
    }
    if (z === 18 && ((Math.abs(x) <= 1 && y < 1) || (Math.abs(x) >= 4 && Math.abs(x) <= 5 && y <= 0))) {
      return '#b8a4bd';
    }
    return null;
  }

  class StackedSprite {
    constructor(frames, angles = 96) {
      this.frames = frames;
      this.angles = angles;
      this.cache = new Map();
    }

    frame(angle, animationFrame) {
      const normalized = ((angle % TAU) + TAU) % TAU;
      const angleIndex = Math.round((normalized / TAU) * this.angles) % this.angles;
      const frameIndex = ((animationFrame % this.frames.length) + this.frames.length) % this.frames.length;
      const key = `${angleIndex}:${frameIndex}`;
      if (!this.cache.has(key)) {
        this.cache.set(key, this.render(angleIndex / this.angles * TAU, frameIndex));
      }
      return this.cache.get(key);
    }

    render(angle, frameIndex) {
      const canvas = makeCanvas(48, 68);
      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = false;
      const layers = this.frames[frameIndex];
      const ground = 52;
      for (let z = 0; z < layers.length; z += 1) {
        context.save();
        context.translate(24, ground - z);
        context.rotate(angle);
        context.scale(1, 0.74);
        context.drawImage(layers[z], -SIZE / 2, -SIZE / 2);
        context.restore();
      }
      return canvas;
    }
  }

  function createFire() {
    return new StackedSprite(buildStack(4, 21, fireVoxel));
  }

  function createWater() {
    return new StackedSprite(buildStack(4, 21, waterVoxel));
  }

  function createCharacter(id) {
    if (!Object.prototype.hasOwnProperty.call(CHARACTER_STYLES, id)) {
      throw new Error(`Unknown character id: ${String(id)}`);
    }
    const style = CHARACTER_STYLES[id];
    return new StackedSprite(buildStack(4, 23, (x, y, z, frame) => characterVoxel(style, x, y, z, frame)));
  }

  function createElite() {
    return new StackedSprite(buildStack(2, 19, eliteVoxel), 64);
  }

  function createCrawler() {
    const frames = [];
    for (let frame = 0; frame < 2; frame += 1) {
      const canvas = makeCanvas(24, 24);
      const context = canvas.getContext('2d');
      const bob = frame;
      context.fillStyle = '#17141c';
      context.fillRect(5, 13 + bob, 4, 6 - bob);
      context.fillRect(15, 13 + bob, 4, 6 - bob);
      context.fillStyle = '#3b2c42';
      context.fillRect(3, 8 + bob, 18, 8);
      context.fillStyle = '#57405d';
      context.fillRect(5, 5 + bob, 14, 10);
      context.fillStyle = '#71516f';
      context.fillRect(7, 4 + bob, 10, 3);
      context.fillStyle = '#241a2b';
      context.fillRect(4, 13 + bob, 16, 3);
      context.fillStyle = '#ff6076';
      context.fillRect(7, 9 + bob, 3, 2);
      context.fillRect(14, 9 + bob, 3, 2);
      context.fillStyle = '#ffc0c8';
      context.fillRect(8, 9 + bob, 1, 1);
      context.fillRect(15, 9 + bob, 1, 1);
      frames.push(canvas);
    }
    return frames;
  }

  window.StackFactory = { createFire, createWater, createElite, createCrawler, createCharacter };
})();
