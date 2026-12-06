// WebGL2 renderer. The CPU simulation only uploads its fields; everything else
// (blur, colouring, lighting) runs on the GPU at display resolution.
// Modes: 'pixel' (raw cells), 'body' (metaball body), 'gloss' (wet, lit surface),
// 'schema' (line drawing), 'photo' (gloss plus procedural vein lace, colour by thickness, oat flakes).
(function (global) {
  'use strict';

  const VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(p.x, 1.0 - p.y);           // row 0 of the grid at the top
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  // Per-cell source for the blurred layers:
  // R slime density · G food(+)/poison(−) encoded 0.5±0.5 · B wall · A repellent
  const FS_SOURCE = `#version 300 es
precision highp float;
uniform sampler2D uOcc, uTrail, uType, uFood, uTube;
uniform float uAgentVis, uTubeVis;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float occ = texelFetch(uOcc, c, 0).r > 0.0 ? 1.0 : 0.0;
  float tr = texelFetch(uTrail, c, 0).r;
  vec2 m = vec2(texelFetch(uType, c, 0).r, texelFetch(uFood, c, 0).r);
  int t = int(m.r * 255.0 + 0.5);
  float fp = t == 2 ? 0.5 + 0.5 * m.g : (t == 3 ? -1.0 : 0.0);
  float slime = (occ * 0.7 + min(1.0, tr * 0.03)) * uAgentVis + texelFetch(uTube, c, 0).r * uTubeVis;
  o = vec4(slime, 0.5 + 0.5 * fp, t == 1 ? 1.0 : 0.0, t == 4 ? 1.0 : 0.0);
}`;

  // 9-tap gaussian, sigma = 2 cells
  const FS_BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform ivec2 uDir;
out vec4 o;
const float w[5] = float[5](0.2042, 0.1802, 0.1238, 0.0663, 0.0276);
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), mx = textureSize(uSrc, 0) - 1;
  vec4 s = texelFetch(uSrc, c, 0) * w[0];
  for (int k = 1; k < 5; k++) {
    s += texelFetch(uSrc, clamp(c + uDir * k, ivec2(0), mx), 0) * w[k];
    s += texelFetch(uSrc, clamp(c - uDir * k, ivec2(0), mx), 0) * w[k];
  }
  o = s;
}`;

  // Display state of the photo view, never read by the simulation: a slowly following average of
  // the body density. Where the body is now but the average is still low is the young front.
  const FS_AGE = `#version 300 es
precision highp float;
uniform sampler2D uBlur, uPrev;
uniform float uK;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float d = texelFetch(uBlur, c, 0).r;
  o = vec4(mix(texelFetch(uPrev, c, 0).r, d, uK), 0.0, 0.0, 1.0);
}`;

  const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uOcc, uTrail, uType, uFood, uChem, uBlur, uTube, uMucus, uFoodP, uSpore, uBitter, uSig;
uniform vec3 cQuinine, cCaffeine, cSignal;
// wall-softening signal carried in the tubes (Alim et al. 2017): 0..1
float signalAt(vec2 uv) { return texture(uSig, uv).r; }
// food colour by protein share (Dussutour et al. 2010): balanced food (P:C 2:1) keeps the
// theme's food colour, protein-rich food turns amber, carbohydrate-rich food cool white
vec3 foodTint(vec3 c, vec2 uv) {
  float p = clamp((texture(uFoodP, uv).r - 0.67) / 0.33, -1.0, 1.0);
  return p > 0.0 ? mix(c, c * vec3(1.0, 0.74, 0.42), 0.75 * p) : mix(c, c * vec3(0.9, 0.96, 1.06), -0.6 * p);
}
uniform vec2 uSim;
uniform int uMode;
uniform float uField, uFieldRef, uTime, uAgentVis, uTubeVis;
// plasmodium: the peristaltic contraction wave (origin, wave vector in cells, phase, amplitude)
uniform vec4 uWave;
uniform float uWavePh, uWaveAmp;
float wave(vec2 uv) {
  return uWaveAmp * sin(uWavePh - dot(uv * uSim - uWave.xy, uWave.zw));
}
uniform vec3 cSlime, cFood, cPoison, cRepel, cWall, cWallEdge;
// theme: ground of the dark views, paper and ink of the schema, dark-field finish (vignette, grain)
uniform vec3 cGround, cPaper, cInk;
// sporangia: dark, round heads on the dried-out plasmodium
uniform vec3 cSpore;
vec3 sporangia(vec3 col, vec2 uv) {
  float s = texture(uSpore, uv).r;
  if (s < 0.02) return col;
  vec2 e = 1.0 / uSim;
  vec2 g = vec2(texture(uSpore, uv + vec2(e.x, 0.0)).r - texture(uSpore, uv - vec2(e.x, 0.0)).r,
                texture(uSpore, uv + vec2(0.0, e.y)).r - texture(uSpore, uv - vec2(0.0, e.y)).r);
  float a = smoothstep(0.02, 0.15, s);
  if (uMode == 3) {   // schema: ink-filled circles
    float edge = 1.0 - smoothstep(0.0, 0.12, abs(s - 0.08));
    return mix(mix(col, mix(cPaper, cInk, 0.7), a), cInk, edge);
  }
  vec3 n = normalize(vec3(-g * 4.0, 1.0));
  vec3 L = normalize(vec3(-0.5, 0.6, 0.8));
  float dif = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 40.0);
  return mix(col * 0.55, cSpore * (0.45 + 0.75 * dif) + spec * 0.35, a);
}
uniform int uDark;
uniform float uDpr;
// photo view: age of the body (FS_AGE), canvas pixels per cell, agar instead of black velvet
uniform sampler2D uAge;
uniform float uPx;
uniform int uAgar;
vec3 gGround;   // ground colour: the theme's, or the photo view's velvet / agar

const int T_WALL = 1, T_FOOD = 2, T_POISON = 3, T_REPEL = 4;

ivec2 cellOf(vec2 uv) { return clamp(ivec2(floor(uv * uSim)), ivec2(0), ivec2(uSim) - 1); }
// (cell type as R8 unorm, food amount 0..1)
vec2 mapAt(ivec2 c) { return vec2(texelFetch(uType, c, 0).r, texelFetch(uFood, c, 0).r); }
int typeOf(vec2 m) { return int(m.r * 255.0 + 0.5); }

// manual bilinear for float textures without linear filtering
float bilin(sampler2D t, vec2 uv) {
  vec2 p = uv * uSim - 0.5;
  ivec2 i = ivec2(floor(p)), mx = ivec2(uSim) - 1;
  vec2 f = fract(p);
  float a = texelFetch(t, clamp(i, ivec2(0), mx), 0).r;
  float b = texelFetch(t, clamp(i + ivec2(1, 0), ivec2(0), mx), 0).r;
  float c = texelFetch(t, clamp(i + ivec2(0, 1), ivec2(0), mx), 0).r;
  float d = texelFetch(t, clamp(i + ivec2(1, 1), ivec2(0), mx), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// the agar: scent halo (optional) and the matte film of extracellular slime the
// plasmodium leaves behind (Reid et al. 2012)
vec3 halo(vec2 uv) {
  float m = texture(uMucus, uv).r;
  vec3 g = gGround + cSlime * vec3(0.42, 0.40, 0.22) * m * 0.32;
  vec2 bt = texture(uBitter, uv).rg;   // bitter agar: a faint tint (quinine, caffeine)
  g += cQuinine * bt.r * 0.3 + cCaffeine * bt.g * 0.3;
  if (uField < 0.5) return g;
  float v = bilin(uChem, uv) * uFieldRef;
  return g + (v > 0.0 ? cFood * min(1.0, v) * 0.10 : cRepel * min(1.0, -v) * 0.12);
}

// ---------------------------------------------------------------- pixel / body
vec3 staticCell(ivec2 c, vec2 m, int t) {
  if (t == T_WALL) {
    bool edge = c.y > 0 && typeOf(mapAt(c - ivec2(0, 1))) != T_WALL;
    return edge ? cWallEdge : cWall;
  }
  if (t == T_FOOD) return foodTint(cFood, (vec2(c) + 0.5) / uSim) * (0.72 + 0.28 * m.g);
  if (t == T_POISON) return cPoison;
  return cRepel;
}

vec3 pixelMode(vec2 uv) {
  ivec2 c = cellOf(uv);
  vec2 m = mapAt(c);
  int t = typeOf(m);
  if (t != 0) return staticCell(c, m, t);
  vec3 col = halo((vec2(c) + 0.5) / uSim);
  float occ = texelFetch(uOcc, c, 0).r;
  float a = (occ > 0.0 ? 1.0 : (1.0 - exp(-texelFetch(uTrail, c, 0).r * 0.04)) * 0.55) * uAgentVis;
  float tb = texelFetch(uTube, c, 0).r;
  a = max(a, min(1.0, tb * uTubeVis * (1.0 + 0.35 * wave((vec2(c) + 0.5) / uSim))));
  return mix(mix(col, cSlime, a), cSignal, min(1.0, tb * 2.0) * signalAt((vec2(c) + 0.5) / uSim) * 0.7);
}

vec3 bodyMode(vec2 uv) {
  ivec2 c = cellOf(uv);
  vec2 m = mapAt(c);
  int t = typeOf(m);
  float d = texture(uBlur, uv).r;
  if (t != 0) {
    vec3 col = staticCell(c, m, t);
    if (t != T_WALL && d > 0.15) col = mix(col, cSlime, min(0.45, d * 0.5));
    return col;
  }
  vec3 col = halo(uv);
  d *= 1.0 + 0.18 * wave(uv);
  float k = smoothstep(0.06, 0.2, d);
  float rim = k * (1.0 - k) * 4.0;
  float a = min(1.0, k * (0.32 + 0.6 * min(1.0, d * 1.6)) + rim * 0.4);
  float tg = min(1.0, bilin(uTube, uv) * 2.0) * signalAt(uv);
  return mix(mix(col, cSlime, a), cSignal, tg * 0.6 * a);
}

// ---------------------------------------------------------------- gloss
// cubic B-spline filtering from 4 bilinear taps: smooth (C2) surfaces from a coarse grid
vec4 cubicW(float v) {
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x, y = s.y - 4.0 * s.x, z = s.z - 4.0 * s.y + 6.0 * s.x;
  return vec4(x, y, z, 6.0 - x - y - z) * (1.0 / 6.0);
}
vec4 bicubic(sampler2D t, vec2 uv) {
  vec2 ts = vec2(textureSize(t, 0));
  vec2 p = uv * ts - 0.5, f = fract(p);
  p -= f;
  vec4 xc = cubicW(f.x), yc = cubicW(f.y);
  vec4 c = p.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 off = (c + vec4(xc.yw, yc.yw) / s) / ts.xxyy;
  vec4 s0 = textureLod(t, off.xz, 0.0), s1 = textureLod(t, off.yz, 0.0);
  vec4 s2 = textureLod(t, off.xw, 0.0), s3 = textureLod(t, off.yw, 0.0);
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

const float TH = 0.075;     // slime surface threshold in blurred density
// slime height: steep at the edge, flattening on top like a viscous film,
// with slow living pulsation (shuttle streaming)
float slimeH(float d, vec2 uv) {
  float h = sqrt(clamp((d - TH) / 0.45, 0.0, 1.0));
  float pulse = uWaveAmp > 0.0 ? 1.0 + 0.16 * wave(uv)
                               : 1.0 + 0.06 * sin(uTime * 1.3 + vnoise(uv * uSim * 0.05) * 6.283);
  return h * pulse;
}

const vec3 L = vec3(-0.42, -0.58, 0.70);     // light from top-left (uv y points down)

vec3 envRefl(vec3 n) {
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  vec2 d = r.xy - vec2(-0.40, -0.52);
  float box = exp(-dot(d * vec2(1.0, 0.7), d * vec2(1.0, 0.7)) * 5.0);  // soft key light / window
  vec2 d2 = r.xy - vec2(0.55, 0.45);
  float fill = exp(-dot(d2, d2) * 6.0) * 0.18;        // faint opposite fill
  return vec3(1.0, 1.0, 0.96) * (box * 1.25 + fill + 0.05);
}

vec3 glossMode(vec2 uv, bool withSlime) {
  vec2 e = vec2(0.75) / uSim;
  vec4 B  = bicubic(uBlur, uv);
  vec4 Bx1 = bicubic(uBlur, uv + vec2(e.x, 0.0)), Bx0 = bicubic(uBlur, uv - vec2(e.x, 0.0));
  vec4 By1 = bicubic(uBlur, uv + vec2(0.0, e.y)), By0 = bicubic(uBlur, uv - vec2(0.0, e.y));
  vec3 Ln = normalize(L), H = normalize(Ln + vec3(0.0, 0.0, 1.0));
  float wide = textureLod(uBlur, uv, 3.0).r;
  float wideRepel = textureLod(uBlur, uv, 3.0).a;

  // ---- ground: black, scent halo, faint luminous spill from slime and lamps
  vec3 col = halo(uv);
  if (withSlime) col += cSlime * smoothstep(0.0, 0.3, wide) * 0.06;
  col += cRepel * (smoothstep(0.0, 0.5, wideRepel) * 0.35 + smoothstep(0.15, 0.7, B.a) * 0.55);
  col += cRepel * smoothstep(0.55, 0.95, B.a) * 0.6;   // bright lamp core

  // ---- walls: rounded, bevelled slabs
  {
    float aa = fwidth(B.b) + 1e-4;
    float cov = smoothstep(0.38 - aa, 0.38 + aa, B.b);   // a 3-cell wall peaks at only ~0.56 after blurring
    if (cov > 0.0) {
      vec2 g = vec2(Bx1.b - Bx0.b, By1.b - By0.b) / (2.0 * 0.75);
      float ramp = 1.0 - smoothstep(0.55, 0.95, B.b);         // bevel only near the edge
      vec3 n = normalize(vec3(-g * 5.0 * ramp, 1.0));
      float dif = clamp((dot(n, Ln) + 0.3) / 1.3, 0.0, 1.0);
      float spec = pow(max(dot(n, H), 0.0), 40.0) * 0.25;
      float fres = 0.04 + 0.96 * pow(1.0 - n.z, 5.0);
      vec3 w = cWall * (0.45 + 0.9 * dif) + spec + envRefl(n) * fres * 0.25;
      col = mix(col, w, cov);
    }
  }

  // ---- food (matte sugar with glints) and poison (glossy droplet)
  {
    float v = (B.g - 0.5) * 2.0;
    vec2 g = vec2(Bx1.g - Bx0.g, By1.g - By0.g) / 0.75;
    float aa = fwidth(v) + 1e-4;
    float fc = smoothstep(0.22 - aa, 0.22 + aa, v);
    if (fc > 0.0) {
      vec3 n = normalize(vec3(-g * 3.0, 1.0));
      float dif = clamp((dot(n, Ln) + 0.5) / 1.5, 0.0, 1.0);
      vec2 cell = floor(uv * uSim * 2.0);
      float glint = step(0.93, hash(cell)) * pow(0.5 + 0.5 * sin(uTime * 2.0 + hash(cell + 7.0) * 40.0), 12.0);
      vec3 f = foodTint(cFood, uv) * (0.55 + 0.5 * dif) * (0.75 + 0.25 * smoothstep(0.22, 0.9, v)) + glint * 0.8;
      col = mix(col, f, fc);
    }
    float pc = smoothstep(0.22 - aa, 0.22 + aa, -v);
    if (pc > 0.0) {
      float hz = sqrt(clamp(-v, 0.0, 1.0));
      vec3 n = normalize(vec3(g * 6.0 * (1.0 - hz * 0.5), 1.0));
      float dif = clamp((dot(n, Ln) + 0.3) / 1.3, 0.0, 1.0);
      float spec = pow(max(dot(n, H), 0.0), 160.0) * 2.0;
      float fres = 0.04 + 0.96 * pow(1.0 - n.z, 5.0);
      vec3 p = cPoison * (0.25 + 0.75 * dif) + spec + envRefl(n) * fres;
      col = mix(col, p, pc);
    }
  }

  // ---- slime: viscous, translucent, wet
  float aa = fwidth(B.r) + 1e-4;
  float cov = withSlime ? smoothstep(TH - aa, TH + aa, B.r) : 0.0;
  cov *= 1.0 - smoothstep(0.3, 0.5, B.b);   // never smear the body across walls
  if (cov > 0.0) {
    float h = slimeH(B.r, uv);
    vec2 g = vec2(slimeH(Bx1.r, uv + vec2(e.x, 0.0)) - slimeH(Bx0.r, uv - vec2(e.x, 0.0)),
                  slimeH(By1.r, uv + vec2(0.0, e.y)) - slimeH(By0.r, uv - vec2(0.0, e.y))) / 1.5;
    vec3 n = normalize(vec3(-g * 3.2, 1.0));

    float thick = clamp((B.r - TH) / 0.6, 0.0, 1.0);
    float vein = max((1.0 - exp(-bilin(uTrail, uv) * 0.02)) * uAgentVis, bilin(uTube, uv) * min(1.0, uTubeVis));
    // granular cytoplasm drifting slowly
    float grain = vnoise(uv * uSim * 0.45 + vec2(uTime * 0.25, -uTime * 0.15)) * 0.65
                + vnoise(uv * uSim * 1.4 - vec2(uTime * 0.4, uTime * 0.25)) * 0.35;

    vec3 pale = mix(cSlime, vec3(1.0, 1.0, 0.85), 0.25);
    vec3 deep = cSlime * vec3(0.72, 0.80, 0.38);
    vec3 albedo = mix(pale, deep, smoothstep(0.0, 1.0, thick));
    albedo = mix(albedo, deep * 0.85, vein * 0.35);
    albedo = mix(albedo, cSignal, min(1.0, bilin(uTube, uv) * 2.0) * signalAt(uv) * 0.6);   // signal glows in the veins
    albedo *= 0.93 + 0.12 * grain;

    float ndl = dot(n, Ln);
    float dif = clamp((ndl + 0.35) / 1.35, 0.0, 1.0);
    float nh = max(dot(n, H), 0.0);
    float spec = pow(nh, 90.0) * 1.5 + pow(nh, 14.0) * 0.10;
    float fres = 0.03 + 0.97 * pow(1.0 - n.z, 5.0);

    // translucency: thin film lets the ground through, light scatters inside
    float trans = (1.0 - smoothstep(0.0, 0.55, thick)) * 0.55;
    vec3 body = albedo * (0.16 + 0.78 * dif);
    body += cSlime * (1.0 - thick) * 0.18;                 // subsurface glow at thin edges
    body = mix(body, col * 0.8 + albedo * 0.12, trans * 0.6);
    body *= 1.0 - 0.25 * smoothstep(0.6, 1.0, thick) * (1.0 - dif); // self-shadowing of thick ridges
    body += spec * vec3(1.0, 1.0, 0.92) + envRefl(n) * (fres * 1.1 + 0.04);

    col = mix(col, body, cov);
  }
  return col;
}

// ---------------------------------------------------------------- photo
// The simulation resolves the body only down to one cell (about 0.24 mm). A real plasmodium shows
// veins at every scale below that, a fan-shaped front that opens into a lace further back, and a
// colour that follows its thickness. This view adds that fine structure procedurally, guided by
// the simulated fields: it is drawn, not simulated. The pattern is anchored to the dish, so it
// grows with the body instead of shimmering.
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }

// cellular lace: distance to the nearest cell border (F2 - F1) in a metric stretched by k along
// the flow direction f, so the borders, the veins, run mostly along the flow
float lace(vec2 p, vec2 f, float k) {
  vec2 n = vec2(-f.y, f.x), ip = floor(p), fp = fract(p);
  float d1 = 1e9, d2 = 1e9;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), r = g + hash2(ip + g) - fp;
    float d = length(vec2(dot(r, f) / k, dot(r, n)));
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}

// the body at one point: x height (in cells), y opacity (holes in the lace are see-through), z thickness.
// The simulated body is a smooth, solid tube network. Where it is young and thin, a fan reaches a
// little beyond it: a closed, ruffled margin, then a lace of veins with holes behind it.
vec3 photoBody(vec2 uv, vec2 f, float young) {
  vec2 p = uv * uSim;                                  // in cells, anchored to the dish
  float d = bicubic(uBlur, uv).r;
  float fan = textureLod(uBlur, uv, 2.0).r * young * 1.5;
  float sup = max(d, fan);
  float th = TH * (0.8 + 0.45 * vnoise(p * 0.6) + 0.25 * vnoise(p * 2.1));   // ruffled margin
  float aa = fwidth(sup) + 1e-4;
  float inside = smoothstep(th - aa, th + aa, sup);
  if (inside <= 0.0) return vec3(0.0);

  float thick = clamp((d - TH) / 0.5, 0.0, 1.0);
  float hBase = 4.0 * sqrt(clamp((d - TH) / 0.45, 0.0, 1.0));   // smooth tube, as in Glanz
  // how much of this point is thin sheet rather than tube
  float sheet = (1.0 - smoothstep(TH, TH + 0.2, d)) * smoothstep(0.08, 0.45, young);

  // lace at two scales: fine right behind the margin, coarser further back
  float sF = max(1.2, 5.0 / uPx), sC = sF * 2.4;
  float eF = lace(p / sF, f, 1.8) * sF;
  float eC = lace(p / sC + 19.7, f, 2.2) * sC;
  float wv = 0.55 + 0.6 * vnoise(p * 0.3);             // vein width varies along the network
  float vF = 1.0 - smoothstep(0.0, 0.30 * sF * wv, eF);
  float vC = 1.0 - smoothstep(0.0, 0.22 * sC * wv, eC);
  float veins = mix(vC, max(vF, vC), young);

  float margin = 1.0 - smoothstep(0.0, 0.05 + 0.06 * young, sup - th);   // closed rim at the front
  float solid = max(1.0 - sheet, margin * young);
  float opac = inside * max(solid, veins);
  float film = inside * 0.18;                          // thin film stretched across the holes
  // inside the thick body the coarse lace shows as raised veins under the surface
  float inner = vC * smoothstep(0.25, 0.6, d) * 0.75;
  float h = inside * (hBase + sheet * (0.8 * veins + 0.5 * margin) + inner * 0.7);
  float tk = clamp(0.62 * thick + 0.12 * sheet * veins + 0.3 * inner, 0.0, 1.0);
  return vec3(h, max(opac, film), tk);
}

// oat flake: a pale, fibrous, irregular flake that turns yellow under the slime
vec4 oat(vec2 uv, float v) {
  vec2 p = uv * uSim;
  float edge = v + (vnoise(p * 0.9) - 0.5) * 0.35 + (vnoise(p * 2.6) - 0.5) * 0.12;
  float aa = fwidth(edge) + 1e-4;
  float cov = smoothstep(0.2 - aa, 0.2 + aa, edge);
  float a = hash(floor(p / 9.0)) * 6.283;
  vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
  float fib = vnoise(q * vec2(0.5, 3.2)) * 0.6 + vnoise(q * vec2(1.2, 7.0)) * 0.4;
  vec3 c = mix(vec3(0.78, 0.70, 0.54), vec3(0.95, 0.90, 0.78), fib);
  c *= 0.8 + 0.3 * smoothstep(0.2, 0.7, v);            // flakes are thicker in the middle
  return vec4(c, cov);
}

vec3 photoMode(vec2 uv) {
  // ground: black velvet (dark field) or grey agar lit from above
  vec2 q = uv - 0.5;
  gGround = uAgar == 1
    ? vec3(0.50, 0.50, 0.45) * (1.08 - 0.35 * dot(q, q)) + (vnoise(uv * uSim * 0.08) - 0.5) * 0.025
    : vec3(0.018, 0.02, 0.02);
  vec3 col = glossMode(uv, false);
  vec4 B = bicubic(uBlur, uv);

  // food as oat flakes
  float v = (B.g - 0.5) * 2.0;
  if (v > 0.05) { vec4 o = oat(uv, v); col = mix(col, o.rgb, o.a); }

  // age and flow: from the old body towards the young front
  float wa = textureLod(uAge, uv, 2.5).r, dw = textureLod(uBlur, uv, 2.0).r;
  float young = clamp((dw - wa) / max(dw, 0.04) * 1.6, 0.0, 1.0);
  vec2 ea = 3.0 / uSim;
  vec2 g = vec2(textureLod(uAge, uv + vec2(ea.x, 0.0), 2.5).r - textureLod(uAge, uv - vec2(ea.x, 0.0), 2.5).r,
                textureLod(uAge, uv + vec2(0.0, ea.y), 2.5).r - textureLod(uAge, uv - vec2(0.0, ea.y), 2.5).r);
  vec2 gd = vec2(textureLod(uBlur, uv + vec2(ea.x, 0.0), 3.0).r - textureLod(uBlur, uv - vec2(ea.x, 0.0), 3.0).r,
                 textureLod(uBlur, uv + vec2(0.0, ea.y), 3.0).r - textureLod(uBlur, uv - vec2(0.0, ea.y), 3.0).r);
  g = length(g) > 1e-4 ? g : gd;
  vec2 f = length(g) > 1e-5 ? normalize(g) : vec2(1.0, 0.0);

  vec3 S = photoBody(uv, f, young);
  // main veins (tube network, agents' trail), averaged over 3×3 cells: the thickest, most orange parts
  float tb = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = uv + vec2(i, j) / uSim;
    tb += bilin(uTube, o) * min(1.0, uTubeVis) + (1.0 - exp(-bilin(uTrail, o) * 0.012)) * uAgentVis * 0.7;
  }
  float mainV = smoothstep(0.1, 0.6, tb / 9.0);
  float walls = 1.0 - smoothstep(0.3, 0.5, B.b);
  float op = S.y * walls;
  // glow of the body on the ground (light scattered in the agar)
  col += vec3(0.95, 0.75, 0.15) * smoothstep(0.0, 0.35, textureLod(uBlur, uv, 3.0).r) * (uAgar == 1 ? 0.03 : 0.07);
  if (op <= 0.0) return col;

  // normal from the height one canvas pixel away (heights are in cells)
  vec2 px = 1.0 / (uSim * max(1.0, uPx));
  float hx = photoBody(uv + vec2(px.x, 0.0), f, young).x, hy = photoBody(uv + vec2(0.0, px.y), f, young).x;
  vec3 n = normalize(vec3(-vec2(hx - S.x, hy - S.x) * max(1.0, uPx) * 0.55, 1.0));
  vec3 Ln = normalize(L), H = normalize(Ln + vec3(0.0, 0.0, 1.0));

  // colour by thickness: pale lime film, lemon, egg yolk, orange in the thickest veins
  float tk = clamp(S.z + 0.55 * mainV, 0.0, 1.0);
  vec3 lime = vec3(0.80, 0.86, 0.34), lemon = vec3(0.98, 0.84, 0.14), yolk = vec3(0.97, 0.62, 0.07), orange = vec3(0.86, 0.40, 0.04);
  vec3 alb = mix(lime, lemon, smoothstep(0.0, 0.35, tk));
  alb = mix(alb, yolk, smoothstep(0.35, 0.75, tk));
  alb = mix(alb, orange, smoothstep(0.75, 1.0, tk));
  alb *= 0.92 + 0.12 * vnoise(uv * uSim * 1.7 + vec2(uTime * 0.2, -uTime * 0.12));  // streaming granules

  float dif = clamp((dot(n, Ln) + 0.4) / 1.4, 0.0, 1.0);
  float nh = max(dot(n, H), 0.0);
  float spec = pow(nh, 240.0) * 1.4 + pow(nh, 40.0) * 0.12;
  float fres = 0.03 + 0.97 * pow(1.0 - n.z, 5.0);
  vec3 body = alb * (0.35 + 0.75 * dif);
  // the thin film scatters the side light (dark field: it glows) and lets the agar show through
  body += lime * (1.0 - tk) * (uAgar == 1 ? 0.08 : 0.2);
  float seeThrough = (1.0 - smoothstep(0.05, 0.5, tk)) * (uAgar == 1 ? 0.55 : 0.2);
  body = mix(body, col * mix(vec3(1.0), alb, 0.8) * 1.1, seeThrough);
  body += (spec + envRefl(n) * fres * 0.6) * vec3(1.0, 0.98, 0.9) * smoothstep(0.05, 0.4, tk);
  return mix(col, body, op);
}

// ---------------------------------------------------------------- schema
// a line drawing in ink on paper, like a schematic figure: halftone body with an ink outline,
// tubes as ink lines (width follows conductivity), scent field as contour lines, hatched walls
vec3 schemaMode(vec2 uv) {
  vec2 sp = gl_FragCoord.xy / uDpr;            // CSS pixels: patterns keep their size on any screen
  vec4 B = texture(uBlur, uv);                 // r slime · g food(+)/poison(-) · b wall · a repellent
  vec3 col = cPaper;

  // bitter agar: a pale tint with a fine dot screen
  {
    vec2 bt = texture(uBitter, uv).rg;
    float dots = step(length(fract(sp / 5.0) - 0.5), 0.2);
    col = mix(col, mix(cPaper, cQuinine, 0.25 + 0.45 * dots), bt.r * 0.8);
    col = mix(col, mix(cPaper, cCaffeine, 0.25 + 0.45 * dots), bt.g * 0.8);
  }
  // the matte film of slime left behind: a light grey tone
  float mu = texture(uMucus, uv).r;
  col = mix(col, mix(cPaper, cInk, 0.13), smoothstep(0.05, 0.6, mu));

  // scent field: contour lines, one per doubling of the concentration
  if (uField > 0.5) {
    float v = bilin(uChem, uv) * uFieldRef, a = abs(v);
    if (a > 0.003) {
      float L = log2(a), w = fwidth(L);
      float d = abs(fract(L + 0.5) - 0.5);
      float line = (1.0 - smoothstep(0.5 * w, 1.5 * w, d)) * (1.0 - smoothstep(0.25, 0.5, w));
      col = mix(col, v > 0.0 ? vec3(0.42, 0.53, 0.68) : cRepel, line * 0.5);
    }
  }

  // repellent (light): pale fill, dashed outline
  {
    float r = B.a, aa = fwidth(r) + 1e-4;
    col = mix(col, mix(cPaper, cRepel, 0.16), smoothstep(0.3 - aa, 0.3 + aa, r));
    float edge = 1.0 - smoothstep(0.0, 1.5 * aa, abs(r - 0.3));
    float dash = step(0.5, fract((sp.x + sp.y) / 9.0));
    col = mix(col, cRepel, edge * dash);
  }

  // slime body: halftone dots whose size follows the density, ink outline at the surface
  float sd = B.r, saa = fwidth(sd) + 1e-4;
  float body = smoothstep(TH - saa, TH + saa, sd);
  if (body > 0.0) {
    float dens = clamp((sd - TH) / 0.5, 0.0, 1.0);
    vec2 f = fract(sp / 3.0) - 0.5;
    float rad = 0.12 + 0.36 * sqrt(dens);
    float dotm = 1.0 - smoothstep(rad - 0.12, rad + 0.12, length(f));
    col = mix(col, mix(cPaper, cInk, 0.75), dotm * body);
  }
  col = mix(col, cInk, 1.0 - smoothstep(0.0, 1.4 * saa, abs(sd - TH)));

  // tubes: ink lines; thicker tubes cover more cells and so draw wider.
  // The tube field lives on a lattice: average over 3×3 cells so a tube draws as one line.
  float tb = 0.0;
  vec2 e1 = 1.0 / uSim;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) tb += bilin(uTube, uv + vec2(i, j) * e1);
  tb *= min(1.0, uTubeVis) / 9.0;
  float taa = fwidth(tb) + 1e-4;
  col = mix(col, mix(cInk, cSignal, smoothstep(0.1, 0.5, signalAt(uv))), smoothstep(0.35 - taa, 0.35 + taa, tb));

  // walls: diagonal hatching inside an ink outline
  {
    float wb = B.b, aa = fwidth(wb) + 1e-4;
    float cov = smoothstep(0.38 - aa, 0.38 + aa, wb);
    float hx = abs(fract((sp.x + sp.y) / 6.0) - 0.5);
    col = mix(col, mix(cPaper, cInk, (1.0 - smoothstep(0.14, 0.24, hx)) * 0.85), cov);
    col = mix(col, cInk, 1.0 - smoothstep(0.0, 1.5 * aa, abs(wb - 0.38)));
  }

  // food: ink disc · poison: red outline with a pale fill
  {
    float v = (B.g - 0.5) * 2.0, aa = fwidth(v) + 1e-4;
    col = mix(col, cInk, smoothstep(0.22 - aa, 0.22 + aa, v));
    col = mix(col, mix(cPaper, cPoison, 0.2), smoothstep(0.22 - aa, 0.22 + aa, -v));
    col = mix(col, cPoison, 1.0 - smoothstep(0.0, 1.5 * aa, abs(-v - 0.22)));
  }
  return col;
}

void main() {
  gGround = cGround;
  vec3 c = uMode == 0 ? pixelMode(vUv) : uMode == 1 ? bodyMode(vUv) : uMode == 2 ? glossMode(vUv, true)
         : uMode == 3 ? schemaMode(vUv) : photoMode(vUv);
  c = sporangia(c, vUv);
  if ((uDark == 1 && uMode != 3) || uMode == 4) {
    // dark-field photograph: darker corners, fine static grain
    vec2 q = vUv - 0.5;
    c *= 1.0 - (uMode == 4 ? 0.42 : 0.32) * smoothstep(0.2, 0.75, length(q * vec2(1.0, uSim.y / uSim.x)) );
    c += (hash(floor(gl_FragCoord.xy / uDpr)) - 0.5) * (uMode == 4 ? 0.035 : 0.03);
  }
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const MODES = { pixel: 0, body: 1, gloss: 2, schema: 3, photo: 4 };

  class Renderer {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL2 wird von diesem Browser nicht unterstützt.');
      this.gl = gl; this.canvas = canvas;
      this.createResources();
      // a GPU reset (driver update, sleep, too many tabs) loses all GL state: rebuild it
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      canvas.addEventListener('webglcontextrestored', () => {
        this.lost = false; this.tex = null; this.fbA = null;
        this.createResources();
        if (this.sim) this.setSim(this.sim);
      });
      this.mode = 'pixel';
      this.views = { pixel: 'pixel', body: 'body', gloss: 'gloss', photo: 'photo' };  // view → shader, set by the theme
      this.darkfield = false;  // theme: dark-field finish of the dark views
      this.agar = false;       // photo view: grey agar instead of black velvet
      this.showField = true;
      this.sim = null;
      this.t0 = performance.now();
      this.readColors();
    }

    createResources() {
      const gl = this.gl;
      this.floatRT = !!gl.getExtension('EXT_color_buffer_float');
      this.vao = gl.createVertexArray();
      this.pSource = this.program(FS_SOURCE);
      this.pBlur = this.program(FS_BLUR);
      this.pComp = this.program(FS_COMPOSITE);
      this.pAge = this.program(FS_AGE);
    }

    program(fs) {
      const gl = this.gl;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    }

    // colours come from the active theme's CSS variables; a theme may leave out the ones it never uses
    readColors() {
      const col = (name, fallback) => { const v = css(name); return hex(/^#[0-9a-f]{6}$/i.test(v) ? v : fallback); };
      this.c = {
        cSlime: col('--slime', '#c8f26a'), cFood: col('--food', '#f2eee3'), cPoison: col('--poison', '#ff5c5c'),
        cRepel: col('--repel', '#6aa6d8'), cWall: col('--wall', '#2c3036'), cWallEdge: col('--wall-edge', '#474e57'),
        cGround: col('--ground', '#000000'), cPaper: col('--paper', '#ffffff'), cInk: col('--ink', '#1b1b1b'),
        cSpore: col('--spore', '#2b2320'),
        cQuinine: col('--quinine', '#9d86d8'), cCaffeine: col('--caffeine', '#b98a5e'), cSignal: col('--signal', '#fff1a8'),
      };
      this.cSclerotium = col('--sclerotium', '#b5682c');
    }

    texture(internal, format, type, w, h, filter, mip) {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
      return t;
    }

    setSim(sim) {
      const gl = this.gl, W = sim.W, H = sim.H;
      if (this.tex) for (const t of Object.values(this.tex)) gl.deleteTexture(t);
      if (this.fbA) { gl.deleteFramebuffer(this.fbA); gl.deleteFramebuffer(this.fbB); }
      this.sim = sim;
      const rt = this.floatRT ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE];
      this.tex = {
        occ: this.texture(gl.R8, gl.RED, gl.UNSIGNED_BYTE, W, H, gl.NEAREST),
        trail: this.texture(gl.R32F, gl.RED, gl.FLOAT, W, H, gl.NEAREST),
        chem: this.texture(gl.R32F, gl.RED, gl.FLOAT, W, H, gl.NEAREST),
        type: this.texture(gl.R8, gl.RED, gl.UNSIGNED_BYTE, W, H, gl.NEAREST),
        food: this.texture(gl.R32F, gl.RED, gl.FLOAT, W, H, gl.NEAREST),
        tube: this.texture(gl.R32F, gl.RED, gl.FLOAT, W, H, gl.NEAREST),
        mucus: this.texture(gl.R8, gl.RED, gl.UNSIGNED_BYTE, W, H, gl.LINEAR),
        foodP: this.texture(gl.R8, gl.RED, gl.UNSIGNED_BYTE, W, H, gl.NEAREST),
        spore: this.texture(gl.R8, gl.RED, gl.UNSIGNED_BYTE, W, H, gl.LINEAR),
        bitter: this.texture(gl.RG8, gl.RG, gl.UNSIGNED_BYTE, W, H, gl.LINEAR),
        sig: this.texture(gl.R8, gl.RED, gl.UNSIGNED_BYTE, W, H, gl.LINEAR),
        a: this.texture(rt[0], gl.RGBA, rt[1], W, H, gl.LINEAR, true),
        b: this.texture(rt[0], gl.RGBA, rt[1], W, H, gl.LINEAR),
        // photo view: age of the body, ping-pong; the one last written is this.ageCur
        ageA: this.texture(rt[0], gl.RGBA, rt[1], W, H, gl.LINEAR, true),
        ageB: this.texture(rt[0], gl.RGBA, rt[1], W, H, gl.LINEAR, true),
      };
      gl.bindTexture(gl.TEXTURE_2D, this.tex.a);
      gl.generateMipmap(gl.TEXTURE_2D);
      const fb = (t) => {
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return f;
      };
      if (this.fbAgeA) { gl.deleteFramebuffer(this.fbAgeA); gl.deleteFramebuffer(this.fbAgeB); }
      this.fbA = fb(this.tex.a); this.fbB = fb(this.tex.b);
      this.fbAgeA = fb(this.tex.ageA); this.fbAgeB = fb(this.tex.ageB);
      this.ageCur = 0; this.ageT = -1;  // ageT: sim step the age was last advanced to
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.uploaded = -1; // sim.version last uploaded
      this.mucusUploaded = -1; this.foodPUploaded = -1; this.sporeUploaded = -1; this.bitterUploaded = -1; this.sigLive = true;
      this.blurred = -1;  // sim.version last blurred
    }

    resize(cssW, cssH) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(cssW * dpr);
      this.canvas.height = Math.round(cssH * dpr);
    }

    upload(tex, format, type, data) {
      const gl = this.gl, s = this.sim;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.W, s.H, format, type, data);
    }

    pass(prog, fb, w, h) {
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog.p);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    bind(prog, name, unit, tex) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(prog.u[name], unit);
    }

    // which layers make up "slime": agents and/or the tube network
    // the contraction wave runs in simulated time: a 90 s cycle is a fraction of a second
    // at full speed. Fade it out when it would flicker (phase jumps of more than ~1/6 cycle).
    waveUniforms(P) {
      const gl = this.gl, s = this.sim, w = s.tubes && s.tubes.wave;
      if (!w || !w.on || s.model !== 'plasmodium' || s.stage !== 'plasmodium') { gl.uniform1f(P.u.uWaveAmp, 0); return; }
      const ph = s.pulsePhase;   // advances faster when warm, slower when cold (Sim.activity)
      const now = performance.now();
      if (this.wavePrev !== undefined && now > this.waveT) {
        const rate = Math.abs(ph - this.wavePrev) / ((now - this.waveT) / 16.7);   // rad per 60 Hz frame
        this.waveRate = this.waveRate === undefined ? rate : this.waveRate * 0.9 + rate * 0.1;
      }
      this.wavePrev = ph; this.waveT = now;
      const r = this.waveRate || 0;
      const amp = r < 0.6 ? 1 : r > 1.6 ? 0.15 : 1 - (r - 0.6) * 0.85;
      gl.uniform4f(P.u.uWave, w.ox, w.oy, w.ax * w.kw, w.ay * w.kw);
      gl.uniform1f(P.u.uWavePh, ph);
      gl.uniform1f(P.u.uWaveAmp, amp);
    }

    visibility(P) {
      const m = this.sim.model;
      this.gl.uniform1f(P.u.uAgentVis, m === 'tubes' ? 0 : 1);
      this.gl.uniform1f(P.u.uTubeVis, m === 'tubes' ? 1.1 : this.sim.coupled ? 0.7 : 0);
    }

    draw() {
      if (this.lost) return;
      const gl = this.gl, s = this.sim, W = s.W, H = s.H, T = this.tex;
      const mode = MODES[this.views[this.mode]];
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.bindVertexArray(this.vao);
      // upload only when the simulation changed since the last frame
      if (s.version !== this.uploaded) {
        this.upload(T.occ, gl.RED, gl.UNSIGNED_BYTE, s.occ);
        this.upload(T.trail, gl.RED, gl.FLOAT, s.trail);
        this.upload(T.chem, gl.RED, gl.FLOAT, s.chem);
        this.upload(T.type, gl.RED, gl.UNSIGNED_BYTE, s.type);
        this.upload(T.food, gl.RED, gl.FLOAT, s.food);
        if (s.mapVersion !== this.foodPUploaded) {   // protein shares change only with the map
          const f8 = this.foodP8 && this.foodP8.length === s.foodP.length ? this.foodP8 : (this.foodP8 = new Uint8Array(s.foodP.length));
          for (let i = 0; i < f8.length; i++) f8[i] = s.foodP[i] * 255;
          this.upload(T.foodP, gl.RED, gl.UNSIGNED_BYTE, f8);
          this.foodPUploaded = s.mapVersion;
        }
        this.upload(T.tube, gl.RED, gl.FLOAT, s.tube);
        const tsig = s.tubes && s.model === 'plasmodium' && (s.tubes.sigAny || s.tubes.sigShown);
        if (tsig || this.sigLive) {   // the signal changes with every tube update
          const n = s.tubeSig.length, g8 = this.sig8 && this.sig8.length === n ? this.sig8 : (this.sig8 = new Uint8Array(n));
          const ts = s.tubeSig;
          if (tsig) for (let i = 0; i < n; i++) g8[i] = ts[i] * 255; else g8.fill(0);
          this.upload(T.sig, gl.RED, gl.UNSIGNED_BYTE, g8);
          this.sigLive = tsig;
        }
        if (s.bitter && s.bitterVersion !== this.bitterUploaded) {
          const n = s.bitter[0].length, b8 = this.bitter8 && this.bitter8.length === 2 * n ? this.bitter8 : (this.bitter8 = new Uint8Array(2 * n));
          const q = s.bitter[0], c = s.bitter[1];
          for (let i = 0; i < n; i++) { b8[2 * i] = q[i] * 255; b8[2 * i + 1] = c[i] * 255; }
          this.upload(T.bitter, gl.RG, gl.UNSIGNED_BYTE, b8);
          this.bitterUploaded = s.bitterVersion;
        }
        if (s.spore && s.sporeVersion !== this.sporeUploaded) {
          this.upload(T.spore, gl.RED, gl.UNSIGNED_BYTE, s.spore);
          this.sporeUploaded = s.sporeVersion;
        }
        // the slime film changes slowly: refresh it every few steps, or when it was edited
        if (s.mucusVersion !== this.mucusUploaded || (s.model === 'plasmodium' && (s.t & 3) === 0)) {
          const m8 = this.mucus8 && this.mucus8.length === s.mucus.length ? this.mucus8 : (this.mucus8 = new Uint8Array(s.mucus.length));
          const mu = s.mucus;
          for (let i = 0; i < mu.length; i++) m8[i] = mu[i] * 255;
          this.upload(T.mucus, gl.RED, gl.UNSIGNED_BYTE, m8);
          this.mucusUploaded = s.mucusVersion;
        }
        this.uploaded = s.version;
      }

      // the blurred layers only change with the simulation
      const key = s.version + s.model;
      const mips = mode === 2 || mode === 4;
      if (mode !== 0 && (this.blurred !== key || (mips && !this.blurMips))) {
        this.blurred = key; this.blurMips = mips;
        let P = this.pSource;
        gl.useProgram(P.p);
        this.bind(P, 'uOcc', 0, T.occ); this.bind(P, 'uTrail', 1, T.trail); this.bind(P, 'uType', 2, T.type); this.bind(P, 'uFood', 5, T.food);
        this.bind(P, 'uTube', 6, T.tube); this.visibility(P);
        this.pass(P, this.fbA, W, H);
        P = this.pBlur;
        gl.useProgram(P.p);
        this.bind(P, 'uSrc', 0, T.a); gl.uniform2i(P.u.uDir, 1, 0);
        this.pass(P, this.fbB, W, H);
        this.bind(P, 'uSrc', 0, T.b); gl.uniform2i(P.u.uDir, 0, 1);
        this.pass(P, this.fbA, W, H);
        if (mips) { gl.bindTexture(gl.TEXTURE_2D, T.a); gl.generateMipmap(gl.TEXTURE_2D); }
      }
      if (mode === 4) this.advanceAge();

      const P = this.pComp;
      gl.useProgram(P.p);
      this.bind(P, 'uOcc', 0, T.occ); this.bind(P, 'uTrail', 1, T.trail); this.bind(P, 'uType', 2, T.type); this.bind(P, 'uFood', 5, T.food);
      this.bind(P, 'uChem', 3, T.chem); this.bind(P, 'uBlur', 4, T.a); this.bind(P, 'uTube', 6, T.tube);
      this.bind(P, 'uMucus', 7, T.mucus); this.bind(P, 'uFoodP', 8, T.foodP); this.bind(P, 'uSpore', 9, T.spore); this.bind(P, 'uBitter', 10, T.bitter); this.bind(P, 'uSig', 11, T.sig);
      this.bind(P, 'uAge', 12, this.ageCur ? T.ageB : T.ageA);
      this.visibility(P);
      gl.uniform2f(P.u.uSim, W, H);
      gl.uniform1i(P.u.uMode, mode);
      gl.uniform1i(P.u.uDark, this.darkfield ? 1 : 0);
      gl.uniform1f(P.u.uDpr, Math.max(1, this.canvas.width / Math.max(1, this.canvas.clientWidth)));
      gl.uniform1f(P.u.uField, this.showField ? 1 : 0);
      if (P.u.uPx) gl.uniform1f(P.u.uPx, this.canvas.width / W);
      if (P.u.uAgar) gl.uniform1i(P.u.uAgar, this.agar ? 1 : 0);
      gl.uniform1f(P.u.uFieldRef, 1 / (s.p.foodEmit * 6));
      gl.uniform1f(P.u.uTime, (performance.now() - this.t0) / 1000);
      this.waveUniforms(P);
      for (const k in this.c) if (P.u[k]) gl.uniform3fv(P.u[k], this.c[k]);
      // a sclerotium is a hard, orange-brown crust: the body colour turns over about an hour
      if (s.model === 'plasmodium' && s.stage === 'sclerotium') {
        const m = 0.85 * s.stageMix, a = this.c.cSlime, b = this.cSclerotium;
        gl.uniform3fv(P.u.cSlime, a.map((v, i) => v + (b[i] - v) * m));
      }
      this.pass(P, null, this.canvas.width, this.canvas.height);
    }

    // photo view: let the age follow the body density, time constant about 150 steps. After a reset,
    // or when the view is opened late, the age starts from the present body (no front yet), except at
    // the very start of a run, where the whole inoculum is young.
    advanceAge() {
      const gl = this.gl, s = this.sim, T = this.tex, W = s.W, H = s.H;
      if (s.t === this.ageT) return;
      const fresh = this.ageT < 0 || s.t < this.ageT || s.t - this.ageT > 400;
      const k = fresh ? (s.t < 30 ? 0 : 1) : 1 - Math.exp(-(s.t - this.ageT) / 150);
      const P = this.pAge;
      gl.useProgram(P.p);
      this.bind(P, 'uBlur', 0, T.a);
      this.bind(P, 'uPrev', 1, this.ageCur ? T.ageB : T.ageA);
      gl.uniform1f(P.u.uK, k);
      if (fresh && k === 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.ageCur ? this.fbAgeA : this.fbAgeB); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      else this.pass(P, this.ageCur ? this.fbAgeA : this.fbAgeB, W, H);
      this.ageCur ^= 1;
      gl.bindTexture(gl.TEXTURE_2D, this.ageCur ? T.ageB : T.ageA);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.ageT = s.t;
    }
  }

  global.Renderer = Renderer;
})(window);
