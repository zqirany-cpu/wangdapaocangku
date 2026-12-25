// Projection adapted from Animorio's The spiral notebook for an embedded viewport.
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const radians = Math.PI / 180;

export function turnProgress(scroll: number, pages: number, index: number) {
  if (pages <= 1) return 0;
  const time = scroll * (1.52 + (pages - 2) * 1.55);
  const p = clamp(time - .22 - index * 1.55, 0, 1);
  return p < .5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2;
}

export function pagePosition(index: number, pages: number) {
  if (pages <= 1) return 0;
  if (index === 0) return 0;
  if (index === pages - 1) return 1;
  return (index * 1.55 - .055) / (1.52 + (pages - 2) * 1.55);
}

export function fold(progress: number, curl: number, direction: number, bounce: number) {
  const limit = (deg: number) => clamp(deg, 0, 180);
  const angle = limit(180 * progress + bounce);
  const bend = curl * 34 * Math.sin(Math.PI * progress) * direction - Math.min(curl, 1.5) * .6 * bounce;
  const base = limit(angle + bend);
  const middle = limit(base - bend / 2);
  const tip = limit(middle - bend / 2);
  const projection = Math.cos(angle * radians);
  const shadow = Math.min(1, Math.sin(angle * radians) * 3.2) * Math.pow(Math.abs(angle / 90 - 1), .35);
  return { angles: [base, middle, tip], projection, shadow };
}

export function layout(stage: HTMLElement, tilt: number, pages: number) {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const small = w < 700;
  const embedded = getComputedStyle(stage).getPropertyValue("--embedded-notebook").trim() === "1";
  const rad = tilt * radians;
  let width = Math.min(w * (embedded ? .86 : small ? .8 : .58), 820);
  let height = width / 1.42;
  const available = Math.max(60, h - (embedded ? 12 : small ? 140 : 150));
  const projected = (2.05 * height + 2 * Math.max(7, height * .03)) * (.18 + .9 * Math.cos(rad)) * 1.12;
  if (projected > available) {
    height *= available / projected;
    width = height * 1.42;
  }
  const gap = Math.max(7, height * .03);
  const pitch = clamp(width / 26, 12, 24);
  const count = Math.floor(width * .9 / pitch);
  const offset = pitch * .28;
  const margin = (width - (count - 1) * pitch - offset) / 2;
  const hole = clamp(pitch * .56, 7, 14);
  const center = Math.max(w, h) * 1.3;
  const pencil = clamp(width * .55, 150, 300);
  const eraser = pencil * .3;
  const beside = (w - width) / 2 > 150;
  const left = center - width / 2;
  const bottom = center + gap + height;
  const lengths = {
    W: width, H: height, g: gap, passo: pitch, m0: margin, s2: offset, fy: hole,
    "foro-l": pitch * .15, "foro-a": pitch * .22, bordo: Math.max(5, width * .012),
    PW: center * 2, PH: center * 2, cx: center, hy: center, zr: pages + 3,
    sposta: embedded ? -6 : small ? 16 : 23, prospettiva: embedded ? 2600 : Math.round(small ? Math.max(1500, h * 2.4) : Math.max(1200, h * 1.9)),
    "mat-l": pencil, "gom-l": eraser,
    "mat-x": left + width * (beside ? 1.06 : .36),
    "mat-y": beside ? center + height * .35 : bottom + height * .14,
    "gom-x": beside ? left - eraser - width * .08 : left + width * .04,
    "gom-y": beside ? center + height * .55 : bottom + height * .12,
  };
  for (const [key, value] of Object.entries(lengths)) stage.style.setProperty("--" + key, value.toFixed(2) + "px");
  stage.style.setProperty("--n", String(count));
  stage.style.setProperty("--inclina", tilt + "deg");
  stage.style.setProperty("--gira", small ? "-1.5deg" : "-3deg");

  // The wire shares the paper's 3D scene, so each section can be occluded.
  const radius = gap + hole;
  const layerStep = Math.min(.85, 8 / pages);
  const centerZ = 2 + pages * layerStep / 2;
  stage.style.setProperty("--binding-radius", String(radius));
  stage.style.setProperty("--binding-center", String(centerZ));
  stage.style.setProperty("--layer-step", String(layerStep));
  stage.style.setProperty("--sheet-half-thickness", `${Math.min(.03, layerStep * .2)}px`);
  const border = Math.max(5, width * .012);
  const coverWidth = width + border * 2;
  const coverHeight = height + border;
  const coverOffset = Math.asin(centerZ / radius);
  for (const back of [false, true]) {
    const phase = back ? Math.PI + coverOffset : -coverOffset;
    const y = back ? gap + coverHeight + radius * Math.cos(phase) : radius * Math.cos(phase) - gap;
    let cutout = `M0 0H${coverWidth}V${coverHeight}H0Z`;
    const rx = pitch * .15, ry = pitch * .22;
    for (let i = 0; i < count; i++) {
      const x = border + margin + pitch * i + helixShift(phase, pitch, offset);
      cutout += `M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`;
    }
    const mask = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${coverWidth} ${coverHeight}"><path fill="white" fill-rule="evenodd" d="${cutout}"/></svg>`)}")`;
    stage.querySelector<HTMLElement>(back ? ".cartone--su" : ".cartone--giu")!.style.setProperty("--cover-mask", mask);
  }
  const wire = stage.querySelector<HTMLElement>(".binding-wire")!;
  wire.replaceChildren();
  const gauge = clamp(pitch * .13, 1.5, 3.2);
  const steps = 40;
  const view = [0, Math.sin(rad), Math.cos(rad)];
  for (let i = 0; i < count; i++) {
    const start = left + margin + pitch * i;
    for (let k = 0; k < steps; k++) {
      const from = k / steps * Math.PI * 2;
      const to = (k + 1) / steps * Math.PI * 2;
      const point = (a: number) => [start + helixShift(a, pitch, offset), center + radius * Math.cos(a), centerZ + radius * Math.sin(a)];
      const a = point(from), b = point(to);
      const delta = b.map((v, axis) => v - a[axis]);
      const length = Math.hypot(...delta);
      const x = delta.map(v => v / length);
      const cross = [view[1] * x[2] - view[2] * x[1], view[2] * x[0] - view[0] * x[2], view[0] * x[1] - view[1] * x[0]];
      const size = Math.hypot(...cross);
      const y = cross.map(v => v / size);
      const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      const strip = document.createElement("i");
      strip.className = "wire-segment";
      strip.style.width = `${length + .35}px`;
      strip.style.height = `${gauge * 1.4}px`;
      const origin = a.map((v, axis) => v - y[axis] * gauge * .7);
      strip.style.transform = `matrix3d(${[...x, 0, ...y, 0, ...z, 0, ...origin, 1].map(v => v.toFixed(5)).join(",")})`;
      wire.append(strip);
    }
  }
  return beside ? -62 : -8;
}

export function helixShift(phase: number, pitch: number, offset: number) {
  const lap = Math.floor(phase / (2 * Math.PI));
  const local = phase - lap * 2 * Math.PI;
  return lap * pitch + (local <= Math.PI ? offset * local / Math.PI : offset + (pitch - offset) * (local / Math.PI - 1));
}

export function bindingPose(angle: number, progress: number, index: number, pages: number, radius: number, center: number, step: number) {
  const theta = angle * radians;
  const front = 2 + (pages - index) * step;
  const back = 2 + (index + 1) * step;
  const normal = (front - center) * (1 - progress) + (center - back) * progress;
  const phase = theta + Math.asin(normal / radius);
  return { phase, y: radius * Math.cos(phase), z: center + radius * Math.sin(phase) };
}
