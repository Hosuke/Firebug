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

  window.StackFactory = { createFire, createWater, createElite, createCrawler };
})();
