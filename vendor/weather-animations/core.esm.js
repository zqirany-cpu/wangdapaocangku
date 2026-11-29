var ct = Object.defineProperty;
var mt = (t, n, e) => n in t ? ct(t, n, { enumerable: !0, configurable: !0, writable: !0, value: e }) : t[n] = e;
var S = (t, n, e) => mt(t, typeof n != "symbol" ? n + "" : n, e);
const rt = [
  "clear",
  "cloudy",
  "rain",
  "snow",
  "storm",
  "fog",
  "wind",
  "hail",
  "drizzle",
  "overcast",
  "mist",
  "haze",
  "smog",
  "smoke",
  "dust",
  "sleet",
  "showers",
  "freezing-rain",
  "flurries",
  "blizzard"
], yt = ["none", "sunrise", "sunset", "moonrise", "moonset"], pt = [
  "new",
  "waxing-crescent",
  "first-quarter",
  "waxing-gibbous",
  "full",
  "waning-gibbous",
  "last-quarter",
  "waning-crescent"
];
function N(t, n) {
  return t === "none" ? !0 : t === "sunrise" || t === "sunset" ? (n.condition === "clear" || n.condition === "wind" || n.condition === "cloudy" && n.intensity !== "heavy" || n.condition === "haze" && n.intensity !== "heavy") && n.time === "day" : (n.condition === "clear" || n.condition === "wind" || n.condition === "cloudy" && n.intensity !== "heavy") && n.time === "night";
}
function Jn(t) {
  return t.condition !== "cloudy" && t.condition !== "fog" && t.condition !== "overcast" && t.condition !== "mist" && t.condition !== "haze" && t.condition !== "smog" && t.condition !== "smoke" && t.condition !== "dust";
}
function bt(t) {
  const n = rt.includes(t.condition) ? t.condition : "clear", e = pt.includes(t.moonPhase) ? t.moonPhase : "full", i = t.intensity ?? "medium", o = t.time ?? "day", r = yt.includes(t.celestialEvent) ? t.celestialEvent : "none", l = N(r, { condition: n, intensity: i, time: o }) ? r : "none", d = t.celestialProgress ?? 0.5, h = Math.min(1, Math.max(0, Number.isFinite(d) ? d : 0.5));
  return {
    condition: n,
    intensity: i,
    time: o,
    transitionMs: t.transitionMs ?? 1200,
    fidelity: t.fidelity ?? "subtle",
    moonPhase: e,
    celestialEvent: l,
    celestialProgress: h
  };
}
function ft(t) {
  return t === "light" || t === "medium" || t === "heavy";
}
function k(t, n = "medium") {
  return ft(t) ? t : typeof t != "number" || !Number.isFinite(t) ? n : t <= 0.33 ? "light" : t <= 0.66 ? "medium" : "heavy";
}
function R(t) {
  return t < 35 ? "light" : t < 85 ? "medium" : "heavy";
}
function vt(t) {
  return t < 20 ? "light" : t < 45 ? "medium" : "heavy";
}
function St(t) {
  return t ? rt.includes(t) ? t : t === "thunderstorm" ? "storm" : t === "partly-cloudy" || t === "mostly-cloudy" ? "cloudy" : null : null;
}
function H(t) {
  return t === "partly-cloudy" ? "light" : t === "mostly-cloudy" ? "medium" : null;
}
function gt(t) {
  return t === void 0 || t === "clear" ? null : t === "fog" ? { condition: "fog", intensity: "medium" } : t === "mist" ? { condition: "mist", intensity: "medium" } : t === "haze" ? { condition: "haze", intensity: "medium" } : t === "smog" ? { condition: "smog", intensity: "medium" } : t === "smoke" ? { condition: "smoke", intensity: "medium" } : t === "dust" ? { condition: "dust", intensity: "medium" } : typeof t != "number" || !Number.isFinite(t) ? null : t < 1e3 ? { condition: "fog", intensity: "heavy" } : t < 3e3 ? { condition: "fog", intensity: "medium" } : t < 6e3 ? { condition: "mist", intensity: "medium" } : t < 1e4 ? { condition: "haze", intensity: "light" } : null;
}
function Un(t) {
  if (t.thunderstorm)
    return {
      condition: "storm",
      intensity: k(t.precipitationIntensity),
      ...t.time ? { time: t.time } : {}
    };
  if (t.precipitationType && t.precipitationType !== "none") {
    const o = ["rain", "drizzle", "snow", "sleet", "hail", "freezing-rain"].includes(t.precipitationType) ? t.precipitationType : null;
    if (o)
      return {
        condition: o,
        intensity: k(t.precipitationIntensity),
        ...t.time ? { time: t.time } : {}
      };
  }
  const n = gt(t.visibility);
  if (n)
    return {
      condition: n.condition,
      intensity: n.intensity,
      ...t.time ? { time: t.time } : {}
    };
  if (typeof t.cloudCover == "number" && Number.isFinite(t.cloudCover)) {
    const i = Math.max(0, Math.min(100, t.cloudCover));
    if (i >= 90)
      return { condition: "overcast", intensity: "heavy", ...t.time ? { time: t.time } : {} };
    if (i >= 15)
      return { condition: "cloudy", intensity: R(i), ...t.time ? { time: t.time } : {} };
  }
  const e = St(t.phenomenon);
  return e && e !== "clear" && e !== "cloudy" ? {
    condition: e,
    intensity: H(t.phenomenon) ?? k(t.precipitationIntensity),
    ...t.time ? { time: t.time } : {}
  } : typeof t.windSpeed == "number" && Number.isFinite(t.windSpeed) && t.windSpeed >= 12 ? {
    condition: "wind",
    intensity: vt(t.windSpeed),
    ...t.time ? { time: t.time } : {}
  } : e ? {
    condition: e,
    intensity: H(t.phenomenon) ?? (typeof t.cloudCover == "number" ? R(t.cloudCover) : k(t.precipitationIntensity)),
    ...t.time ? { time: t.time } : {}
  } : {
    condition: "clear",
    intensity: typeof t.cloudCover == "number" ? R(Math.max(0, Math.min(100, t.cloudCover))) : "medium",
    ...t.time ? { time: t.time } : {}
  };
}
function C(t, n, e) {
  const i = Math.max(0, Math.min(1, e));
  return t + (n - t) * i;
}
function X(t, n, e) {
  return Math.max(n, Math.min(e, t));
}
function zt(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function u(t) {
  const n = t.replace("#", "");
  return {
    r: parseInt(n.substring(0, 2), 16),
    g: parseInt(n.substring(2, 4), 16),
    b: parseInt(n.substring(4, 6), 16)
  };
}
function K(t, n, e) {
  return {
    r: Math.round(C(t.r, n.r, e)),
    g: Math.round(C(t.g, n.g, e)),
    b: Math.round(C(t.b, n.b, e))
  };
}
function E(t) {
  return `rgb(${t.r},${t.g},${t.b})`;
}
const Pt = {
  "clear:day": { top: u("#1a6b9e"), bottom: u("#87ceeb") },
  "clear:night": { top: u("#0a0a2e"), bottom: u("#1a1a4e") },
  "cloudy:day": { top: u("#6b7a8d"), bottom: u("#b0bec5") },
  "cloudy:night": { top: u("#1c2331"), bottom: u("#2d3a4a") },
  "rain:day": { top: u("#3d5166"), bottom: u("#607d8b") },
  "rain:night": { top: u("#1a202c"), bottom: u("#2d3748") },
  "snow:day": { top: u("#b0bec5"), bottom: u("#e8eef4") },
  "snow:night": { top: u("#1a1a3a"), bottom: u("#2d2d50") },
  "storm:day": { top: u("#1a1a2e"), bottom: u("#16213e") },
  "storm:night": { top: u("#0a0a0f"), bottom: u("#11111b") },
  "fog:day": { top: u("#c8cdd2"), bottom: u("#e8eaed") },
  "fog:night": { top: u("#374151"), bottom: u("#4b5563") },
  "wind:day": { top: u("#3f6f98"), bottom: u("#a7c9df") },
  "wind:night": { top: u("#223b5c"), bottom: u("#2a4778") },
  "hail:day": { top: u("#2f3b3a"), bottom: u("#4a5a55") },
  "hail:night": { top: u("#141c1b"), bottom: u("#212e2b") },
  "drizzle:day": { top: u("#718394"), bottom: u("#b7c6cf") },
  "drizzle:night": { top: u("#202936"), bottom: u("#354455") },
  "overcast:day": { top: u("#5f6b76"), bottom: u("#9ea9b1") },
  "overcast:night": { top: u("#1b222c"), bottom: u("#303946") },
  "mist:day": { top: u("#b8c4ca"), bottom: u("#e1e6e8") },
  "mist:night": { top: u("#303a46"), bottom: u("#4a5560") },
  "haze:day": { top: u("#b7a98d"), bottom: u("#e7d5b5") },
  "haze:night": { top: u("#323041"), bottom: u("#50495c") },
  "smog:day": { top: u("#9e967d"), bottom: u("#d2c6a5") },
  "smog:night": { top: u("#2f2d31"), bottom: u("#4f493f") },
  "smoke:day": { top: u("#82776b"), bottom: u("#b9aa99") },
  "smoke:night": { top: u("#29282c"), bottom: u("#46403f") },
  "sleet:day": { top: u("#778690"), bottom: u("#c4d0d6") },
  "sleet:night": { top: u("#202832"), bottom: u("#3a4652") },
  "showers:day": { top: u("#5f7588"), bottom: u("#a9bbc7") },
  "showers:night": { top: u("#1f2a38"), bottom: u("#34465a") },
  "freezing-rain:day": { top: u("#6f8491"), bottom: u("#c9d8dc") },
  "freezing-rain:night": { top: u("#1d2832"), bottom: u("#3a4b56") },
  "flurries:day": { top: u("#a9bdc9"), bottom: u("#e4edf1") },
  "flurries:night": { top: u("#222b44"), bottom: u("#3b4664") },
  "blizzard:day": { top: u("#8799a5"), bottom: u("#d6e1e6") },
  "blizzard:night": { top: u("#161d2a"), bottom: u("#313a4a") },
  "dust:day": { top: u("#b28f62"), bottom: u("#dec18e") },
  "dust:night": { top: u("#3b3028"), bottom: u("#5b4937") }
};
function B(t) {
  return Pt[`${t.condition}:${t.time}`];
}
function J(t, n) {
  return {
    r: Math.round(C(t.r, 255, n)),
    g: Math.round(C(t.g, 255, n)),
    b: Math.round(C(t.b, 255, n))
  };
}
function Mt(t, n, e = 0) {
  const i = B(n), o = e > 0 ? J(i.top, e * 0.4) : i.top, r = e > 0 ? J(i.bottom, e * 0.4) : i.bottom;
  t.style.background = `linear-gradient(to bottom, ${E(o)}, ${E(r)})`;
}
function Ct(t, n, e, i) {
  const o = B(n), r = B(e), l = E(K(o.top, r.top, i)), d = E(K(o.bottom, r.bottom, i));
  t.style.background = `linear-gradient(to bottom, ${l}, ${d})`;
}
let wt = Math.random;
function s() {
  return wt();
}
const $ = [6e-3, 0.022, 0.06], kt = { 0: 4, 1: 5, 2: 6 }, At = { light: 0.55, medium: 1, heavy: 1.5 }, It = { light: 0.75, medium: 1, heavy: 1.2 }, Et = { light: 0.65, medium: 1, heavy: 1.35 };
function F(t, n) {
  return t.condition === "storm" ? t.time === "night" ? `rgba(26,26,42,${n})` : `rgba(42,42,58,${n})` : t.condition === "hail" ? t.time === "night" ? `rgba(40,52,50,${n})` : `rgba(70,86,82,${n})` : t.condition === "blizzard" ? t.time === "night" ? `rgba(64,72,86,${n})` : `rgba(170,184,192,${n})` : t.condition === "sleet" || t.condition === "freezing-rain" ? t.time === "night" ? `rgba(62,78,88,${n})` : `rgba(126,140,148,${n})` : t.condition === "flurries" ? t.time === "night" ? `rgba(70,82,110,${n})` : `rgba(205,216,224,${n})` : t.condition === "rain" || t.condition === "drizzle" || t.condition === "showers" ? t.time === "night" ? `rgba(58,74,90,${n})` : `rgba(106,122,138,${n})` : t.condition === "overcast" ? t.time === "night" ? `rgba(52,62,74,${n})` : `rgba(178,186,194,${n})` : t.time === "night" ? `rgba(58,74,106,${n})` : `rgba(208,216,224,${n})`;
}
function A(t, n) {
  const e = t.condition === "storm" ? 0.9 : t.condition === "hail" ? 0.85 : t.condition === "blizzard" ? 0.9 : t.condition === "sleet" ? 0.78 : t.condition === "freezing-rain" ? 0.8 : t.condition === "rain" ? 0.75 : t.condition === "showers" ? 0.68 : t.condition === "drizzle" ? 0.58 : t.condition === "flurries" ? 0.48 : t.condition === "overcast" ? 0.94 : t.condition === "wind" ? 0.58 : t.condition === "cloudy" ? 0.7 : 0.5;
  return Math.min(0.95, e * (1 - n * 0.12) * It[t.intensity]);
}
function Tt(t) {
  return t !== "clear" && t !== "fog" && t !== "mist" && t !== "haze" && t !== "smog" && t !== "smoke" && t !== "dust";
}
function I(t, n, e) {
  const i = t / 2, o = n / 2, r = i / o, l = Math.max(4, Math.min(9, Math.round(2 + r * 1.8))), d = e ? 2.4 : 1.8, h = d / Math.max(1, l - 1), c = [];
  for (let m = 0; m < l; m++) {
    const a = l === 1 ? 0.5 : m / (l - 1), f = (a - 0.5) * d + (s() * 2 - 1) * h * 0.15, v = 1 - Math.abs(a - 0.5) * 2, P = Math.min(1.1, 0.62 + v * (e ? 0.18 : 0.42) + (s() * 0.3 - 0.15)), z = 1 - P + s() * 0.08 + (s() * 0.2 - 0.1);
    c.push({ dx: f, dy: z, r: P });
  }
  if (!e && l >= 5) {
    const m = s() < 0.5 ? 1 : 2;
    for (let a = 0; a < m; a++) {
      const f = (0.3 + s() * 0.4 - 0.5) * d * 0.8, v = Math.min(1.15, 0.85 + s() * 0.2), g = 1 - v + 0.05 + s() * 0.1;
      c.push({ dx: f, dy: g, r: v, alpha: 0.45 });
    }
  }
  return c;
}
function st(t, n, e) {
  if (!Tt(t.condition)) return [];
  const i = [], o = At[t.intensity];
  if (t.condition === "storm" || t.condition === "blizzard") {
    const r = [2, 2, 3];
    for (const l of [0, 1, 2]) {
      const d = Math.max(1, Math.round(r[l] * o)), h = 1 + l * 0.4;
      for (let c = 0; c < d; c++) {
        const m = n * (t.condition === "blizzard" ? 0.24 + s() * 0.16 : 0.18 + s() * 0.14) * h, a = e * (t.condition === "blizzard" ? 0.18 + s() * 0.12 : 0.3 + s() * 0.2) * h;
        i.push({
          x: c / d * n * 1.3 - n * 0.15,
          y: e * (l * 0.07 + s() * 0.05) - a * 0.15,
          width: m,
          height: a,
          alpha: A(t, l),
          speed: $[l] * n * (t.condition === "blizzard" ? 1.7 : 1),
          layer: l,
          lobes: I(m, a, !1)
        });
      }
    }
    return i;
  }
  if (t.condition === "wind") {
    const r = t.intensity === "light" ? 3 : t.intensity === "medium" ? 5 : 6, l = [0, 1, 2, 1, 2, 0];
    for (let d = 0; d < r; d++) {
      const h = l[d], c = 1 + h * 0.28, m = n * (0.2 + s() * 0.16) * c, a = e * (0.1 + s() * 0.06) * c;
      i.push({
        x: d / r * n * 1.35 - n * 0.18 + (s() - 0.5) * n * 0.1,
        y: e * (0.06 + h * 0.16 + s() * 0.07),
        width: m,
        height: a,
        alpha: A(t, h),
        speed: n * (0.025 + h * 0.012 + s() * 0.02) * Et[t.intensity],
        layer: h,
        lobes: I(m, a, s() < 0.45)
      });
    }
    return i;
  }
  if (t.condition === "overcast") {
    const r = [7, 8, 9];
    for (const l of [0, 1, 2]) {
      const d = Math.max(4, Math.round(r[l] * o)), h = 1 + l * 0.25;
      for (let c = 0; c < d; c++) {
        const m = n * (0.32 + s() * 0.18) * h, a = e * (0.11 + s() * 0.07) * h;
        i.push({
          x: c / d * n * 1.35 - n * 0.2 + (s() - 0.5) * n * 0.08,
          y: e * (0.02 + l * 0.13 + s() * 0.06),
          width: m,
          height: a,
          alpha: A(t, l),
          speed: $[l] * n * 0.75,
          layer: l,
          lobes: I(m, a, !0)
        });
      }
    }
    return i;
  }
  for (const r of [0, 1, 2]) {
    const l = kt[r], d = Math.max(2, Math.round(l * o));
    for (let h = 0; h < d; h++) {
      const c = 1 + r * 0.35, m = n * (0.22 + s() * 0.18) * c, a = e * (0.12 + s() * 0.08) * c;
      i.push({
        x: h / d * n * 1.4 - n * 0.2,
        y: e * (0.04 + r * 0.18 + s() * 0.08),
        width: m,
        height: a,
        alpha: A(t, r),
        speed: $[r] * n,
        layer: r,
        lobes: I(m, a, s() < 0.35)
      });
    }
  }
  return i;
}
function U(t, n, e) {
  for (const i of t) {
    i.x += i.speed * n;
    const o = at(i);
    i.x + o.minX > e && (i.x = -o.maxX);
  }
}
function at(t) {
  const n = t.width / 2, e = t.height / 2;
  if (t.lobes.length === 0)
    return { minX: -n, maxX: n, minY: -e, maxY: e };
  let i = 1 / 0, o = -1 / 0, r = 1 / 0, l = -1 / 0;
  for (const d of t.lobes) {
    const h = d.dx * n, c = d.dy * e, m = d.r * e;
    i = Math.min(i, h - m), o = Math.max(o, h + m), r = Math.min(r, c - m), l = Math.max(l, c + m);
  }
  return { minX: i, maxX: o, minY: r, maxY: l };
}
function Rt(t) {
  const n = at(t), e = Math.max(2, t.height * 0.5 * 0.12), i = e * 4 + 2;
  return {
    width: Math.ceil(n.maxX - n.minX + i * 2),
    height: Math.ceil(n.maxY - n.minY + i * 2),
    centerX: i - n.minX,
    centerY: i - n.minY,
    blurRadius: e
  };
}
function $t(t, n) {
  const e = t.width / 2, i = t.height / 2, o = Rt(t), r = o.blurRadius, l = o.width, d = o.height, h = new OffscreenCanvas(l, d), c = h.getContext("2d"), m = o.centerX, a = o.centerY;
  if (t.spriteCx = m, t.spriteCy = a, t.lobes.length === 0) {
    c.filter = `blur(${r}px)`, c.translate(m, a), c.scale(e / i, 1);
    const p = c.createRadialGradient(0, 0, 0, 0, 0, i);
    return p.addColorStop(0, F(n, 1)), p.addColorStop(0.4, F(n, 0.6)), p.addColorStop(1, "rgba(0,0,0,0)"), c.fillStyle = p, c.beginPath(), c.arc(0, 0, i, 0, Math.PI * 2), c.fill(), h;
  }
  const b = new OffscreenCanvas(l, d), f = b.getContext("2d");
  f.fillStyle = F(n, 1);
  for (const p of t.lobes) {
    const w = m + p.dx * e, T = a + p.dy * i;
    f.beginPath(), f.arc(w, T, p.r * i, 0, Math.PI * 2), f.fill();
  }
  c.filter = `blur(${r}px)`, c.drawImage(b, 0, 0), c.filter = "none", c.globalCompositeOperation = "source-atop";
  const v = n.time === "day", g = n.condition === "rain" || n.condition === "drizzle" || n.condition === "showers" || n.condition === "freezing-rain" || n.condition === "storm" || n.condition === "hail" || n.condition === "sleet" || n.condition === "blizzard" || n.condition === "overcast", P = v ? "rgba(255,244,214,0.22)" : "rgba(190,205,235,0.10)", z = g ? "rgba(0,0,0,0.35)" : v ? "rgba(0,0,0,0.16)" : "rgba(0,0,0,0.28)", M = c.createLinearGradient(0, a - i * 1.1, 0, a + i * 1.1);
  return M.addColorStop(0, P), M.addColorStop(0.5, "rgba(255,255,255,0)"), M.addColorStop(1, z), c.fillStyle = M, c.fillRect(0, 0, l, d), c.globalCompositeOperation = "source-over", h;
}
function O(t, n, e, i) {
  if (n.length !== 0) {
    t.save();
    for (const o of n) {
      const r = `${e.condition}:${e.time}`;
      (!o.sprite || o.spriteKey !== r) && (o.sprite = $t(o, e), o.spriteKey = r), t.globalAlpha = i * o.alpha, t.drawImage(o.sprite, o.x - (o.spriteCx ?? 0), o.y - (o.spriteCy ?? 0));
    }
    t.restore();
  }
}
function Ft(t, n, e, i, o) {
  return n + e * Math.sin(t * i + o);
}
const Ot = { x: 0.75, y: 0.18 }, Lt = 0.5, W = 0.68, _t = 0.32, lt = 0.5, Z = { y: W - lt };
function D(t, n) {
  if (t === "none") return Ot;
  const e = Math.min(1, Math.max(0, n)), o = t === "sunrise" || t === "moonrise" ? e * 0.5 : 0.5 + e * 0.5, r = Math.PI - Math.PI * o;
  return {
    x: Number((Lt + Math.cos(r) * _t).toFixed(4)),
    y: Number((W - Math.sin(r) * lt).toFixed(4))
  };
}
function dt(t) {
  return Math.max(0, Math.min(1, (t.y - Z.y) / (W - Z.y)));
}
const j = {
  light: 0.45,
  medium: 0.22,
  heavy: 0
}, Q = {
  light: 0.35,
  medium: 0.18,
  heavy: 0
};
function Bt(t) {
  return t.celestialEvent !== "none" ? N(t.celestialEvent, t) ? t.condition === "cloudy" ? j[t.intensity] : t.condition === "haze" ? Q[t.intensity] : 1 : 0 : t.condition === "cloudy" ? j[t.intensity] : t.condition === "haze" ? t.time === "day" ? Q[t.intensity] : 0 : t.time === "day" && (t.condition === "clear" || t.condition === "wind") || t.time === "night" && t.condition === "clear" ? 1 : 0;
}
function ut() {
  return { lightningFlash: 0, lightningTimer: 2e3, boltPoints: null, time: 0, fogPlumes: null, fogPlumeKey: null, preflicker: 0, boltBranches: null };
}
function Yt(t) {
  return t.intensity === "light" ? 2 : t.intensity === "heavy" ? 5 : 3;
}
function Nt(t) {
  return t.intensity === "light" ? 0.14 : t.intensity === "heavy" ? 0.13 : 0.18;
}
function Xt(t) {
  return t.intensity === "light" ? 3 : t.intensity === "heavy" ? 6 : 4;
}
function x(t) {
  return t.intensity === "light" ? 0.16 : t.intensity === "heavy" ? 0.12 : 0.14;
}
function Wt(t) {
  return t.intensity === "light" ? 3 : t.intensity === "heavy" ? 5 : 4;
}
function Dt(t) {
  return t.intensity === "light" ? 0.15 : t.intensity === "heavy" ? 0.125 : 0.14;
}
function Gt(t) {
  return t.intensity === "light" ? 3 : t.intensity === "heavy" ? 6 : 4;
}
function qt(t) {
  return t.intensity === "light" ? 3 : t.intensity === "heavy" ? 7 : 5;
}
function Vt(t) {
  return t.intensity === "light" ? 1 : t.intensity === "heavy" ? 3 : 2;
}
function Ht(t) {
  return t.intensity === "light" ? 0 : t.intensity === "heavy" ? 4e-3 : 2e-3;
}
function Kt(t) {
  const n = Ht(t);
  return t.condition === "haze" ? 8e-3 + n + s() * 0.018 : t.condition === "smog" ? 0.012 + n + s() * 0.024 : t.condition === "smoke" ? 0.014 + n + s() * 0.028 : t.condition === "dust" ? 0.022 + n + s() * 0.032 : t.condition === "mist" ? 6e-3 + n * 0.5 + s() * 0.012 : 8e-3 + n * 0.5 + s() * 0.014;
}
function Jt(t) {
  const n = t.intensity === "light" ? 0.8 : t.intensity === "heavy" ? 1.25 : 1;
  return t.condition === "haze" ? (8 + s() * 8) * n : t.condition === "smog" ? (10 + s() * 10) * n : t.condition === "smoke" ? (12 + s() * 12) * n : t.condition === "dust" ? (14 + s() * 14) * n : (3 + s() * 5) * n;
}
function Ut(t) {
  return t.condition === "dust" ? 0.22 + s() * 0.2 : t.condition === "smoke" ? 0.18 + s() * 0.17 : t.condition === "smog" ? 0.14 + s() * 0.16 : t.condition === "haze" ? 0.1 + s() * 0.12 : 0.08 + s() * 0.1;
}
function Zt(t) {
  return t.condition === "fog" ? 4 + s() * 6 : t.condition === "mist" ? 2 + s() * 4 : t.condition === "smog" ? 6 + s() * 13 : t.condition === "smoke" ? 7 + s() * 16 : t.condition === "dust" ? 9 + s() * 16 : 5 + s() * 10;
}
function tt(t, n, e) {
  if (t.time += e, n.condition === "storm") {
    if (t.lightningTimer -= e * 1e3, t.lightningTimer <= 0 && t.preflicker <= 0 && t.lightningFlash <= 0 && (t.preflicker = 1), t.preflicker > 0 && (t.preflicker = Math.max(0, t.preflicker - e * 12), t.preflicker <= 0)) {
      t.lightningFlash = 1;
      const i = n.intensity === "heavy" ? 1500 : n.intensity === "medium" ? 2500 : 4e3;
      t.lightningTimer = i + s() * i;
      const o = xt();
      t.boltPoints = o, t.boltBranches = tn(o);
    }
    t.lightningFlash = Math.max(0, t.lightningFlash - e * 3.5), t.lightningFlash <= 0 && (t.boltPoints = null, t.boltBranches = null);
  } else
    t.lightningFlash = 0, t.lightningTimer = 2e3, t.boltPoints = null, t.preflicker = 0, t.boltBranches = null;
  if (n.condition === "fog" || n.condition === "mist" || n.condition === "haze" || n.condition === "smog" || n.condition === "smoke" || n.condition === "dust") {
    const i = `${n.condition}:${n.intensity}`;
    if (!t.fogPlumes || t.fogPlumeKey !== i) {
      const o = n.condition === "fog" ? qt(n) : n.condition === "mist" ? Vt(n) : n.condition === "smog" ? Wt(n) : n.condition === "smoke" ? Xt(n) : n.condition === "dust" ? Gt(n) : Yt(n), r = n.condition === "haze" ? 0.25 : n.condition === "mist" ? 0.14 : n.condition === "smog" ? 0.2 : n.condition === "smoke" ? 0.22 : n.condition === "dust" ? 0.18 : 0.42, l = n.condition === "haze" ? Nt(n) : n.condition === "mist" ? n.intensity === "heavy" ? 0.16 : 0.18 : n.condition === "smog" ? Dt(n) : n.condition === "smoke" || n.condition === "dust" ? x(n) : n.intensity === "heavy" ? 0.075 : 0.085;
      t.fogPlumes = Array.from({ length: o }, (d, h) => ({
        baseX: s(),
        baseY: r + h * l + s() * (n.condition === "fog" ? 0.04 : 0.06),
        speed: Kt(n),
        bobAmp: Zt(n),
        bobFreq: 0.15 + s() * 0.15,
        phase: s() * Math.PI * 2,
        swayAmp: Jt(n),
        swayFreq: Ut(n),
        swayPhase: s() * Math.PI * 2
      })), t.fogPlumeKey = i;
    }
    for (const o of t.fogPlumes)
      o.baseX += o.speed * e, o.baseX > 1.3 && (o.baseX -= 1.6);
  } else
    t.fogPlumes = null, t.fogPlumeKey = null;
}
function L(t, n, e, i, o, r) {
  t.save(), t.globalAlpha = i, Qt(t, n, i, o, r), (n.condition === "fog" || n.condition === "mist" || n.condition === "haze" || n.condition === "smog" || n.condition === "smoke" || n.condition === "dust") && an(t, n, e, o, r);
  const l = Math.max(e.lightningFlash, e.preflicker * 0.4);
  if (l > 0 && (t.globalAlpha = i * l * 0.45, t.fillStyle = "rgba(200,220,255,1)", t.fillRect(0, 0, o, r), e.boltPoints && e.lightningFlash > 0 && (nt(t, e.boltPoints, i * e.lightningFlash, o, r), e.boltBranches)))
    for (const d of e.boltBranches)
      nt(t, d, i * e.lightningFlash * 0.7, o, r);
  if (n.fidelity === "rich" && e.lightningFlash > 0 && n.condition === "storm") {
    t.save(), t.globalCompositeOperation = "lighter", t.globalAlpha = i * e.lightningFlash * 0.5;
    const d = t.createLinearGradient(0, 0, 0, r * 0.5);
    d.addColorStop(0, "rgba(150,180,255,0.6)"), d.addColorStop(1, "rgba(150,180,255,0)"), t.fillStyle = d, t.fillRect(0, 0, o, r * 0.5), t.restore();
  }
  t.restore();
}
function _(t, n, e, i, o, r) {
  const l = Bt(n);
  l <= 0 || (t.save(), t.globalAlpha = i * l, G(n.celestialEvent) || n.celestialEvent === "none" && n.time === "day" ? nn(t, n, e, o, r) : en(t, n, o, r), t.restore());
}
function G(t) {
  return t === "sunrise" || t === "sunset";
}
function jt(t) {
  return t === "moonrise" || t === "moonset";
}
function Qt(t, n, e, i, o) {
  if (n.celestialEvent === "none" || !N(n.celestialEvent, n)) return;
  const r = D(n.celestialEvent, n.celestialProgress), l = dt(r);
  if (t.save(), G(n.celestialEvent)) {
    t.globalAlpha = e * (0.35 + l * 0.25);
    const d = t.createLinearGradient(0, 0, 0, o);
    d.addColorStop(0, "rgba(70,95,155,0.10)"), d.addColorStop(0.58, "rgba(255,132,92,0.14)"), d.addColorStop(1, "rgba(255,190,92,0.42)"), t.fillStyle = d, t.fillRect(0, 0, i, o), t.globalAlpha = e * (0.2 + l * 0.28);
    const h = i * r.x, c = o * r.y, m = Math.max(i, o) * (0.38 + l * 0.16), a = t.createRadialGradient(h, c, 0, h, c, m);
    a.addColorStop(0, "rgba(255,190,90,0.5)"), a.addColorStop(0.45, "rgba(255,150,90,0.22)"), a.addColorStop(1, "rgba(255,120,80,0)"), t.fillStyle = a, t.fillRect(0, 0, i, o);
  } else if (jt(n.celestialEvent)) {
    t.globalAlpha = e * (0.18 + l * 0.14);
    const d = t.createLinearGradient(0, 0, 0, o);
    d.addColorStop(0, "rgba(50,70,130,0)"), d.addColorStop(0.65, "rgba(95,120,170,0.08)"), d.addColorStop(1, "rgba(120,145,190,0.24)"), t.fillStyle = d, t.fillRect(0, 0, i, o), t.globalAlpha = e * (0.15 + l * 0.12);
    const h = t.createRadialGradient(i * r.x, o * 0.92, 0, i * r.x, o * 0.92, i * 0.4);
    h.addColorStop(0, "rgba(150,175,220,0.35)"), h.addColorStop(1, "rgba(150,175,220,0)"), t.fillStyle = h, t.fillRect(0, 0, i, o);
  }
  t.restore();
}
function xt() {
  const t = 0.2 + s() * 0.6, n = [[t, 0.08]];
  let e = t;
  for (let i = 1; i <= 8; i++)
    e += (s() - 0.5) * 0.13, e = Math.max(0.05, Math.min(0.95, e)), n.push([e, 0.08 + 0.52 * i / 8]);
  return n;
}
function tn(t) {
  const n = [], e = 1 + Math.floor(s() * 2);
  for (let i = 0; i < e; i++) {
    const o = 2 + Math.floor(s() * (t.length - 3)), [r, l] = t[o];
    let d = r, h = l;
    const c = [[d, h]], m = s() < 0.5 ? -1 : 1;
    for (let a = 0; a < 3; a++)
      d = Math.max(0.02, Math.min(0.98, d + m * (0.04 + s() * 0.05))), h = Math.min(0.95, h + 0.06 + s() * 0.05), c.push([d, h]);
    n.push(c);
  }
  return n;
}
function nt(t, n, e, i, o) {
  t.save(), t.globalAlpha = e, t.lineCap = "round", t.lineJoin = "round";
  const r = () => {
    t.beginPath(), t.moveTo(n[0][0] * i, n[0][1] * o);
    for (let l = 1; l < n.length; l++)
      t.lineTo(n[l][0] * i, n[l][1] * o);
  };
  r(), t.strokeStyle = "rgba(140,180,255,0.5)", t.lineWidth = 10, t.shadowColor = "#90b8ff", t.shadowBlur = 30, t.stroke(), r(), t.strokeStyle = "rgba(200,220,255,0.85)", t.lineWidth = 3.5, t.shadowBlur = 12, t.stroke(), r(), t.strokeStyle = "#ffffff", t.lineWidth = 1.5, t.shadowBlur = 0, t.stroke(), t.restore();
}
function nn(t, n, e, i, o) {
  const r = D(n.celestialEvent, n.celestialProgress), l = i * r.x, d = o * r.y, c = G(n.celestialEvent) ? dt(r) : 0, m = Math.min(i, o) * (0.08 + c * 0.02), a = t.createRadialGradient(l, d, m * 0.4, l, d, m * (4 + c * 2));
  a.addColorStop(0, `rgba(255,220,150,${0.45 + c * 0.2})`), a.addColorStop(0.5, `rgba(255,170,110,${0.12 + c * 0.12})`), a.addColorStop(1, "rgba(255,240,180,0)");
  const b = m * (4 + c * 2);
  if (t.fillStyle = a, t.fillRect(l - b, d - b, b * 2, b * 2), n.fidelity === "rich") {
    t.save(), t.translate(l, d), t.rotate(e.time * 0.05), t.globalAlpha = 0.12, t.strokeStyle = "rgba(255,245,200,1)", t.lineWidth = 2;
    for (let v = 0; v < 12; v++) {
      const g = v / 12 * Math.PI * 2;
      t.beginPath(), t.moveTo(Math.cos(g) * m * 1.3, Math.sin(g) * m * 1.3), t.lineTo(Math.cos(g) * m * 2.6, Math.sin(g) * m * 2.6), t.stroke();
    }
    t.restore();
  }
  const f = t.createRadialGradient(l, d, 0, l, d, m);
  f.addColorStop(0, "#fffde7"), f.addColorStop(1, "#ffe082"), t.fillStyle = f, t.beginPath(), t.arc(l, d, m, 0, Math.PI * 2), t.fill();
}
function en(t, n, e, i) {
  const o = D(n.celestialEvent, n.celestialProgress), r = e * o.x, l = i * o.y, d = Math.min(e, i) * 0.06, h = n.moonPhase, c = h === "new";
  if (!c) {
    const v = t.createRadialGradient(r, l, d, r, l, d * 2.6);
    v.addColorStop(0, "rgba(220,230,245,0.22)"), v.addColorStop(1, "rgba(220,230,245,0)"), t.fillStyle = v, t.beginPath(), t.arc(r, l, d * 2.6, 0, Math.PI * 2), t.fill();
  }
  const m = t.createRadialGradient(r - d * 0.15, l - d * 0.2, 0, r, l, d);
  if (m.addColorStop(0, c ? "rgba(155,165,185,0.18)" : "rgba(70,76,92,0.55)"), m.addColorStop(1, c ? "rgba(100,110,130,0.13)" : "rgba(38,44,58,0.6)"), t.fillStyle = m, t.beginPath(), t.arc(r, l, d, 0, Math.PI * 2), t.fill(), c) {
    t.strokeStyle = "rgba(190,200,220,0.14)", t.lineWidth = Math.max(1, d * 0.035), t.beginPath(), t.arc(r, l, d, 0, Math.PI * 2), t.stroke();
    return;
  }
  t.save(), on(t, r, l, d, h), t.clip();
  const a = t.createRadialGradient(r - d * 0.2, l - d * 0.2, 0, r, l, d);
  a.addColorStop(0, "#fffde7"), a.addColorStop(0.6, "#fff8e1"), a.addColorStop(1, "#ffecb3"), t.fillStyle = a, t.beginPath(), t.arc(r, l, d, 0, Math.PI * 2), t.fill();
  const b = h === "waxing-crescent" || h === "waning-crescent" ? 0.18 : 0.35;
  t.fillStyle = `rgba(180,185,200,${b})`;
  const f = [[-0.3, -0.2, 0.18], [0.25, 0.1, 0.13], [0.05, 0.35, 0.1]];
  for (const [v, g, P] of f)
    t.beginPath(), t.arc(r + v * d, l + g * d, P * d, 0, Math.PI * 2), t.fill();
  t.restore();
}
function on(t, n, e, i, o) {
  const r = rn(o);
  if (t.beginPath(), r.kind === "full") {
    t.arc(n, e, i, 0, Math.PI * 2);
    return;
  }
  const l = r.side;
  if (t.moveTo(n, e - i), t.arc(n, e, i, -Math.PI / 2, Math.PI / 2, l < 0), r.kind === "quarter")
    t.lineTo(n, e - i);
  else {
    const d = r.kind === "crescent" ? 0.62 : -0.42, h = n + l * i * d;
    t.bezierCurveTo(h, e + i * 0.7, h, e - i * 0.7, n, e - i);
  }
  t.closePath();
}
function rn(t) {
  switch (t) {
    case "waxing-crescent":
      return { kind: "crescent", side: 1 };
    case "first-quarter":
      return { kind: "quarter", side: 1 };
    case "waxing-gibbous":
      return { kind: "gibbous", side: 1 };
    case "waning-gibbous":
      return { kind: "gibbous", side: -1 };
    case "last-quarter":
      return { kind: "quarter", side: -1 };
    case "waning-crescent":
      return { kind: "crescent", side: -1 };
    case "full":
    case "new":
      return { kind: "full" };
  }
}
function sn(t, n) {
  const e = Math.ceil(t * 2), i = new OffscreenCanvas(e, e), o = i.getContext("2d"), r = n.time === "night", l = n.condition === "haze" ? r ? "118,106,120" : "218,198,158" : n.condition === "smog" ? r ? "84,78,66" : "190,178,132" : n.condition === "smoke" ? r ? "70,66,66" : "126,112,98" : n.condition === "dust" ? r ? "112,86,58" : "214,166,94" : n.condition === "mist" ? r ? "112,124,136" : "225,232,235" : r ? "90,100,112" : "205,210,216", d = n.intensity === "light" ? { center: 0.11, mid: 0.045 } : n.intensity === "heavy" ? { center: 0.34, mid: 0.16 } : { center: 0.22, mid: 0.1 }, h = n.intensity === "light" ? { center: 0.16, mid: 0.07 } : n.intensity === "heavy" ? { center: 0.42, mid: 0.2 } : { center: 0.28, mid: 0.13 }, c = n.intensity === "light" ? { center: 0.14, mid: 0.06 } : n.intensity === "heavy" ? { center: 0.38, mid: 0.18 } : { center: 0.25, mid: 0.12 }, m = n.intensity === "light" ? { center: 0.13, mid: 0.06 } : n.intensity === "heavy" ? { center: 0.38, mid: 0.18 } : { center: 0.24, mid: 0.11 }, a = n.condition === "fog" ? 0.5 : n.condition === "mist" ? 0.16 : n.condition === "smog" ? c.center : n.condition === "smoke" ? h.center : n.condition === "dust" ? m.center : d.center, b = n.condition === "fog" ? 0.22 : n.condition === "mist" ? 0.065 : n.condition === "smog" ? c.mid : n.condition === "smoke" ? h.mid : n.condition === "dust" ? m.mid : d.mid, f = o.createRadialGradient(t, t, 0, t, t, t);
  return f.addColorStop(0, `rgba(${l},${a})`), f.addColorStop(0.5, `rgba(${l},${b})`), f.addColorStop(1, `rgba(${l},0)`), o.fillStyle = f, o.beginPath(), o.arc(t, t, t, 0, Math.PI * 2), o.fill(), i;
}
function an(t, n, e, i, o) {
  if (!e.fogPlumes) return;
  const r = n.intensity === "light" ? 0.36 : n.intensity === "heavy" ? 0.58 : 0.46, l = n.intensity === "light" ? 0.28 : n.intensity === "heavy" ? 0.72 : 0.5, d = n.intensity === "light" ? 0.4 : n.intensity === "heavy" ? 0.6 : 0.5, h = n.intensity === "light" ? 0.32 : n.intensity === "heavy" ? 0.78 : 0.54, c = n.intensity === "light" ? 0.44 : n.intensity === "heavy" ? 0.64 : 0.52, m = n.intensity === "light" ? 0.36 : n.intensity === "heavy" ? 0.82 : 0.58, a = n.intensity === "light" ? 0.42 : n.intensity === "heavy" ? 0.66 : 0.54, b = n.intensity === "light" ? 0.32 : n.intensity === "heavy" ? 0.76 : 0.54, f = n.intensity === "light" ? 0.42 : n.intensity === "heavy" ? 0.56 : 0.48, v = n.intensity === "light" ? 0.82 : n.intensity === "heavy" ? 1 : 0.96, g = n.intensity === "light" ? 0.22 : n.intensity === "heavy" ? 0.3 : 0.26, P = n.intensity === "light" ? 0.24 : n.intensity === "heavy" ? 0.4 : 0.32, z = i * (n.condition === "fog" ? f : n.condition === "mist" ? g : n.condition === "smog" ? d : n.condition === "smoke" ? c : n.condition === "dust" ? a : r), M = n.condition === "fog" ? v : n.condition === "mist" ? P : n.condition === "smog" ? h : n.condition === "smoke" ? m : n.condition === "dust" ? b : l;
  t.save(), t.globalAlpha *= M;
  for (const p of e.fogPlumes) {
    const w = `${n.condition}:${n.time}:${n.intensity}`;
    (!p.sprite || p.spriteR !== z || p.spriteKey !== w) && (p.sprite = sn(z, n), p.spriteR = z, p.spriteKey = w);
    const T = Math.sin(e.time * p.swayFreq + p.swayPhase) * p.swayAmp, q = p.baseX * i - z + T, V = Ft(e.time, p.baseY * o, p.bobAmp, p.bobFreq, p.phase) - z;
    t.drawImage(p.sprite, q, V), p.baseX * i - z > i - z * 2 && t.drawImage(p.sprite, q - i - z * 2, V);
  }
  t.restore();
}
class ln {
  constructor(n) {
    S(this, "particles");
    S(this, "cursor", 0);
    this.particles = Array.from({ length: n }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      alpha: 0,
      size: 1,
      length: 1,
      phase: 0,
      depth: 0.5,
      bounces: 0,
      kind: "primary",
      active: !1
    }));
  }
  spawn() {
    const n = this.cursor;
    do {
      const e = this.particles[this.cursor];
      if (this.cursor = (this.cursor + 1) % this.particles.length, !e.active)
        return e.active = !0, e;
    } while (this.cursor !== n);
    return null;
  }
  reset() {
    for (const n of this.particles) n.active = !1;
    this.cursor = 0;
  }
}
const dn = { light: 0.3, medium: 0.65, heavy: 1 };
function et(t) {
  return dn[t.intensity];
}
const un = { subtle: 1, rich: 1.8 };
function hn(t) {
  return un[t.fidelity];
}
function y(t, n, e) {
  return n + (e - n) * t;
}
const Y = 0.15;
function cn(t) {
  return t !== "light";
}
function mn(t, n, e) {
  return n * X(t / e, 0, 1);
}
function yn(t, n) {
  return 1 - X(t / n, 0, 1);
}
function pn(t, n, e, i) {
  return n + e * Math.sin(t * i);
}
function bn(t, n) {
  return -t * n;
}
function fn(t, n, e, i) {
  return n >= e || Math.abs(t) < i;
}
function vn(t, n) {
  if (t === "light")
    return { enabled: !1, maxBounces: 0, damping: 0, minVelocity: 0, lateralJitter: 0 };
  const e = t === "medium" ? { maxBounces: 1, damping: 0.32, minVelocity: 90, lateralJitter: 35 } : { maxBounces: 2, damping: 0.42, minVelocity: 80, lateralJitter: 60 };
  return {
    enabled: !0,
    maxBounces: e.maxBounces + (n ? 1 : 0),
    damping: e.damping,
    minVelocity: e.minVelocity,
    lateralJitter: e.lateralJitter + (n ? 30 : 0)
  };
}
const Sn = {
  light: 0.7,
  medium: 1,
  heavy: 1.35
};
function gn(t) {
  return Sn[t];
}
function zn(t) {
  const n = Math.max(0, Math.sin(t * 1.7) + Math.sin(t * 4.1) * 0.25);
  return 0.18 + n * n * 1.15;
}
const Pn = 900;
class ht {
  constructor() {
    S(this, "pool");
    S(this, "spawnAccum", 0);
    S(this, "time", 0);
    S(this, "config", null);
    S(this, "width", 0);
    S(this, "height", 0);
    this.pool = new ln(Pn);
  }
  init(n, e, i) {
    if (this.config = n, this.width = e, this.height = i, this.pool.reset(), this.spawnAccum = 0, this.time = 0, n.condition === "clear" && n.time === "night") {
      const o = Math.floor(120 * et(n));
      for (let r = 0; r < o; r++) Yn(this.pool, e, i);
    }
  }
  update(n) {
    if (!this.config) return;
    this.time += n;
    const e = this.config, i = et(e) * hn(e), o = this.width, r = this.height, l = e.fidelity === "rich", d = pn(this.time, -20, 12, 0.4);
    for (const a of this.pool.particles)
      if (a.active) {
        if (a.x += a.vx * n, a.y += a.vy * n, a.phase += n, a.kind === "splash") {
          a.phase >= Y && (a.active = !1);
          continue;
        }
        if (a.kind === "droplet") {
          a.vy += 500 * n, a.alpha -= n * 4, (a.alpha <= 0 || a.y > r + 10) && (a.active = !1);
          continue;
        }
        if (a.kind === "leaf" && (a.phase += n * 6), (e.condition === "snow" || e.condition === "sleet" && a.length === 0) && (a.vx = Math.sin(a.phase * 0.8) * 18), e.condition === "flurries" && (a.vx = Math.sin(a.phase * 0.9 + a.depth * 3) * 26 + d * y(a.depth, 0.35, 0.65)), e.condition === "blizzard" && (a.vx = (-135 + Math.sin(a.phase * 1.4 + a.depth * 4) * 22) * y(a.depth, 0.65, 1)), (e.condition === "rain" || e.condition === "drizzle" || e.condition === "showers" || e.condition === "freezing-rain" || e.condition === "sleet" && a.length > 0) && (a.vx = d * y(a.depth, 0.6, 1)), e.condition === "clear" && e.time === "night" && (a.alpha = 0.5 + 0.5 * Math.sin(a.phase * 2.5 + a.size)), e.condition === "wind" && a.kind === "primary") {
          (a.y > r + 30 || a.y < -30 || a.x < -a.length || a.x > o + 20) && (a.active = !1);
          continue;
        }
        if ((e.condition === "rain" || e.condition === "storm" || e.condition === "showers") && a.kind === "primary" && a.y > r && cn(e.intensity)) {
          const b = l ? 0.3 : 0.6;
          a.depth > b && (wn(this.pool, a.x, r, l, e.intensity), l && kn(this.pool, a.x, r, 2 + Math.floor(s() * 3))), a.active = !1;
          continue;
        }
        if (e.condition === "hail" && a.bounces > 0 && (a.vy += 980 * n), e.condition === "hail" && a.kind === "primary" && a.y > r) {
          const b = vn(e.intensity, l);
          b.enabled && !fn(a.vy, a.bounces, b.maxBounces, b.minVelocity) ? (a.y = r, a.vy = bn(a.vy, b.damping), a.vx += (s() - 0.5) * b.lateralJitter, a.size *= 0.8, a.bounces += 1) : a.active = !1;
          continue;
        }
        (a.y > r + 20 || a.x < -20 || a.x > o + 20 || a.y < -20) && (a.active = !1);
      }
    const h = {
      rain: 120 * i,
      drizzle: 54 * i,
      showers: 132 * i * zn(this.time),
      "freezing-rain": 100 * i,
      "storm-rain": 280 * i,
      snow: 30 * i,
      flurries: 13 * i,
      blizzard: 150 * i,
      sleet: 120 * i,
      wind: 36 * i,
      hail: 90 * i
    }, c = e.condition === "storm" ? "storm-rain" : e.condition, m = h[c];
    if (m)
      for (this.spawnAccum += m * n; this.spawnAccum >= 1; )
        this.spawnAccum -= 1, e.condition === "rain" ? An(this.pool, o) : e.condition === "drizzle" ? In(this.pool, o) : e.condition === "showers" ? Tn(this.pool, o) : e.condition === "freezing-rain" ? Rn(this.pool, o) : e.condition === "storm" ? En(this.pool, o) : e.condition === "snow" ? $n(this.pool, o) : e.condition === "flurries" ? Fn(this.pool, o) : e.condition === "blizzard" ? On(this.pool, o) : e.condition === "sleet" ? Ln(this.pool, o) : e.condition === "wind" ? Nn(this.pool, o, r, l, e.intensity) : e.condition === "hail" && Xn(this.pool, o);
  }
  draw(n, e, i) {
    const o = i ?? this.config;
    if (o) {
      n.save();
      for (const r of this.pool.particles)
        r.active && Mn(n, r, o, e);
      n.restore();
    }
  }
}
function Mn(t, n, e, i) {
  if (n.kind === "droplet") {
    t.globalAlpha = i * n.alpha, t.fillStyle = "rgba(180,205,225,1)", t.beginPath(), t.arc(n.x, n.y, n.size, 0, Math.PI * 2), t.fill();
    return;
  }
  if (n.kind === "splash") {
    const o = mn(n.phase, n.size, Y), r = yn(n.phase, Y), l = e.intensity === "heavy";
    t.globalAlpha = i * r * (l ? 0.9 : 0.75), t.strokeStyle = "rgba(180,205,225,1)", t.lineWidth = l ? 2 : 1.5, t.beginPath(), t.ellipse(n.x, n.y, o, o * 0.35, 0, 0, Math.PI * 2), t.stroke();
    return;
  }
  if (n.kind === "leaf") {
    t.save(), t.globalAlpha = i * n.alpha, t.translate(n.x, n.y), t.rotate(n.phase), t.fillStyle = "rgba(150,170,90,1)", t.beginPath(), t.ellipse(0, 0, n.size, n.size * 0.5, 0, 0, Math.PI * 2), t.fill(), t.restore();
    return;
  }
  if (t.globalAlpha = i * n.alpha, e.condition === "rain" || e.condition === "storm" || e.condition === "drizzle" || e.condition === "showers" || e.condition === "freezing-rain" || e.condition === "sleet" && n.length > 0)
    t.strokeStyle = e.condition === "storm" ? "rgba(180,200,220,0.8)" : e.condition === "freezing-rain" ? "rgba(215,238,245,0.78)" : e.condition === "showers" ? "rgba(155,190,220,0.68)" : e.condition === "sleet" ? "rgba(190,210,222,0.72)" : e.condition === "drizzle" ? "rgba(175,198,215,0.48)" : "rgba(160,190,220,0.7)", t.lineWidth = e.condition === "storm" ? 1.5 : e.condition === "drizzle" ? 0.75 : e.condition === "freezing-rain" ? 0.8 : 1, t.beginPath(), t.moveTo(n.x, n.y), t.lineTo(n.x + n.vx * 0.04, n.y + n.length), t.stroke();
  else if (e.condition === "snow" || e.condition === "flurries" || e.condition === "blizzard" || e.condition === "sleet" && n.length === 0) {
    if (n.depth < 0.5) {
      const o = t.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.size);
      o.addColorStop(0, `rgba(255,255,255,${n.alpha})`), o.addColorStop(1, "rgba(255,255,255,0)"), t.fillStyle = o;
    } else
      t.fillStyle = `rgba(255,255,255,${n.alpha})`;
    t.beginPath(), t.arc(n.x, n.y, n.size, 0, Math.PI * 2), t.fill();
  } else if (e.condition === "clear" && e.time === "night") {
    if (t.fillStyle = `rgba(255,255,240,${n.alpha})`, t.beginPath(), t.arc(n.x, n.y, n.size, 0, Math.PI * 2), t.fill(), n.length > 0 && e.fidelity === "rich") {
      t.globalAlpha = i * n.alpha * 0.6, t.strokeStyle = "rgba(255,255,240,1)", t.lineWidth = 0.75;
      const o = n.size * 3;
      t.beginPath(), t.moveTo(n.x - o, n.y), t.lineTo(n.x + o, n.y), t.moveTo(n.x, n.y - o), t.lineTo(n.x, n.y + o), t.stroke();
    }
  } else if (e.condition === "wind") {
    const o = -n.length * (0.04 + n.depth * 0.08) + Math.sin(n.phase * 0.7 + n.depth * 5) * n.length * 0.035, r = Math.sin(n.phase * 0.9 + n.length) * 2.5;
    t.lineCap = "round", t.strokeStyle = "rgba(215,232,245,1)", t.lineWidth = n.size, t.beginPath(), t.moveTo(n.x, n.y), t.quadraticCurveTo(n.x + n.length * 0.52, n.y + o, n.x + n.length, n.y + r), t.stroke();
  } else e.condition === "hail" && (t.fillStyle = `rgba(225,235,245,${n.alpha})`, t.beginPath(), t.arc(n.x, n.y, n.size, 0, Math.PI * 2), t.fill(), t.globalAlpha = i * n.alpha * 0.5, t.strokeStyle = "rgba(255,255,255,0.9)", t.lineWidth = 0.75, t.beginPath(), t.arc(n.x - n.size * 0.25, n.y - n.size * 0.25, n.size * 0.6, 0, Math.PI * 2), t.stroke());
}
const Cn = { light: 1, medium: 1.4, heavy: 2 };
function wn(t, n, e, i, o) {
  const r = t.spawn();
  if (!r) return;
  const l = Cn[o];
  r.x = n, r.y = e - 1, r.vx = 0, r.vy = 0, r.alpha = 1, r.size = (i ? 8 + s() * 5 : 5 + s() * 3) * l, r.length = 0, r.phase = 0, r.depth = 1, r.bounces = 0, r.kind = "splash";
}
function kn(t, n, e, i) {
  for (let o = 0; o < i; o++) {
    const r = t.spawn();
    if (!r) break;
    r.x = n + (s() - 0.5) * 6, r.y = e - 1, r.vx = (s() - 0.5) * 180, r.vy = -(50 + s() * 100), r.alpha = 0.6 + s() * 0.4, r.size = 1 + s() * 1.5, r.length = 0, r.phase = 0, r.depth = 1, r.bounces = 0, r.kind = "droplet";
  }
}
function An(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * (n + 100) - 50, e.y = -10, e.vx = -20 * y(i, 0.6, 1), e.vy = (650 + s() * 200) * y(i, 0.55, 1), e.alpha = (0.4 + s() * 0.4) * y(i, 0.5, 1), e.size = 1, e.length = (14 + s() * 10) * y(i, 0.5, 1), e.phase = 0, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function In(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * (n + 80) - 40, e.y = -10, e.vx = -12 * y(i, 0.5, 1), e.vy = (420 + s() * 160) * y(i, 0.55, 1), e.alpha = (0.22 + s() * 0.24) * y(i, 0.55, 1), e.size = 0.75, e.length = (6 + s() * 6) * y(i, 0.55, 1), e.phase = 0, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function En(t, n) {
  const e = t.spawn();
  e && (e.x = s() * (n + 100) - 50, e.y = -10, e.vx = -35, e.vy = 900 + s() * 300, e.alpha = 0.5 + s() * 0.4, e.size = 1, e.length = 20 + s() * 14, e.phase = 0, e.depth = s(), e.bounces = 0, e.kind = "primary");
}
function Tn(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * (n + 120) - 60, e.y = -10, e.vx = -22 * y(i, 0.6, 1), e.vy = (680 + s() * 230) * y(i, 0.55, 1), e.alpha = (0.42 + s() * 0.34) * y(i, 0.5, 1), e.size = 1, e.length = (16 + s() * 10) * y(i, 0.55, 1), e.phase = 0, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function Rn(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * (n + 90) - 45, e.y = -10, e.vx = -14 * y(i, 0.55, 1), e.vy = (610 + s() * 170) * y(i, 0.55, 1), e.alpha = (0.45 + s() * 0.28) * y(i, 0.82, 1), e.size = 0.8, e.length = (8 + s() * 8) * y(i, 0.65, 1), e.phase = 0, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function $n(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * n, e.y = -10, e.vx = 0, e.vy = (40 + s() * 50) * y(i, 0.5, 1), e.alpha = (0.6 + s() * 0.4) * y(i, 0.5, 1), e.size = (1.5 + s() * 3) * y(i, 0.5, 1), e.length = 0, e.phase = s() * Math.PI * 2, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function Fn(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * n, e.y = -10, e.vx = (s() - 0.5) * 60, e.vy = (28 + s() * 46) * y(i, 0.5, 1), e.alpha = (0.45 + s() * 0.35) * y(i, 0.55, 1), e.size = (1 + s() * 2.2) * y(i, 0.55, 1), e.length = 0, e.phase = s() * Math.PI * 2, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function On(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * (n + 260) + 80, e.y = s() * 80 - 20, e.vx = (-145 - s() * 80) * y(i, 0.65, 1), e.vy = (95 + s() * 120) * y(i, 0.55, 1), e.alpha = (0.45 + s() * 0.4) * y(i, 0.55, 1), e.size = (0.8 + s() * 1.7) * y(i, 0.55, 1), e.length = 0, e.phase = s() * Math.PI * 2, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function Ln(t, n) {
  s() < 0.58 ? _n(t, n) : Bn(t, n);
}
function _n(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * (n + 90) - 45, e.y = -10, e.vx = -16 * y(i, 0.6, 1), e.vy = (560 + s() * 190) * y(i, 0.55, 1), e.alpha = (0.4 + s() * 0.35) * y(i, 0.5, 1), e.size = 1, e.length = (8 + s() * 8) * y(i, 0.55, 1), e.phase = 0, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function Bn(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * n, e.y = -10, e.vx = 0, e.vy = (120 + s() * 90) * y(i, 0.5, 1), e.alpha = (0.55 + s() * 0.35) * y(i, 0.55, 1), e.size = (1 + s() * 2.2) * y(i, 0.55, 1), e.length = 0, e.phase = s() * Math.PI * 2, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function Yn(t, n, e) {
  const i = t.spawn();
  if (!i) return;
  const o = s() < 0.12;
  i.x = s() * n, i.y = s() * e * 0.7, i.vx = 0, i.vy = 0, i.alpha = 0.3 + s() * 0.7, i.size = o ? 1.6 + s() * 1.2 : 0.5 + s() * 1.5, i.length = o ? 1 : 0, i.phase = s() * Math.PI * 2, i.depth = 0.5, i.bounces = 0, i.kind = "primary";
}
function Nn(t, n, e, i, o) {
  const r = t.spawn();
  if (!r) return;
  const l = s(), d = gn(o);
  r.x = -20, r.y = s() * e, r.vx = (180 + s() * 170) * y(l, 0.6, 1) * d, r.vy = (s() - 0.5) * (i ? 16 : 9), r.alpha = (0.12 + s() * 0.24) * y(l, 0.55, 1), r.size = (0.55 + s() * 0.85) * y(l, 0.65, 1), r.length = (26 + s() * 48) * y(l, 0.62, 1), r.phase = s() * Math.PI * 2, r.depth = l, r.bounces = 0, r.kind = "primary";
}
function Xn(t, n) {
  const e = t.spawn();
  if (!e) return;
  const i = s();
  e.x = s() * (n + 60) - 30, e.y = -10, e.vx = -8 * y(i, 0.5, 1), e.vy = (700 + s() * 250) * y(i, 0.55, 1), e.alpha = (0.7 + s() * 0.3) * y(i, 0.5, 1), e.size = (2 + s() * 2.5) * y(i, 0.5, 1), e.length = 0, e.phase = 0, e.depth = i, e.bounces = 0, e.kind = "primary";
}
function Wn(t, n) {
  return { from: t, to: n, elapsed: 0 };
}
function Dn(t, n) {
  return {
    ...t,
    elapsed: Math.min(t.elapsed + n * 1e3, t.to.transitionMs)
  };
}
function Gn(t) {
  const n = X(t.elapsed / t.to.transitionMs, 0, 1);
  return zt(n);
}
function qn(t) {
  return t.elapsed >= t.to.transitionMs;
}
function Vn(t, n, e) {
  const i = new ht();
  return i.init(t, n, e), {
    current: t,
    currentClouds: st(t, n, e),
    currentPS: i,
    currentAtmo: ut(),
    transition: null,
    transClouds: null,
    transPS: null,
    transAtmo: null
  };
}
function Hn(t, n, e, i) {
  const o = t.current, r = new ht();
  return r.init(n, e, i), {
    ...t,
    transition: Wn(o, n),
    transClouds: st(n, e, i),
    transPS: r,
    transAtmo: ut()
  };
}
function it(t, n, e, i) {
  let o = { ...t };
  if (tt(o.currentAtmo, o.current, n), o.currentPS.update(n), U(o.currentClouds, n, e), o.transition) {
    const r = Dn(o.transition, n);
    o.transition = r, o.transAtmo && tt(o.transAtmo, r.to, n), o.transPS && o.transPS.update(n), o.transClouds && U(o.transClouds, n, e), qn(r) && (o = {
      current: r.to,
      currentClouds: o.transClouds,
      currentPS: o.transPS,
      currentAtmo: o.transAtmo,
      transition: null,
      transClouds: null,
      transPS: null,
      transAtmo: null
    });
  }
  return o;
}
function ot(t, n, e, i, o) {
  if (e.clearRect(0, 0, i, o), t.transition) {
    const r = Gn(t.transition), l = t.transition.from, d = t.transition.to, h = 1 - r;
    Ct(n, l, d, r), _(e, l, t.currentAtmo, h, i, o), t.transAtmo && _(e, d, t.transAtmo, r, i, o), O(e, t.currentClouds, l, h), L(e, l, t.currentAtmo, h, i, o), t.currentPS.draw(e, h, l), t.transClouds && O(e, t.transClouds, d, r), t.transAtmo && L(e, d, t.transAtmo, r, i, o), t.transPS && t.transPS.draw(e, r, d);
  } else
    Mt(n, t.current, t.currentAtmo.lightningFlash), _(e, t.current, t.currentAtmo, 1, i, o), O(e, t.currentClouds, t.current, 1), L(e, t.current, t.currentAtmo, 1, i, o), t.currentPS.draw(e, 1, t.current);
}
class Zn {
  constructor(n, e = {}) {
    S(this, "destroyed", !1);
    S(this, "skyEl");
    S(this, "canvas");
    S(this, "ctx");
    S(this, "rafId", null);
    S(this, "lastTimestamp", null);
    S(this, "engineState", null);
    S(this, "resizeObserver");
    S(this, "manual");
    if (this.container = n, !n) throw new Error("WeatherScene: container element is required");
    this.manual = e.manual ?? !1, getComputedStyle(n).position === "static" && (n.style.position = "relative"), n.style.overflow = "hidden", this.skyEl = document.createElement("div"), this.skyEl.style.cssText = "position:absolute;inset:0;", this.canvas = document.createElement("canvas"), this.canvas.style.cssText = "position:absolute;inset:0;", n.appendChild(this.skyEl), n.appendChild(this.canvas), this.ctx = this.canvas.getContext("2d"), this.resizeCanvas(), this.resizeObserver = new ResizeObserver(() => this.resizeCanvas()), this.resizeObserver.observe(n);
  }
  resizeCanvas() {
    const { offsetWidth: n, offsetHeight: e } = this.container;
    this.canvas.width = n, this.canvas.height = e;
  }
  set(n) {
    if (this.destroyed) return;
    const e = bt(n), { offsetWidth: i, offsetHeight: o } = this.container;
    this.engineState ? this.engineState = Hn(this.engineState, e, i, o) : (this.engineState = Vn(e, i, o), this.manual || this.startLoop());
  }
  /** Deterministically tick + render N frames at a fixed delta (test hook). */
  advance(n, e = 1 / 60) {
    if (this.destroyed || !this.engineState || !this.ctx) return;
    const i = this.canvas.width, o = this.canvas.height;
    for (let r = 0; r < n; r++)
      this.engineState = it(this.engineState, e, i);
    ot(this.engineState, this.skyEl, this.ctx, i, o);
  }
  destroy() {
    this.destroyed || (this.destroyed = !0, this.stopLoop(), this.resizeObserver.disconnect(), this.skyEl.remove(), this.canvas.remove(), this.engineState = null);
  }
  startLoop() {
    const n = (e) => {
      if (this.destroyed) return;
      const i = this.lastTimestamp != null ? Math.min((e - this.lastTimestamp) / 1e3, 0.1) : 0;
      if (this.lastTimestamp = e, this.engineState && this.ctx) {
        const o = this.canvas.width, r = this.canvas.height;
        this.engineState = it(this.engineState, i, o), ot(this.engineState, this.skyEl, this.ctx, o, r);
      }
      this.rafId = requestAnimationFrame(n);
    };
    this.rafId = requestAnimationFrame(n);
  }
  stopLoop() {
    this.rafId != null && (cancelAnimationFrame(this.rafId), this.rafId = null), this.lastTimestamp = null;
  }
}
export {
  Zn as WeatherScene,
  N as isCelestialEventVisible,
  Jn as isFidelityEffective,
  Un as normalizeWeatherInput
};
