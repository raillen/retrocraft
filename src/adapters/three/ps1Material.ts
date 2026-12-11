import * as THREE from 'three';
import {
  resolveAtlasFilterConfig,
  type ResolvedAtlasFilterConfig,
} from '../../domain/retroDither';
import type {
  ProceduralAtlasData,
  ProceduralBlinkFaceData,
  RetroShaderSettings,
} from '../../domain/types';

export type ViewportShadingMode = 'textured' | 'solid' | 'unlit';

export interface RetroMaterialBundle {
  material: THREE.MeshLambertMaterial;
  outlineMaterial: THREE.MeshBasicMaterial;
  updateSettings: (settings: RetroShaderSettings, fogHex: string) => void;
  updateMaps: (atlasTex: THREE.Texture, blinkTex: THREE.DataTexture) => void;
  setBlinkAmount: (amount: number) => void;
  setShadingMode: (mode: ViewportShadingMode) => void;
}

function applyResolvedTextureFilter(
  tex: THREE.Texture,
  filterOrNearest: ResolvedAtlasFilterConfig | boolean,
): void {
  if (typeof filterOrNearest === 'boolean') {
    const f = filterOrNearest ? THREE.NearestFilter : THREE.LinearFilter;
    tex.magFilter = f;
    tex.minFilter = f;
    tex.generateMipmaps = false;
    tex.anisotropy = 1;
    return;
  }
  tex.magFilter = filterOrNearest.magFilter === 'nearest' ? THREE.NearestFilter : THREE.LinearFilter;
  switch (filterOrNearest.minFilter) {
    case 'nearest':
      tex.minFilter = THREE.NearestFilter;
      break;
    case 'nearest_mipmap_linear':
      tex.minFilter = THREE.NearestMipmapLinearFilter;
      break;
    case 'linear_mipmap_linear':
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      break;
    case 'linear':
    default:
      tex.minFilter = THREE.LinearFilter;
      break;
  }
  tex.generateMipmaps = filterOrNearest.generateMipmaps;
  tex.anisotropy = filterOrNearest.anisotropy;
}

export function createAtlasDataTexture(
  atlas: ProceduralAtlasData,
  filterOrNearest: ResolvedAtlasFilterConfig | boolean,
): THREE.DataTexture {
  const data = new Uint8Array(atlas.rgba.buffer, atlas.rgba.byteOffset, atlas.rgba.byteLength);
  const tex = new THREE.DataTexture(data, atlas.width, atlas.height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  applyResolvedTextureFilter(tex, filterOrNearest);
  tex.needsUpdate = true;
  return tex;
}

export function createAtlasCanvasTexture(
  atlas: ProceduralAtlasData,
  filterOrNearest: ResolvedAtlasFilterConfig | boolean,
): THREE.Texture {
  if (typeof document === 'undefined') {
    return createAtlasDataTexture(atlas, filterOrNearest);
  }
  const canvas = document.createElement('canvas');
  canvas.width = atlas.width;
  canvas.height = atlas.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(atlas.width, atlas.height);
    for (let y = 0; y < atlas.height; y++) {
      const srcRow = (atlas.height - 1 - y) * atlas.width * 4;
      const dstRow = y * atlas.width * 4;
      imgData.data.set(atlas.rgba.subarray(srcRow, srcRow + atlas.width * 4), dstRow);
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  applyResolvedTextureFilter(tex, filterOrNearest);
  tex.needsUpdate = true;
  return tex;
}

export function createBlinkFaceDataTexture(
  blinkFace: ProceduralBlinkFaceData,
  nearestFilter: boolean,
): THREE.DataTexture {
  const data = new Uint8Array(
    blinkFace.rgba.buffer,
    blinkFace.rgba.byteOffset,
    blinkFace.rgba.byteLength,
  );
  const tex = new THREE.DataTexture(data, blinkFace.width, blinkFace.height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  const f = nearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  tex.magFilter = f;
  tex.minFilter = f;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates an inverted-hull back-face outline material for Dossier §21.7 Cel-Shaded / Toon mode.
 */
export function createCelOutlineMaterial(
  outlineWidth = 0.0085,
  colorHex = '#141418',
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    side: THREE.BackSide,
  });
  const uOutlineWidth = { value: outlineWidth };
  mat.userData.outlineUniforms = { uOutlineWidth };
  mat.customProgramCacheKey = () => 'retrocraft-cel-outline-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = uOutlineWidth;
    shader.vertexShader = `
      uniform float uOutlineWidth;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `
      vec3 transformed = vec3( position ) + normalize( objectNormal ) * uOutlineWidth;
      `,
    );
  };
  return mat;
}

/**
 * Builds the modular ADR-03 PS1/N64/Cel-Shaded retro material bundle:
 * - Screen-space vertex snapping
 * - Perspective-warped affine UV interpolation with delta clamp (§8.2)
 * - 15-bit RGB555 color quantization + 4x4 Bayer or PS1 GPU hardware dithering (§13)
 * - 3-step quantized Cel-Shading + inverted-hull outline shell (§21.7)
 * - Procedural eye blink overlay
 * - Distance fog with configurable fogNear and fogMaxDensity (§8.2)
 */
export function createRetroCharacterMaterial(
  atlasTexture: THREE.Texture,
  blinkTexture: THREE.DataTexture,
  settings: RetroShaderSettings,
  fogHex: string,
  hasAlphaCutout = false,
): RetroMaterialBundle {
  const uniforms = {
    uRetroEnabled: { value: settings.enabled ? 1.0 : 0.0 },
    uVertexSnap: { value: settings.enabled && settings.vertexSnap ? 1.0 : 0.0 },
    uSnapGrid: { value: new THREE.Vector2(settings.snapGridX, settings.snapGridY) },
    uAffineUv: { value: settings.enabled && settings.affineUv ? 1.0 : 0.0 },
    uAffineStrength: { value: settings.affineStrength },
    uAffineClamp: { value: settings.affineClamp ?? 0.012 },
    uQuantize15Bit: { value: settings.enabled && settings.colorQuantize15Bit ? 1.0 : 0.0 },
    uBayerDither: { value: settings.enabled && settings.bayerDither ? 1.0 : 0.0 },
    uDitherMode: { value: (settings.ditherMode ?? 'bayer4x4') === 'ps1_hw4x4' ? 1.0 : 0.0 },
    uDistanceFog: { value: settings.enabled && settings.distanceFog ? 1.0 : 0.0 },
    uFogDensity: { value: settings.fogDensity },
    uFogNear: { value: settings.fogNear ?? 2.6 },
    uFogMaxDensity: { value: settings.fogMaxDensity ?? 0.85 },
    uFogColor: { value: new THREE.Color(fogHex) },
    uCelShading: { value: settings.enabled && settings.celShading ? 1.0 : 0.0 },
    uBlinkMap: { value: blinkTexture },
    uBlinkAmount: { value: 0.0 },
    uShadingMode: { value: 0.0 }, // 0 = textured, 1 = solid, 2 = unlit
  };

  const material = new THREE.MeshLambertMaterial({
    map: atlasTexture,
    vertexColors: true,
    flatShading: settings.enabled && settings.flatShading,
    side: THREE.DoubleSide,
    alphaTest: hasAlphaCutout ? 0.5 : 0.0,
    transparent: false,
  });

  const outlineMaterial = createCelOutlineMaterial(settings.celOutlineWidth ?? 0.0085);

  material.customProgramCacheKey = () =>
    `retrocraft-ps1-v3-${material.flatShading ? 'flat' : 'smooth'}-${hasAlphaCutout ? 'cut' : 'opa'}`;

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = `
      uniform float uRetroEnabled;
      uniform float uVertexSnap;
      uniform vec2 uSnapGrid;
      uniform float uAffineUv;
      // WebGL2 (GLSL ES 3.00) não tem 'noperspective': emula-se enviando uv*w e w;
      // a divisão por perspectiva do hardware cancela e o fragmento recupera a UV linear em tela.
      varying vec2 vAffineUv;
      varying float vAffineW;
      varying float vRetroDepth;
      ${shader.vertexShader}
    `.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      vRetroDepth = -mvPosition.z;
      vAffineW = gl_Position.w;
      #ifdef USE_MAP
        vAffineUv = vMapUv * gl_Position.w;
      #else
        vAffineUv = vec2(0.0);
      #endif
      if (uRetroEnabled > 0.5 && uVertexSnap > 0.5 && gl_Position.w > 0.0001) {
        vec2 grid = max(uSnapGrid, vec2(32.0));
        vec2 ndc = gl_Position.xy / gl_Position.w;
        vec2 snapped = floor(ndc * grid + 0.5) / grid;
        gl_Position.xy = snapped * gl_Position.w;
      }
      `,
    );

    shader.fragmentShader = `
      uniform float uRetroEnabled;
      uniform float uAffineUv;
      uniform float uAffineStrength;
      uniform float uAffineClamp;
      uniform float uQuantize15Bit;
      uniform float uBayerDither;
      uniform float uDitherMode;
      uniform float uDistanceFog;
      uniform float uFogDensity;
      uniform float uFogNear;
      uniform float uFogMaxDensity;
      uniform vec3 uFogColor;
      uniform float uCelShading;
      uniform sampler2D uBlinkMap;
      uniform float uBlinkAmount;
      uniform float uShadingMode;
      varying vec2 vAffineUv;
      varying float vAffineW;
      varying float vRetroDepth;

      float retroDitherOffset(vec2 fragCoord, float mode) {
        int gx = int(mod(fragCoord.x, 4.0));
        int gy = int(mod(fragCoord.y, 4.0));
        int idx = gy * 4 + gx;
        if (mode > 0.5) {
          float hw[16];
          hw[0] = -4.0; hw[1] =  0.0; hw[2] = -3.0; hw[3] =  1.0;
          hw[4] =  2.0; hw[5] = -2.0; hw[6] =  3.0; hw[7] = -1.0;
          hw[8] = -3.0; hw[9] =  1.0; hw[10]= -4.0; hw[11]=  0.0;
          hw[12]=  3.0; hw[13]= -1.0; hw[14]=  2.0; hw[15]= -2.0;
          for (int i = 0; i < 16; i++) {
            if (i == idx) return hw[i] / 255.0;
          }
          return 0.0;
        } else {
          float b[16];
          b[0] =  0.0; b[1] =  8.0; b[2] =  2.0; b[3] = 10.0;
          b[4] = 12.0; b[5] =  4.0; b[6] = 14.0; b[7] =  6.0;
          b[8] =  3.0; b[9] = 11.0; b[10]=  1.0; b[11]=  9.0;
          b[12]= 15.0; b[13]=  7.0; b[14]= 13.0; b[15]=  5.0;
          for (int i = 0; i < 16; i++) {
            if (i == idx) return (b[i] / 16.0 - 0.5) / 31.0;
          }
          return 0.0;
        }
      }
      ${shader.fragmentShader}
    `
      .replace(
        '#include <map_fragment>',
        `
        #ifdef USE_MAP
          vec2 finalUv = vMapUv;
          if (uRetroEnabled > 0.5 && uAffineUv > 0.5 && vAffineW > 0.0001) {
            vec2 delta = clamp(vAffineUv / vAffineW - vMapUv, vec2(-uAffineClamp), vec2(uAffineClamp));
            finalUv = vMapUv + delta * uAffineStrength;
          }
          vec4 sampledDiffuseColor = texture2D( map, finalUv );
          if (uBlinkAmount > 0.01 && finalUv.x < 0.25 && finalUv.y > 0.75) {
            vec2 faceUv = vec2(finalUv.x * 4.0, (finalUv.y - 0.75) * 4.0);
            vec4 blinkSample = texture2D( uBlinkMap, faceUv );
            if (blinkSample.a > 0.02 && uBlinkAmount >= (1.0 - blinkSample.a)) {
              sampledDiffuseColor.rgb = blinkSample.rgb;
            }
          }
          if (uShadingMode > 0.5 && uShadingMode < 1.5) {
            sampledDiffuseColor.rgb = vec3(0.76, 0.80, 0.85);
          }
          diffuseColor *= sampledDiffuseColor;
        #endif
        `,
      )
      .replace(
        '#include <dithering_fragment>',
        `
        #include <dithering_fragment>
        if (uShadingMode > 1.5) {
          gl_FragColor.rgb = diffuseColor.rgb;
        } else if (uRetroEnabled > 0.5 && uCelShading > 0.5) {
          float baseLuma = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.001);
          float litLuma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
          float shadeRatio = clamp(litLuma / baseLuma, 0.0, 1.35);
          float celStep = shadeRatio > 0.82 ? 1.05 : (shadeRatio > 0.44 ? 0.78 : 0.50);
          gl_FragColor.rgb = clamp(diffuseColor.rgb * celStep, 0.0, 1.0);
        }
        if (uRetroEnabled > 0.5 && uQuantize15Bit > 0.5) {
          float dOff = uBayerDither > 0.5 ? retroDitherOffset(gl_FragCoord.xy, uDitherMode) : 0.0;
          gl_FragColor.rgb = clamp(floor(clamp(gl_FragColor.rgb + dOff, 0.0, 1.0) * 31.0 + 0.5) / 31.0, 0.0, 1.0);
        }
        if (uRetroEnabled > 0.5 && uDistanceFog > 0.5) {
          float fogFactor = clamp((vRetroDepth - uFogNear) * uFogDensity, 0.0, uFogMaxDensity);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, fogFactor);
        }
        `,
      );
  };

  return {
    material,
    outlineMaterial,
    updateSettings: (next: RetroShaderSettings, nextFogHex: string) => {
      uniforms.uRetroEnabled.value = next.enabled ? 1.0 : 0.0;
      uniforms.uVertexSnap.value = next.enabled && next.vertexSnap ? 1.0 : 0.0;
      uniforms.uSnapGrid.value.set(next.snapGridX, next.snapGridY);
      uniforms.uAffineUv.value = next.enabled && next.affineUv ? 1.0 : 0.0;
      uniforms.uAffineStrength.value = next.affineStrength;
      uniforms.uAffineClamp.value = next.affineClamp ?? 0.012;
      uniforms.uQuantize15Bit.value = next.enabled && next.colorQuantize15Bit ? 1.0 : 0.0;
      uniforms.uBayerDither.value = next.enabled && next.bayerDither ? 1.0 : 0.0;
      uniforms.uDitherMode.value = (next.ditherMode ?? 'bayer4x4') === 'ps1_hw4x4' ? 1.0 : 0.0;
      uniforms.uDistanceFog.value = next.enabled && next.distanceFog ? 1.0 : 0.0;
      uniforms.uFogDensity.value = next.fogDensity;
      uniforms.uFogNear.value = next.fogNear ?? 2.6;
      uniforms.uFogMaxDensity.value = next.fogMaxDensity ?? 0.85;
      uniforms.uFogColor.value.set(nextFogHex);
      uniforms.uCelShading.value = next.enabled && next.celShading ? 1.0 : 0.0;

      if (outlineMaterial.userData.outlineUniforms?.uOutlineWidth) {
        outlineMaterial.userData.outlineUniforms.uOutlineWidth.value =
          next.celOutlineWidth ?? 0.0085;
      }

      const nextFlat = next.enabled && next.flatShading;
      if (material.flatShading !== nextFlat) {
        material.flatShading = nextFlat;
        material.needsUpdate = true;
      }
      if (material.map) {
        const filterCfg = resolveAtlasFilterConfig(next, hasAlphaCutout);
        applyResolvedTextureFilter(material.map, filterCfg);
        material.map.needsUpdate = true;
      }
    },
    updateMaps: (atlasTex: THREE.Texture, blinkTex: THREE.DataTexture) => {
      material.map = atlasTex;
      uniforms.uBlinkMap.value = blinkTex;
      material.needsUpdate = true;
    },
    setBlinkAmount: (amount: number) => {
      uniforms.uBlinkAmount.value = Math.max(0, Math.min(1, amount));
    },
    setShadingMode: (mode: ViewportShadingMode) => {
      uniforms.uShadingMode.value = mode === 'solid' ? 1.0 : mode === 'unlit' ? 2.0 : 0.0;
    },
  };
}
