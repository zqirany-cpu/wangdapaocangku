import { bindingPose, fold, helixShift } from "./geometry";
import { preparePage } from "./page-content";
import { createContentAnimation } from "./content-animation";
import { isNotebookDocument } from "./model";
import type { NotebookSettings } from "./settings";

function div(name: string, parent: Element) {
  const node = document.createElement("div");
  node.className = name;
  parent.append(node);
  return node;
}

export function createSheet(parent: HTMLElement, template: HTMLTemplateElement | undefined, settings: NotebookSettings, index: number, reduced: boolean) {
  const art = preparePage(template, settings, index);
  const copies: SVGSVGElement[] = [];
  const fractions = [.08, .30, .31, .31];
  const starts = [0, .08, .38, .69];
  const faces: { front: HTMLElement; back: HTMLElement }[] = [];
  const bands = starts.map((start, i) => {
    const band = div(i ? "striscia" : "striscia pagina", parent);
    parent = band;
    const size = fractions[i];
    band.style.height = `calc(var(--H) * ${size})`;
    const pair = {} as { front: HTMLElement; back: HTMLElement };
    faces.push(pair);
    for (const back of [false, true]) {
      const face = div("faccia " + (back ? "faccia--retro" : "faccia--fronte"), band);
      const sheet = div("foglio", face);
      pair[back ? "back" : "front"] = sheet;
      sheet.style.transform = `translateY(calc(var(--H) * ${(back ? start + size - 1 : -start).toFixed(3)}))`;
      div("foglio__fori", sheet);
      if (!back) {
        const copy = art.cloneNode(true) as SVGSVGElement;
        copies.push(copy);
        sheet.append(copy);
      }
      div("ombra", sheet);
    }
    return band;
  });
  const el = bands[0];
  const drawing = reduced ? null : createContentAnimation(copies, isNotebookDocument(settings) ? settings.pageData[index].elements : undefined);
  el.dataset.pageIndex = String(index);
  const state = { progress: 0, direction: 1, bounce: 0 };
  function paint(curl: number) {
    const { progress, direction, bounce } = state;
    const stage = el.closest<HTMLElement>(".palco")!;
    const number = (name: string) => Number.parseFloat(stage.style.getPropertyValue("--" + name));
    const width = number("W"), height = number("H");
    const radius = number("binding-radius"), center = number("binding-center"), step = number("layer-step");
    const hole = number("fy"), pitch = number("passo"), offset = number("s2"), margin = number("m0");
    if (el.dataset.size !== width + ":" + height) {
      const count = Number(stage.style.getPropertyValue("--n"));
      const rx = number("foro-l"), ry = number("foro-a");
      const mask = (back: boolean) => {
        const y = back ? height - hole : hole;
        let path = `M0 0H${width}V${height}H0Z`;
        for (let k = 0; k < count; k++) {
          const x = margin + pitch * k;
          path += `M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`;
        }
        return 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><path fill="white" fill-rule="evenodd" d="${path}"/></svg>`) + '")';
      };
      const frontMask = mask(false), backMask = mask(true);
      for (const pair of faces) {
        pair.front.style.maskImage = frontMask;
        pair.back.style.maskImage = backMask;
        pair.front.style.maskSize = pair.back.style.maskSize = "100% 100%";
      }
      el.dataset.size = width + ":" + height;
    }
    const effective = reduced ? (progress >= .5 ? 1 : 0) : progress;
    const theta = effective * 180;
    const pose = bindingPose(theta, effective, index, settings.pages, radius, center, step);
    const shift = helixShift(pose.phase, pitch, offset);
    const rootY = pose.y - hole * Math.cos(theta * Math.PI / 180);
    const rootZ = pose.z - hole * Math.sin(theta * Math.PI / 180);
    const result = fold(effective, curl, direction, bounce);
    const angles = [theta, ...result.angles];
    el.dataset.angle = theta.toFixed(3);
    el.dataset.bindingError = String(Math.hypot(rootY + hole * Math.cos(theta * Math.PI / 180) - pose.y, rootZ + hole * Math.sin(theta * Math.PI / 180) - pose.z));
    bands.forEach((band, i) => {
      const rotation = i ? angles[i] - angles[i - 1] : angles[i];
      band.style.transform = (i ? "" : `translate3d(${shift.toFixed(4)}px,${rootY.toFixed(4)}px,${rootZ.toFixed(4)}px) `) + `rotateX(${rotation.toFixed(4)}deg)`;
      band.style.setProperty("--l", (.3 * Math.abs(Math.sin(angles[i] * Math.PI / 180)) ** 1.4).toFixed(3));
    });
    const { projection, shadow } = result;
    const below = el.nextElementSibling as HTMLElement | null;
    const above = el.previousElementSibling as HTMLElement | null;
    const target = above ?? el.closest(".piano")!.querySelector<HTMLElement>(".cartone--su .ombra")!;
    below?.style.setProperty("--oa", String(projection > 0 ? shadow : 0));
    below?.style.setProperty("--oh", String(1.02 * projection + .06));
    target.style.setProperty("--ob", String(projection < 0 ? shadow : 0));
    target.style.setProperty("--obh", String(.06 - 1.02 * projection));
  }
  return { el, state, drawing, paint };
}
