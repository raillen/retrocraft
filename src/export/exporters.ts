import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { buildThreeCharacter } from '../adapters/three/characterSceneBuilder';
import { parseAndValidateRecipeJson } from '../domain/recipeValidation';
import { computeAtlasLodSpec, resolveAtlasFilterConfig } from '../domain/retroDither';
import type { BuiltCharacterAsset, CharacterDefinition } from '../domain/types';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Canonical CraftSuite export filename stem (Dossier §25.5):
 * `retrocraft-<bodyPlan>-<presetId>-<seed>`
 */
export function formatCraftSuiteSlug(asset: BuiltCharacterAsset): string {
  const bodyPlan = (asset.morphology.capabilities.bodyPlan ?? 'biped')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const preset = (asset.definition.presetId || 'custom')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const seed = (asset.definition.seed || 'seed')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `retrocraft-${bodyPlan || 'biped'}-${preset}-${seed}`;
}

function safeSlug(asset: BuiltCharacterAsset): string {
  return formatCraftSuiteSlug(asset);
}

export type GlbMaterialMode = 'standard' | 'unlit';

export interface GlbExportOptions {
  materialMode?: GlbMaterialMode;
  /** Embeds procedural PNG texture atlas via CanvasTexture (defaults to true in browser environments). */
  embedTexture?: boolean;
  /** Optional geometric LOD level to export (0 = full, 1 = mid, 2 = far; defaults to 0). */
  lodLevel?: 0 | 1 | 2;
}

export interface ExportMaterialSurface {
  roughness: number;
  metalness: number;
  source: 'recipe-slots' | 'default';
}

/**
 * Resolves aggregate PBR roughness/metalness for the single merged atlas material
 * from active per-slot material configs, avoiding hard-coded overrides when armor/leather
 * slots define explicit surface properties.
 */
export function resolveExportMaterialSurface(asset: BuiltCharacterAsset): ExportMaterialSurface {
  const mats = asset.definition.visual.materials;
  if (!mats) {
    return { roughness: 0.86, metalness: 0.06, source: 'default' };
  }
  const style = asset.definition.style;
  const activeChecks: Array<[keyof typeof mats, boolean]> = [
    ['top', style.top !== 'none'],
    ['bottom', style.bottom !== 'none'],
    ['footwear', style.footwear !== 'none'],
    ['gloves', style.gloves !== 'none'],
    ['belt', style.belt !== 'none'],
    ['cape', style.cape !== 'none'],
    ['neckwear', style.neckwear !== 'none'],
    ['helmet', style.helmet !== 'none'],
    ['eyewear', style.eyewear !== 'none'],
    ['faceMask', (style.faceMask ?? 'none') !== 'none'],
    ['earrings', (style.earrings ?? 'none') !== 'none'],
    ['pauldrons', style.pauldrons !== 'none'],
    ['backpack', style.backpack !== 'none'],
  ];

  let roughSum = 0;
  let roughCount = 0;
  let metalSum = 0;
  let metalCount = 0;
  for (const [slotId, isActive] of activeChecks) {
    if (!isActive) continue;
    const cfg = mats[slotId];
    if (!cfg) continue;
    if (typeof cfg.roughness === 'number' && Number.isFinite(cfg.roughness)) {
      roughSum += Math.min(1, Math.max(0.05, cfg.roughness));
      roughCount++;
    }
    if (typeof cfg.metallic === 'number' && Number.isFinite(cfg.metallic)) {
      metalSum += Math.min(1, Math.max(0, cfg.metallic));
      metalCount++;
    }
  }

  if (roughCount === 0 && metalCount === 0) {
    return { roughness: 0.86, metalness: 0.06, source: 'default' };
  }
  return {
    roughness: Number((roughCount > 0 ? roughSum / roughCount : 0.86).toFixed(3)),
    metalness: Number((metalCount > 0 ? metalSum / metalCount : 0.06).toFixed(3)),
    source: 'recipe-slots',
  };
}

/**
 * Builds a game-ready binary .glb ArrayBuffer containing SkinnedMesh, Skeleton,
 * vertex colors, optional embedded PNG texture atlas, baked AnimationClips (all 5 clips),
 * bone-parented named Socket empties (R3), and RetroCraft extras metadata (ADR-07 / R11).
 */
export async function buildGlbArrayBuffer(
  asset: BuiltCharacterAsset,
  options: GlbExportOptions = {},
): Promise<ArrayBuffer> {
  const materialMode: GlbMaterialMode = options.materialMode ?? 'standard';
  const hasDom = typeof document !== 'undefined';
  const embedTexture = options.embedTexture ?? hasDom;
  const surface = resolveExportMaterialSurface(asset);

  const built = buildThreeCharacter(asset, '#e8edf2', embedTexture && hasDom);
  const lodLevel: 0 | 1 | 2 = options.lodLevel ?? 0;
  built.setGeometryLod(lodLevel);
  // Remove diagnostic overlays while preserving bone-parented socket empties (R3)
  built.removeDiagnosticOverlays();

  const lod0Tris = asset.geometryLods?.lod0.triangleCount ?? asset.mesh.triangleCount;
  const lod1Tris = asset.geometryLods?.lod1.triangleCount ?? asset.mesh.triangleCount;
  const lod2Tris = asset.geometryLods?.lod2.triangleCount ?? asset.mesh.triangleCount;

  // Embed structured RetroCraft metadata into glTF root node extras
  built.rootGroup.userData = {
    retrocraft: {
      schemaVersion: '1.0.0',
      seed: asset.definition.seed,
      presetId: asset.definition.presetId,
      profileId: asset.profile.id,
      modelingTierId: asset.modelingTier.id,
      geometryHash: asset.geometryHash,
      atlasHash: asset.atlas.hash,
      materialMode,
      materialSurface: surface,
      socketCount: asset.morphology.sockets.length,
      lodLevel,
      geometryLodTriangles: [lod0Tris, lod1Tris, lod2Tris],
    },
  };

  const mapTex = embedTexture ? built.texture : null;
  const flatShading = asset.definition.visual.shader.enabled && asset.definition.visual.shader.flatShading;

  // Use portable glTF 2.0 materials (Standard PBR or KHR_materials_unlit) with vertexColors AO preserved
  const exportMat: THREE.Material =
    materialMode === 'unlit'
      ? new THREE.MeshBasicMaterial({
          name: 'RetroCraftUnlitAtlasMaterial',
          map: mapTex,
          vertexColors: true,
          side: THREE.DoubleSide,
          alphaTest: asset.atlas.hasAlphaCutout ? 0.5 : 0,
          transparent: false,
        })
      : new THREE.MeshStandardMaterial({
          name: 'RetroCraftAtlasMaterial',
          map: mapTex,
          vertexColors: true,
          roughness: surface.roughness,
          metalness: surface.metalness,
          flatShading,
          side: THREE.DoubleSide,
          alphaTest: asset.atlas.hasAlphaCutout ? 0.5 : 0,
          transparent: false,
        });
  built.skinnedMesh.material = exportMat;

  const animations = [
    built.clips.idle,
    built.clips.walk,
    built.clips.run,
    built.clips.jump,
    built.clips.rest,
  ];

  const exporter = new GLTFExporter();

  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        built.rootGroup,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(result);
          } else {
            reject(new Error('GLTFExporter did not return binary GLB ArrayBuffer.'));
          }
        },
        (err) => reject(err),
        {
          binary: true,
          animations,
          onlyVisible: true,
        },
      );
    });
  } finally {
    exportMat.dispose();
    built.dispose();
  }
}

/**
 * Exports a game-ready binary .glb containing SkinnedMesh, Skeleton,
 * embedded procedural PNG texture atlas, baked AnimationClips, and named Socket nodes (ADR-07).
 */
export async function exportCharacterGlb(
  asset: BuiltCharacterAsset,
  options: GlbExportOptions = {},
): Promise<string> {
  const modeSuffix = options.materialMode === 'unlit' ? '-unlit' : '';
  const filename = `${safeSlug(asset)}${modeSuffix}.glb`;
  const buffer = await buildGlbArrayBuffer(asset, options);
  triggerBlobDownload(new Blob([buffer], { type: 'model/gltf-binary' }), filename);
  return filename;
}

/**
 * Exports static bind-pose Wavefront .obj with semantic part groups, normals, and UVs.
 */
export function exportCharacterObj(asset: BuiltCharacterAsset): string {
  const { mesh, definition } = asset;
  const lines: string[] = [
    `# RetroCraft Studio OBJ Export`,
    `# Character: ${definition.name} (${definition.seed})`,
    `# Triangles: ${mesh.triangleCount} | Vertices: ${mesh.vertexCount}`,
    `o ${safeSlug(asset)}`,
  ];

  for (let i = 0; i < mesh.positions.length; i += 3) {
    lines.push(
      `v ${mesh.positions[i].toFixed(5)} ${mesh.positions[i + 1].toFixed(5)} ${mesh.positions[i + 2].toFixed(5)}`,
    );
  }
  for (let i = 0; i < mesh.uvs.length; i += 2) {
    lines.push(`vt ${mesh.uvs[i].toFixed(5)} ${mesh.uvs[i + 1].toFixed(5)}`);
  }
  for (let i = 0; i < mesh.normals.length; i += 3) {
    lines.push(
      `vn ${mesh.normals[i].toFixed(5)} ${mesh.normals[i + 1].toFixed(5)} ${mesh.normals[i + 2].toFixed(5)}`,
    );
  }

  for (const part of mesh.parts) {
    lines.push(`g ${part.id}`);
    const end = part.indexStart + part.indexCount;
    for (let i = part.indexStart; i < end; i += 3) {
      const a = mesh.indices[i] + 1;
      const b = mesh.indices[i + 1] + 1;
      const c = mesh.indices[i + 2] + 1;
      lines.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`);
    }
  }

  const filename = `${safeSlug(asset)}.obj`;
  triggerBlobDownload(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }), filename);
  return filename;
}

/**
 * Exports the procedural UV texture atlas as a crisp .png image.
 */
export function exportAtlasPng(asset: BuiltCharacterAsset): string {
  const { atlas } = asset;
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
  const filename = `${safeSlug(asset)}-atlas-${atlas.width}x${atlas.height}.png`;
  canvas.toBlob((blob) => {
    if (blob) triggerBlobDownload(blob, filename);
  }, 'image/png');
  return filename;
}

/**
 * Exports the versioned CharacterDefinition JSON recipe for 100% deterministic reproduction.
 */
export function exportRecipeJson(asset: BuiltCharacterAsset): string {
  const filename = `${safeSlug(asset)}-recipe.json`;
  const payload = JSON.stringify(asset.definition, null, 2);
  triggerBlobDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), filename);
  return filename;
}

/**
 * Builds the pure ADR-07 shader, atlas LOD (§23.2), and socket manifest payload for external engines.
 */
export function buildShaderManifest(asset: BuiltCharacterAsset) {
  const filterCfg = resolveAtlasFilterConfig(
    asset.definition.visual.shader,
    asset.atlas.hasAlphaCutout,
  );
  const atlasLod = computeAtlasLodSpec(
    asset.definition.visual.atlasResolution,
    asset.morphology.metrics.totalHeight,
    filterCfg.generateMipmaps,
  );

  const lod0Mesh = asset.geometryLods?.lod0 ?? asset.mesh;
  const lod1Mesh = asset.geometryLods?.lod1 ?? asset.mesh;
  const lod2Mesh = asset.geometryLods?.lod2 ?? asset.mesh;

  return {
    schemaVersion: '1.0.0',
    generator: 'RetroCraft Studio',
    character: {
      name: asset.definition.name,
      presetId: asset.definition.presetId,
      seed: asset.definition.seed,
      geometryHash: asset.geometryHash,
      atlasHash: asset.atlas.hash,
      totalHeightMeters: Number(asset.morphology.metrics.totalHeight.toFixed(4)),
      effectiveHeadsTall: Number(asset.morphology.metrics.effectiveHeadsTall.toFixed(3)),
    },
    profile: {
      id: asset.profile.id,
      name: asset.profile.name,
      modelingTierId: asset.modelingTier.id,
      modelingTierName: asset.modelingTier.name,
      triangleCount: asset.mesh.triangleCount,
      triangleBudgetMax: asset.modelingTier.triangleBudgetMax,
      boneCount: asset.skeleton.bones.length,
      socketCount: asset.morphology.sockets.length,
    },
    geometryLod: {
      lod0Triangles: lod0Mesh.triangleCount,
      lod1Triangles: lod1Mesh.triangleCount,
      lod2Triangles: lod2Mesh.triangleCount,
      tiers: [
        {
          level: 0 as const,
          triangleCount: lod0Mesh.triangleCount,
          vertexCount: lod0Mesh.vertexCount,
          maxDistanceMeters: 5,
        },
        {
          level: 1 as const,
          triangleCount: lod1Mesh.triangleCount,
          vertexCount: lod1Mesh.vertexCount,
          maxDistanceMeters: 15,
        },
        {
          level: 2 as const,
          triangleCount: lod2Mesh.triangleCount,
          vertexCount: lod2Mesh.vertexCount,
          maxDistanceMeters: null,
        },
      ],
    },
    retroShader: asset.definition.visual.shader,
    materialSurface: resolveExportMaterialSurface(asset),
    slotMaterials: asset.definition.visual.materials ?? {},
    textureAtlas: {
      resolution: asset.atlas.width,
      filtering: filterCfg.magFilter,
      minFilter: filterCfg.minFilter,
      mipmaps: filterCfg.generateMipmaps,
      anisotropy: filterCfg.anisotropy,
      lod: atlasLod,
      colorSpace: 'sRGB',
      alphaMode: asset.atlas.hasAlphaCutout ? 'MASK' : 'OPAQUE',
      alphaCutoff: asset.atlas.hasAlphaCutout ? 0.5 : 0,
      regions: asset.atlas.regions,
    },
    sockets: asset.morphology.sockets.map((s) => {
      const boneIdx = asset.skeleton.idToIndex[s.boneId];
      const bone = boneIdx !== undefined ? asset.skeleton.bones[boneIdx] : asset.skeleton.bones[0];
      return {
        id: s.id,
        role: s.role,
        ownerNodeId: s.ownerNodeId,
        boneId: s.boneId,
        position: s.position,
        localPosition: [
          Number((s.position[0] - bone.head[0]).toFixed(5)),
          Number((s.position[1] - bone.head[1]).toFixed(5)),
          Number((s.position[2] - bone.head[2]).toFixed(5)),
        ],
        outward: s.outward,
      };
    }),
    animations: Object.values(asset.clips).map((c) => ({
      id: c.id,
      duration: c.duration,
      fps: c.fps,
    })),
  };
}

/**
 * Exports the ADR-07 shader & hardware profile manifest for external engine integration (Godot, Unity, Unreal).
 */
export function exportShaderManifestJson(asset: BuiltCharacterAsset): string {
  const filename = `${safeSlug(asset)}-shader-manifest.json`;
  const manifest = buildShaderManifest(asset);

  triggerBlobDownload(
    new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json;charset=utf-8' }),
    filename,
  );
  return filename;
}

export function downloadDataUrlPng(
  dataUrl: string,
  asset: BuiltCharacterAsset,
  suffix = 'studio',
): string {
  const filename = `${safeSlug(asset)}-${suffix}.png`;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return filename;
}

/**
 * Safely parses and deeply validates an imported CharacterDefinition JSON recipe (R12).
 */
export function parseImportedRecipeJson(rawText: string): CharacterDefinition {
  return parseAndValidateRecipeJson(rawText);
}
