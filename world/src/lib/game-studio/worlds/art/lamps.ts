"use client";
import type { MeshStandardMaterial } from "three";

const beacon = `
  // Rotating parabolic mirror behind the amber ribs. The crest of the
  // reflected beam travels around the housing, including in a rear orbit.
  vec2 lampSide = lampP.xz - vec2(.515,.570);
  vec2 beam = vec2(sin(rotorAngle),cos(rotorAngle));
  float focus = max(0.,dot(lampSide/max(length(lampSide),.0001),beam));
  float stripe = .5+.5*cos((lampP.y-1.641)*297.);
  float bulb = pow(max(0.,1.-abs(lampP.y-1.693)/.066),2.);
  float flare = pow(focus,12.)*bulb;
  // A fixed glowing filament sits behind a moving reflector. Each Fresnel
  // ring presents an offset image of the filament through the curved shell.
  vec3 gaze = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
  float axial = clamp(dot(normal, normalize(vViewPosition)),0.,1.);
  float filament = pow(axial, 22.) * exp(-abs(lampP.y-1.691-.016*gaze.y+.004*stripe)*64.);
  float lowerRing = 1.-.55*smoothstep(1.744,1.773,lampP.y);
  diffuseColor.rgb *= vec3(.65,.34,.21)*(.54+.39*stripe+.27*focus);
  totalEmissiveRadiance *= (vec3(.39,.24,.11)*(.35+.49*stripe+.32*focus)+
    vec3(3.4,5.7,12.)*(flare+.7*filament))*lowerRing;
  totalEmissiveRadiance += vec3(.69,.42,.06) * (filament+flare) * min(1.,totalEmissiveRadiance.r);
`;
const headlight = `
  // Horizontal and vertical cuts return different amounts of light at
  // the hot centre and outer gasket. Suppress unresolved facets at distance.
  vec2 lens = vec2((abs(lampP.x)-.542)/.125,(lampP.y-.684)/.07);
  vec2 grooves = lens*vec2(103.,42.);
  vec2 ridges = cos(grooves) * (1.-smoothstep(vec2(.4),vec2(3.),fwidth(grooves)));
  float pupil = exp(-4.9*dot(lens,lens));
  float silver = exp(-36.*pow(abs(length(lens*vec2(.79,1.))-.71),2.));
  float skirt = 1.-smoothstep(.78,1.02,max(abs(lens.x),abs(lens.y)));
  float spread = (.116+1.32*pupil+.24*silver) * (.41+.59*skirt);
  spread *= 1.+.45*ridges.x+.27*ridges.y;
  diffuseColor.rgb *= vec3(.48,.49,.52) * (.27+.37*silver+.19*ridges.x);
  totalEmissiveRadiance *= max(.026,spread)*vec3(1.,.92,.82);
`;
const tail = `
  vec2 lens = lampP.xy-vec2(sign(lampP.x)*.577,.678);
  float aligned = lens.x-lens.y*.216;
  float rib = abs(fract(aligned/.079)-.5);
  float ridge = 1.-smoothstep(.02,.49,rib);
  float detail = cos(960.*aligned-460.*lens.y) * (1.-smoothstep(.4,3.,950.*fwidth(aligned)));
  float corner = 1.-smoothstep(.064,.094,abs(lens.y));
  totalEmissiveRadiance *= (.43+.62*ridge+.094*detail)*(.72+.28*corner);
  diffuseColor.rgb *= (.63+.21*ridge+.11*detail);
`;
const marker = `
  float fuse = .5+.5*cos(741.*lampP.x+218.*lampP.y)*(1.-smoothstep(.5,3.,742.*fwidth(lampP.x)));
  diffuseColor.rgb *= .68+.31*fuse;
  totalEmissiveRadiance *= .51+.48*fuse;
`;

const optics = new Map([
  ["beacon", beacon], ["headlights", headlight], ["brakes", tail],
  ["ruby side reflectors", tail], ["garnet lens", tail], ["indicator prism", marker],
]);

export function installOptics(mat: MeshStandardMaterial, rotor: {value:number}) {
  const pass = optics.get(mat.name);
  if (!pass) return;
  if (mat.name === "ruby side reflectors") mat.emissive.setHex(0x9a1007);
  mat.customProgramCacheKey = () => "rescue-optics-" + mat.name;
  mat.onBeforeCompile = shader => {
    shader.uniforms.rotorAngle = rotor;
    shader.vertexShader = "varying vec3 lampP;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nlampP = position;");
    shader.fragmentShader = "varying vec3 lampP; uniform float rotorAngle;\n" + shader.fragmentShader.replace(
      "#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n" + pass);
  };
}

export function powerOptics(lamps: Map<string, MeshStandardMaterial>, lights: number, brake: number, time: number) {
  const set = (name: string, value: number) => {
    const lamp = lamps.get(name);
    if (lamp) lamp.emissiveIntensity = value;
  };
  const pulse = .5 + .5 * Math.cos(time*8);
  set("headlights", 3.3*lights);
  set("brakes", .92*lights + 3.94*brake);
  set("ruby side reflectors", .35*lights + 1.38*brake);
  set("garnet lens", .51*lights + 2.16*brake);
  set("indicator prism", .81*lights + .51*brake);
  set("beacon", lights * (1.24 + 3.61 * pulse**4));
}

export const isLamp = (name: string) => optics.has(name);
