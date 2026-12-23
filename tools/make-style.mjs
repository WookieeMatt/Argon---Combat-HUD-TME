// Writes styles/hud.css: the system's torn paper and scraped metal on the combat HUD. node tools/make-style.mjs
import { writeFileSync } from "node:fs";

let seed = 7;
const rnd = (a, b) => a + ((seed = (seed * 9301 + 49297) % 233280) / 233280) * (b - a);
// A ragged outline: n steps a side, up to `depth` px in, with a few deeper bites.
const torn = (nx, ny, depth, bite = 0) => {
  const side = (n, fn) => Array.from({ length: n }, (_, i) => fn((i / n * 100).toFixed(1), Math.round(bite && i > 1 && i < n - 1 && rnd(0, 1) < .08 ? rnd(bite * .6, bite) : rnd(0, depth))));
  return `polygon(${[
    ...side(nx, (t, d) => `${t}% ${d}px`), ...side(ny, (t, d) => `calc(100% - ${d}px) ${t}%`),
    ...side(nx, (t, d) => `${100 - t}% calc(100% - ${d}px)`), ...side(ny, (t, d) => `${d}px ${100 - t}%`)].join(",")})`;
};
// Short, uneven gouges, scattered; no ruled lines.
const gouges = (n, w, h, light, dark) => {
  let lines = "";
  for (let i = 0; i < n; i++) {
    const x = rnd(0, w), y = rnd(0, h), len = rnd(6, 34), slant = rnd(-.6, .6);
    lines += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(len / 2).toFixed(0)} ${rnd(-3, 3).toFixed(1)} ${len.toFixed(0)} ${(len * slant).toFixed(0)}" stroke="${i % 3 ? `rgba(0,0,0,${dark})` : `rgba(255,235,190,${light})`}" stroke-width="${rnd(.5, 1.6).toFixed(1)}" fill="none"/>`;
  }
  for (let i = 0; i < n * 2; i++) lines += `<circle cx="${rnd(0, w).toFixed(0)}" cy="${rnd(0, h).toFixed(0)}" r="${rnd(.3, 1.4).toFixed(1)}" fill="rgba(0,0,0,${dark})"/>`;
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${lines}</svg>`)}")`;
};
const scratches = `${gouges(22, 330, 40, .22, .5)},
  radial-gradient(ellipse 60px 14px at 18% 60%, rgba(150,75,25,.6), transparent 70%),
  radial-gradient(ellipse 40px 18px at 83% 30%, rgba(150,75,25,.5), transparent 70%)`;

const metal = `${scratches}, #43453f`;
const nick = "polygon(0 6px,6px 0,calc(100% - 13px) 0,calc(100% - 9px) 5px,100% 9px,100% calc(100% - 5px),calc(100% - 5px) 100%,11px 100%,7px calc(100% - 5px),0 calc(100% - 11px))";
const rust = "linear-gradient(90deg, #b8602f, #7a3a18 30%, #b8602f 55%, #6e3416 80%, #a85428)";
const hud = ".extended-combat-hud";

const css = `/* Built by tools/make-style.mjs. Change it there. */

/* Tiles: nicked corners, grime and a rusted foot. */
${hud} .action-element, ${hud} .item-button, ${hud} .feature-element { clip-path: ${nick}; }
${hud} .action-element::after, ${hud} .feature-element::after { content: ""; position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 22px rgba(0,0,0,.7);
  background: ${gouges(9, 100, 100, .16, .45)}, radial-gradient(ellipse 60% 30% at 90% 5%, rgba(150,75,25,.4), transparent 70%); }

/* Labels: scraped metal plates with a hazard edge. */
${hud} .action-element-title, ${hud} .feature-element-title { background: linear-gradient(90deg, #d29a2e 0 4px, transparent 4px), ${metal} !important; font-family: "TME Stencil", sans-serif; letter-spacing: .06em; color: #e6dfcb; }
${hud} .actions-uses-container { font-family: "TME Stencil", sans-serif; letter-spacing: .08em; color: #d29a2e; }

/* The excavator's name on a torn scrap of paper, the numbers on metal. */
${hud} .portrait-hud .player-details { isolation: isolate; background: none !important; mask-image: none; filter: drop-shadow(0 2px 3px rgba(0,0,0,.6)); }
${hud} .portrait-hud .player-details::before, ${hud} .portrait-hud .player-details::after { content: ""; position: absolute; z-index: -1; clip-path: ${torn(16, 6, 4, 9)}; }
${hud} .portrait-hud .player-details::before { inset: 0; background: #4a3a20; }
${hud} .portrait-hud .player-details::after { inset: 2px; background: radial-gradient(ellipse 30px 18px at 92% 80%, rgba(110,70,25,.35), transparent 70%), radial-gradient(ellipse at center, #e0d6b6 45%, #c2b085 100%); }
${hud} .portrait-hud .player-details .player-name { font-family: "TME Marker", sans-serif; color: #8a2a14; text-shadow: none; }
${hud} .portrait-hud .player-details .player-detail { color: #4a3c20; text-shadow: none; }
${hud} .portrait-stat-block { background: ${metal} !important; font-family: "TME Mono", monospace; clip-path: polygon(0 4px,4px 0,96% 0,100% 6px,100% 100%,5px 100%,0 calc(100% - 6px)); }

/* The row of small buttons and the drawer. */
${hud} .player-buttons .player-button { background: ${metal}; clip-path: ${nick}; }
${hud} .ability-menu .drawer-toggle, ${hud} .ability-menu .ability-title { background: linear-gradient(90deg, #d29a2e 0 4px, transparent 4px), ${metal}; font-family: "TME Stencil", sans-serif; letter-spacing: .08em; }
${hud} .ability-menu .drawer-toggle { position: relative; }
${hud} .ability-menu .drawer-toggle::after { content: ""; position: absolute; left: 0; right: 0; top: 100%; height: 6px; z-index: 2; pointer-events: none; background: ${rust}; clip-path: ${torn(30, 1, 4, 0)}; }
`;
writeFileSync(new URL("../styles/hud.css", import.meta.url), css);
console.log(css.length);
