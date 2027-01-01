"use client";

import { MeshPhysicalMaterial, MeshStandardMaterial, type Vector2 } from "three";
import { rigs } from "./rig";

// Only sidewall and tread compounds rotate in an axle-local frame. Project
// gravity into its radial plane so the contact patch stays on the road while
// the tread spins. The rolling radius and wheel centre belong to the solver.
export function loadedRubber(mat: MeshStandardMaterial, load: {value:number}) {
  if (mat.userData.surface === "rubber") {
    // Water fills the fine pores of the road-facing lugs. The sidewall
    // compound stays more diffuse than the wet rubber turning out of contact.
    const lug = mat.name === "road contact";
    mat.roughness *= lug ? .54 : .76;
    mat.color.multiplyScalar(lug ? 1.28 : 1.12);
    mat.envMapIntensity = 1.34;
  }
  mat.customProgramCacheKey = () => "whiteout-tyre-load";
  mat.onBeforeCompile = shader => {
    shader.uniforms.rollingRadius = { value: rigs.rescue.collision.tyreRadius };
    shader.uniforms.cornerLoad = load;
    shader.vertexShader = "uniform float rollingRadius, cornerLoad;\n" + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      vec2 upward = normalize(vec2(modelMatrix[1].y, modelMatrix[2].y));
      float height = dot(upward, position.yz);
      float squash = min(1.6, sqrt(max(.0,cornerLoad)));
      float contact = smoothstep(.213, .304, -height);
      float footprint = .013 * squash * contact;
      transformed.yz += upward * max(-rollingRadius - height, -footprint);
      float sidewall = smoothstep(.19, .251, -height) * (1. - smoothstep(.284, .32, -height));
      transformed.x *= 1. + squash * (.052 * contact + .066 * sidewall);
    `);
  };
}

/** The dish is painted steel with salt in the stamped recesses. Keep the
 * hub and rim highlight narrower than the diffuse salt on the web. These
 * materials are shared by four axles, never by the black grille. */
export function rimFinish(source: MeshStandardMaterial) {
  const paint = source.name === "anthracite";
  const mat = source.clone();
  mat.color.multiplyScalar(paint ? 2.14 : 1.34);
  mat.metalness *= paint ? .55 : .78;
  mat.roughness *= paint ? .87 : .72;
  mat.envMapIntensity = paint ? 1.44 : 1.76;
  return mat;
}

// The blade sweeps a sector, not the rectangular area of a windshield UV.
// Project the glazing onto the same two inclined planes used by the motors.
// Melt water gathers along the moving lip and leaves a streak in the sweep.
function meltGlass(mat: MeshPhysicalMaterial, sweeps: Vector2) {
  mat.customProgramCacheKey = () => "whiteout-clear-sectors";
  mat.onBeforeCompile = shader => {
    shader.uniforms.bladeTravel = { value: sweeps };
    const shared = "varying vec4 panePoint;\n";
    shader.vertexShader = shared + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      panePoint = vec4(position, abs(normal.z));
    `);
    shader.fragmentShader = shared + "uniform vec2 bladeTravel;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", `
        #include <map_fragment>
        float rearPane = step(1., panePoint.z);
        vec3 spindle = mix(vec3(-.112, .982, -.775), vec3(-.107, 1.008, 1.805), rearPane);
        if (panePoint.x > 0.) spindle.x = mix(.510,.507,rearPane);
        vec3 fromSpindle = panePoint.xyz - spindle;
        vec2 slope = normalize(vec2(.462, mix(.592,-.559,rearPane)));
        vec2 plane = vec2(-fromSpindle.x, dot(fromSpindle.yz, slope));
        float rad = max(.0001, length(plane));
        float a = atan(plane.y, plane.x) - .093 - asin(min(.98,.0704/rad));
        float span = mix(1.53,1.435,rearPane);
        float travel = mix(bladeTravel.x,bladeTravel.y,rearPane)*span;
        float limit = mix(.542,.463,rearPane);
        float pane = smoothstep(.35,.53,panePoint.w);
        float sector = pane * smoothstep(.082,.094,rad) * (1.-smoothstep(limit-.006,limit+.006,rad));
        float clearArea = sector * smoothstep(-.012,.018,a)*(1.-smoothstep(span-.012,span+.018,a));
        float lip = sector * (1.-smoothstep(.0018,.012,abs(a-travel)*rad));
        float bands = .5+.5*sin(rad*823.+sin(rad*237.));
        float rimIce = smoothstep(.095,.38,diffuseColor.b);
        float exitRidge = pane * (1.-smoothstep(.002,.014,abs(rad-limit+.008*(rimIce-.45))));
        exitRidge *= smoothstep(.015,.12,a)*(1.-smoothstep(span-.08,span,a));
        // Ice trapped in the defroster corners, tear beads following the
        // blade, and the darker interior viewed across the entire cargo bay.
        float frost = (1.-clearArea) * (rimIce+.55*exitRidge) * pane;
        float rear = rearPane*pane;
        diffuseColor.rgb *= 1.-.29*rear;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.014,.033,.052),.79*clearArea);
        diffuseColor.rgb += vec3(.20,.29,.37) * (lip*(.72+.65*bands)+.42*frost)
          + bands * clearArea * .005;
        float sidePane = 1. - smoothstep(.12,.36,panePoint.w);
        float seal = max(1. - smoothstep(.92,1.061,panePoint.y), smoothstep(1.29,1.417,panePoint.y));
        float sideClear = sidePane*(1.-seal)*(1.-rimIce);
        diffuseColor.a = clamp(diffuseColor.a + .29*rimIce - .104*clearArea + .28*lip
          + sidePane*seal*.084 - .084*sideClear + .11*rear + .12*frost,.15,.94);
      `).replace("#include <roughnessmap_fragment>", `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor,.094+.022*bands,clearArea);
      `).replace("#include <normal_fragment_maps>", `
        vec3 paneNormal = normal;
        #include <normal_fragment_maps>
        normal = normalize(mix(normal,paneNormal,.92*clearArea));
      `);
  };
}

/** Keep the core metallic/roughness GLB usable in an ordinary viewer. Here a
 * second dielectric lobe catches highlights even when the underlying brass,
 * wet lacquer or woven fibres are much rougher. Retain the title's own light
 * probes and shader hooks, including after the model is replaced. */
export function layeredFinish(source: MeshStandardMaterial, sweeps: Vector2): MeshStandardMaterial {
  const surface: unknown = source.userData.surface;
  // Retain the baked occlusion at rivet seats. Let the exposed harness
  // and unworn edges of the drum take a narrower sunlight reflection.
  if (source.name === "Foundry brass") {
    source.color.multiplyScalar(1.24);
    source.metalness *= .82;
    source.roughness *= .83;
  } else if (source.name === "Waxed hide" || source.name === "Coiled silk") {
    source.color.multiplyScalar(1.18);
    source.roughness *= .92;
  } else if (source.name === "winter complexion" || source.name === "deerskin palms") {
    source.color.multiplyScalar(1.26);
  }
  if (source.name === "Wet cornea") {
    source.color.setHex(0xb9947e);
    source.roughness = .41;
    source.envMapIntensity = .16;
  }
  if (source.name.startsWith("far-") || (surface !== "paint" && surface !== "cloth" && surface !== "skin" &&
      surface !== "hair" && !(surface === "glass" && source.transparent))) return source;
  const mat = new MeshPhysicalMaterial();
  // The source is the standard glTF subset. Copying just that base class
  // retains the UV transforms, vertex colours and the decoded texture objects.
  MeshStandardMaterial.prototype.copy.call(mat, source);
  Object.assign(mat, { defines: { STANDARD: "", PHYSICAL: "" } });
  if (surface === "cloth") {
    mat.sheen = .24;
    mat.sheenColor.setHex(0xad865e);
    mat.sheenRoughness = .78;
    if (source.name === "Indigo sailcloth") {
      mat.sheenColor.setHex(0xbeaaa0);
      mat.color.multiplyScalar(1.14);
    }
  } else if (surface === "hair") {
    mat.anisotropy = .55;
    mat.anisotropyRotation = Math.PI * .49;
    mat.specularIntensity = .24;
    mat.specularColor.setHex(0xdcbd9b);
    mat.roughness = .66;
  } else if (surface === "skin") {
    mat.ior = 1.4;
    mat.roughness = .54;
    mat.sheen = .14;
    mat.sheenColor.setHex(0xec865a);
    mat.sheenRoughness = .79;
  } else {
    const pane = surface === "glass";
    if (pane && source.name === "blue smoke glazing") meltGlass(mat, sweeps);
    mat.ior = pane ? 1.52 : 1.49;
    mat.envMapIntensity = pane ? 1.27 : 1.11;
    mat.clearcoat = pane ? .73 : .55;
    mat.clearcoatRoughness = pane ? .37 : .39;
    mat.clearcoatRoughnessMap = mat.roughnessMap;
    mat.clearcoatNormalMap = mat.normalMap;
    mat.clearcoatNormalScale.setScalar(pane ? .42 : .19);
  }
  return mat;
}
