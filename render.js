// Rendering of the simulation grid into an ImageData, two modes: 'pixel' and 'body'.
(function (global) {
  'use strict';
  const { T_WALL, T_FOOD, T_POISON, T_REPEL } = global.Physarum;

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  class Renderer {
    constructor(sim, canvas) {
      this.sim = sim;
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.off = document.createElement('canvas');
      this.off.width = sim.W; this.off.height = sim.H;
      this.octx = this.off.getContext('2d');
      this.img = this.octx.createImageData(sim.W, sim.H);
      this.px = new Uint32Array(this.img.data.buffer);
      this.body = new Float32Array(sim.W * sim.H);
      this.tmp = new Float32Array(sim.W * sim.H);
      this.mode = 'pixel';
      this.showField = true;
      this.readColors();
    }

    readColors() {
      this.c = {
        slime: hex(css('--slime')),
        food: hex(css('--food')),
        poison: hex(css('--poison')),
        repel: hex(css('--repel')),
        wall: hex(css('--wall')),
        wallEdge: hex(css('--wall-edge')),
      };
    }

    // separable box blur of radius r
    blur(f, r) {
      const W = this.sim.W, H = this.sim.H, t = this.tmp, inv = 1 / (2 * r + 1);
      for (let y = 0; y < H; y++) {
        const row = y * W;
        let acc = 0;
        for (let x = -r; x <= r; x++) acc += f[row + Math.min(W - 1, Math.max(0, x))];
        for (let x = 0; x < W; x++) {
          t[row + x] = acc * inv;
          acc += f[row + Math.min(W - 1, x + r + 1)] - f[row + Math.max(0, x - r)];
        }
      }
      for (let x = 0; x < W; x++) {
        let acc = 0;
        for (let y = -r; y <= r; y++) acc += t[Math.min(H - 1, Math.max(0, y)) * W + x];
        for (let y = 0; y < H; y++) {
          f[y * W + x] = acc * inv;
          acc += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x];
        }
      }
    }

    draw() {
      const s = this.sim, W = s.W, H = s.H, N = W * H, px = this.px, c = this.c;
      const trail = s.trail, occ = s.occ, type = s.type, chem = s.chem, food = s.food;
      const [sr, sg, sb] = c.slime;
      const fieldRef = 1 / (s.p.foodEmit * 6);
      const field = this.showField;

      let body = null;
      if (this.mode === 'body') {
        body = this.body;
        for (let i = 0; i < N; i++) body[i] = occ[i] * 0.7 + Math.min(1, trail[i] * 0.03);
        this.blur(body, 2);
        this.blur(body, 2);
      }

      for (let i = 0; i < N; i++) {
        const t = type[i];
        let r, g, b;
        if (t === T_WALL) {
          const edge = (i >= W && type[i - W] !== T_WALL);
          const w = edge ? c.wallEdge : c.wall;
          px[i] = 0xff000000 | (w[2] << 16) | (w[1] << 8) | w[0];
          continue;
        }
        if (t === T_FOOD) {
          const k = 0.72 + 0.28 * food[i];
          r = c.food[0] * k; g = c.food[1] * k; b = c.food[2] * k;
        } else if (t === T_POISON) {
          [r, g, b] = c.poison;
        } else if (t === T_REPEL) {
          [r, g, b] = c.repel;
        } else {
          r = g = b = 0;
          // faint scent halo
          if (field) {
            const v = chem[i] * fieldRef;
            if (v > 0.004) { const k = Math.min(1, v) * 0.10; r += c.food[0] * k; g += c.food[1] * k; b += c.food[2] * k; }
            else if (v < -0.004) { const k = Math.min(1, -v) * 0.12; r += c.repel[0] * k; g += c.repel[1] * k; b += c.repel[2] * k; }
          }
          // slime
          let a;
          if (body) {
            const d = body[i];
            const m = d < 0.06 ? 0 : d > 0.2 ? 1 : (d - 0.06) / 0.14;
            const fill = m * m * (3 - 2 * m);
            const rim = fill * (1 - fill) * 4;
            a = fill * (0.32 + 0.6 * Math.min(1, d * 1.6)) + rim * 0.4;
          } else {
            a = occ[i] ? 1 : (1 - Math.exp(-trail[i] * 0.04)) * 0.55;
          }
          if (a > 1) a = 1;
          r = r * (1 - a) + sr * a; g = g * (1 - a) + sg * a; b = b * (1 - a) + sb * a;
        }
        px[i] = 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
      }

      // slime covering food is drawn translucent on top, so food stays readable
      if (body) {
        for (let i = 0; i < N; i++) {
          if (type[i] !== T_FOOD && type[i] !== T_POISON && type[i] !== T_REPEL) continue;
          const d = body[i];
          if (d < 0.15) continue;
          const a = Math.min(0.45, d * 0.5);
          const p = px[i];
          const r = (p & 255) * (1 - a) + sr * a, g = ((p >> 8) & 255) * (1 - a) + sg * a, b = ((p >> 16) & 255) * (1 - a) + sb * a;
          px[i] = 0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
        }
      }

      this.octx.putImageData(this.img, 0, 0);
      const ctx = this.ctx;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.off, 0, 0, this.canvas.width, this.canvas.height);
    }
  }

  global.Renderer = Renderer;
})(window);
