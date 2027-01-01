import { paint, sheet, noise, shade, mix, tau } from "./raster.mjs";
import { stone, wood } from "./surfaces.mjs";

function ceiling(u, v, g) {
  // The horizon occupies the bottom of the skydome. Keep a band of sunset
  // below the lowest cloud shelf to silhouette the ridge against it.
  const gust = noise(u, v, 5, 11);
  const fog = noise(u, v + .08 * gust, 11, 32) + .52 * noise(u, v, 29, 81);
  const cloud = mix(0x344567, 0xa6b6ca, v + .54 * fog + .41 * gust);
  const ember = mix(0xc49a89, 0xffdbab, 1 - 5 * Math.abs(u - .48));
  return shade(mix(cloud, ember, (v - .75 + .18 * fog) * 4), g * 6);
}

function needles(u, v, g) {
  const bend = .09 * noise(u, v, 7);
  const branch = Math.abs(Math.sin(tau * 4 * (u + bend)));
  const sprig = Math.sin(tau * (29 * v + .83 * branch + bend));
  const snow = noise(u, v, 9, 11) + .17 * sprig + .23 * g;
  return shade(mix(0x204842, 0xe5f3ff, snow * 4), sprig * 19 + 22 * g);
}

export const materials = {
  tarmac: () => paint(stone(0x58606a, 0x30313a, 1.4)),
  serein: () => paint(ceiling, 448, 224),
  sluice: () => paint(stone(0xa8a7a1, 0x5d5c58)),
  cirque: () => sheet([stone(0x797b7f, 0x3b404a), wood(0x695241, true),
    stone(0xd0deed, 0x839ebc, .83), needles]),
};
