import * as THREE from 'three';
import type {
  ProceduralAtlasData,
  ProceduralBlinkFaceData,
  RetroShaderSettings,
} from '../../domain/types';

export interface RetroMaterialUniforms {
  uRetroEnabled: { value: number };
  uVertexSnap: { value: number };
  uSnapGrid: { value: THREE.Vector2 };
  uAffineStrength: { value: number };
  uQuantize15Bit: { value: number };
  uBayerDither: { value: number };
  uDistanceFog: { value: number };
  uFogDensity: { value: number };
  uFogColor: { value: THREE.Color };
  uBlinkMap: { value: THREE.Texture };
  uBlinkAmount: { value: number };
}

export interface RetroMaterialBundle {
  material: THREE.MeshStandardMaterial;
  uniforms: RetroMaterialUniforms;
  updateSettings: (settings: RetroShaderSettings, fogHex: string) => void;
  updateMaps: (nextMap: THREE.Texture, nextBlinkMap: THREE.Texture) => void;
  setBlinkAmount: (amount: number) => void;
}

/**
 * Converts pure ProceduralAtlasData into a Three.js DataTexture.
 * Uses flipY = false so y = 0 maps to v = 0, matching generateProceduralAtlas().
 */
export function createAtlasDataTexture(
  atlas: ProceduralAtlasData,
  nearestFilter: boolean,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    new Uint8Array(atlas.rgba),
    atlas.width,
    atlas.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.generateMipmaps = !nearestFilter;
  tex.magFilter = nearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = nearestFilter ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts ProceduralBlinkFaceData (RGB = closed eyelid, A = vertical blink sweep threshold)
 * into a compact DataTexture matching the face UV quadrant [0..0.5] x [0.5..1.0].
 */
export function createBlinkFaceDataTexture(
  blinkFace: ProceduralBlinkFaceData,
  nearestFilter: boolean,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    new Uint8Array(blinkFace.rgba),
    blinkFace.width,
    blinkFace.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.magFilter = nearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = nearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a CanvasTexture copy of the procedural atlas for GLTFExporter embedding.
 */
export function createAtlasCanvasTexture(
  atlas: ProceduralAtlasData,
  nearestFilter: boolean,
): THREE.CanvasTexture {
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
  tex.flipY = true;
  tex.magFilter = nearestFilter ? THREE.NearestFilter : THREE.LinearFilter;
  tex.minFilter = nearestFilter ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a MeshStandardMaterial augmented with independent, toggleable PS1 retro shader
 * layers via onBeforeCompile (ADR-03). Preserves full Three.js SkinnedMesh skinning,
 * studio lighting, and exact semantic UV islands.
 */
export function createRetroCharacterMaterial(
  map: THREE.Texture,
  blinkMap: THREE.Texture,
  initialSettings: RetroShaderSettings,
  fogHex = '#e8edf2',
  hasAlphaCutout = false,
): RetroMaterialBundle {
  const uniforms: RetroMaterialUniforms = {
    uRetroEnabled: { value: initialSettings.enabled ? 1 : 0 },
    uVertexSnap: { value: initialSettings.vertexSnap ? 1 : 0 },
    uSnapGrid: { value: new THREE.Vector2(initialSettings.snapGridX, initialSettings.snapGridY) },
    uAffineStrength: { value: initialSettings.affineUv ? initialSettings.affineStrength : 0 },
    uQuantize15Bit: { value: initialSettings.colorQuantize15Bit ? 1 : 0 },
    uBayerDither: { value: initialSettings.bayerDither ? 1 : 0 },
    uDistanceFog: { value: initialSettings.distanceFog ? 1 : 0 },
    uFogDensity: { value: initialSettings.fogDensity },
    uFogColor: { value: new THREE.Color(fogHex) },
    uBlinkMap: { value: blinkMap },
    uBlinkAmount: { value: 0 },
  };

  const material = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.3,
    flatShading: initialSettings.enabled && initialSettings.flatShading,
    side: THREE.DoubleSide,
    alphaTest: hasAlphaCutout ? 0.5 : 0,
    transparent: false,
    depthWrite: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRetroEnabled = uniforms.uRetroEnabled;
    shader.uniforms.uVertexSnap = uniforms.uVertexSnap;
    shader.uniforms.uSnapGrid = uniforms.uSnapGrid;
    shader.uniforms.uAffineStrength = uniforms.uAffineStrength;
    shader.uniforms.uQuantize15Bit = uniforms.uQuantize15Bit;
    shader.uniforms.uBayerDither = uniforms.uBayerDither;
    shader.uniforms.uDistanceFog = uniforms.uDistanceFog;
    shader.uniforms.uFogDensity = uniforms.uFogDensity;
    shader.uniforms.uFogColor = uniforms.uFogColor;
    shader.uniforms.uBlinkMap = uniforms.uBlinkMap;
    shader.uniforms.uBlinkAmount = uniforms.uBlinkAmount;

    // Vertex Shader: PS1 clip-space vertex snapping & subtle affine UV warp using Three.js r176 MAP_UV
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uRetroEnabled;
        uniform float uVertexSnap;
        uniform vec2 uSnapGrid;
        uniform float uAffineStrength;
        varying vec3 vRetroAffineUv;
        varying float vRetroViewDepth;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vRetroViewDepth = -mvPosition.z;
        if (uRetroEnabled > 0.5 && uVertexSnap > 0.5) {
          float wSafe = max(abs(gl_Position.w), 0.0001);
          vec2 ndc = gl_Position.xy / wSafe;
          vec2 halfGrid = max(uSnapGrid * 0.5, vec2(40.0));
          ndc = floor(ndc * halfGrid + 0.5) / halfGrid;
          gl_Position.xy = ndc * wSafe;
        }
        #ifdef USE_MAP
          float affW = max(gl_Position.w, 0.25);
          vRetroAffineUv = vec3(vMapUv * affW, affW);
        #else
          vRetroAffineUv = vec3(0.0, 0.0, 1.0);
        #endif`,
      );

    // Fragment Shader: bounded affine UV jitter, 15-bit RGB quantization, Bayer 4x4 dithering, PS1 fog
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uRetroEnabled;
        uniform float uAffineStrength;
        uniform float uQuantize15Bit;
        uniform float uBayerDither;
        uniform float uDistanceFog;
        uniform float uFogDensity;
        uniform vec3 uFogColor;
        uniform sampler2D uBlinkMap;
        uniform float uBlinkAmount;
        varying vec3 vRetroAffineUv;
        varying float vRetroViewDepth;

        float retroBayer4x4(vec2 coord) {
          int x = int(mod(floor(coord.x), 4.0));
          int y = int(mod(floor(coord.y), 4.0));
          int idx = y * 4 + x;
          if (idx == 0) return 0.0 / 16.0;
          if (idx == 1) return 8.0 / 16.0;
          if (idx == 2) return 2.0 / 16.0;
          if (idx == 3) return 10.0 / 16.0;
          if (idx == 4) return 12.0 / 16.0;
          if (idx == 5) return 4.0 / 16.0;
          if (idx == 6) return 14.0 / 16.0;
          if (idx == 7) return 6.0 / 16.0;
          if (idx == 8) return 3.0 / 16.0;
          if (idx == 9) return 11.0 / 16.0;
          if (idx == 10) return 1.0 / 16.0;
          if (idx == 11) return 9.0 / 16.0;
          if (idx == 12) return 15.0 / 16.0;
          if (idx == 13) return 7.0 / 16.0;
          if (idx == 14) return 13.0 / 16.0;
          return 5.0 / 16.0;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec2 sampleUv = vMapUv;
          if (uRetroEnabled > 0.5 && uAffineStrength > 0.01) {
            // Subtle PS1 affine swim without crossing UV island padding
            vec2 affineUv = vRetroAffineUv.xy / max(vRetroAffineUv.z, 0.0001);
            vec2 uvDelta = clamp(affineUv - vMapUv, vec2(-0.012), vec2(0.012));
            sampleUv = clamp(vMapUv + uvDelta * uAffineStrength, vec2(0.002), vec2(0.998));
          }
          vec4 sampledDiffuseColor = texture2D( map, sampleUv );
          if (uBlinkAmount > 0.005 && sampleUv.x < 0.5 && sampleUv.y >= 0.5) {
            vec2 faceUv = vec2(sampleUv.x * 2.0, (sampleUv.y - 0.5) * 2.0);
            vec4 blinkSample = texture2D( uBlinkMap, faceUv );
            if (blinkSample.a > 0.015 && uBlinkAmount >= blinkSample.a) {
              // Convert sRGB closed eyelid color to linear space to match Three.js sampledDiffuseColor
              vec3 closedLin = pow(blinkSample.rgb, vec3(2.2));
              float edgeDist = uBlinkAmount - blinkSample.a;
              if (edgeDist < 0.13 && uBlinkAmount < 0.96) {
                closedLin *= mix(0.2, 1.0, edgeDist / 0.13);
              }
              sampledDiffuseColor.rgb = closedLin;
            }
          }
          diffuseColor *= sampledDiffuseColor;
          ${hasAlphaCutout ? 'if (!gl_FrontFacing) { diffuseColor.rgb *= 0.62; }' : ''}
        #endif`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        if (uRetroEnabled > 0.5) {
          if (uDistanceFog > 0.5) {
            float fogAmt = clamp((vRetroViewDepth - 2.6) * uFogDensity * 1.45, 0.0, 0.85);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, fogAmt);
          }
          if (uQuantize15Bit > 0.5) {
            float bayer = uBayerDither > 0.5 ? (retroBayer4x4(gl_FragCoord.xy * 0.5) - 0.5) / 31.0 : 0.0;
            vec3 q = clamp(gl_FragColor.rgb + vec3(bayer), 0.0, 1.0);
            gl_FragColor.rgb = floor(q * 31.0 + 0.5) / 31.0;
          }
        }`,
      );
  };

  material.customProgramCacheKey = () =>
    hasAlphaCutout ? 'retrocraft-ps1-standard-v4-blink-mask' : 'retrocraft-ps1-standard-v4-blink-opaque';

  const updateSettings = (settings: RetroShaderSettings, fogHexNext: string) => {
    uniforms.uRetroEnabled.value = settings.enabled ? 1 : 0;
    uniforms.uVertexSnap.value = settings.vertexSnap ? 1 : 0;
    uniforms.uSnapGrid.value.set(settings.snapGridX, settings.snapGridY);
    uniforms.uAffineStrength.value = settings.affineUv ? settings.affineStrength : 0;
    uniforms.uQuantize15Bit.value = settings.colorQuantize15Bit ? 1 : 0;
    uniforms.uBayerDither.value = settings.bayerDither ? 1 : 0;
    uniforms.uDistanceFog.value = settings.distanceFog ? 1 : 0;
    uniforms.uFogDensity.value = settings.fogDensity;
    uniforms.uFogColor.value.set(fogHexNext);

    const nextFlat = settings.enabled && settings.flatShading;
    if (material.flatShading !== nextFlat) {
      material.flatShading = nextFlat;
      material.needsUpdate = true;
    }

    if (material.map) {
      const nearest = settings.enabled && settings.nearestFilter;
      const nextMag = nearest ? THREE.NearestFilter : THREE.LinearFilter;
      const nextMin = nearest ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
      if (material.map.magFilter !== nextMag || material.map.minFilter !== nextMin) {
        material.map.generateMipmaps = !nearest;
        material.map.magFilter = nextMag;
        material.map.minFilter = nextMin;
        material.map.needsUpdate = true;
      }
      const activeBlink = uniforms.uBlinkMap.value;
      if (activeBlink && activeBlink.magFilter !== nextMag) {
        activeBlink.magFilter = nextMag;
        activeBlink.minFilter = nextMag;
        activeBlink.needsUpdate = true;
      }
    }
  };

  const updateMaps = (nextMap: THREE.Texture, nextBlinkMap: THREE.Texture) => {
    material.map = nextMap;
    uniforms.uBlinkMap.value = nextBlinkMap;
    material.needsUpdate = true;
  };

  const setBlinkAmount = (amount: number) => {
    uniforms.uBlinkAmount.value = Math.max(0, Math.min(1, amount));
  };

  return { material, uniforms, updateSettings, updateMaps, setBlinkAmount };
}
