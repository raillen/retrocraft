import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { buildThreeCharacter } from '../adapters/three/characterSceneBuilder';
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

function safeSlug(asset: BuiltCharacterAsset): string {
  const base = asset.definition.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${base || 'retrocraft'}-${asset.definition.seed.toLowerCase()}`;
}

/**
 * Exports a game-ready binary .glb containing SkinnedMesh, Skeleton,
 * embedded procedural PNG texture atlas, baked AnimationClips, and named Socket nodes (ADR-07).
 */
export async function exportCharacterGlb(asset: BuiltCharacterAsset): Promise<string> {
  const built = buildThreeCharacter(asset, '#e8edf2', true);
  // Remove diagnostic overlays from export root
  built.rootGroup.remove(built.wireframeMesh);
  built.rootGroup.remove(built.skeletonHelper);
  built.rootGroup.remove(built.socketGroup);

  // Use clean MeshStandardMaterial without custom GLSL hooks for maximum engine portability
  const exportMat = new THREE.MeshStandardMaterial({
    name: 'RetroCraftAtlasMaterial',
    map: built.texture,
    roughness: 0.82,
    metalness: 0.08,
    flatShading: asset.definition.visual.shader.enabled && asset.definition.visual.shader.flatShading,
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
  ];

  const exporter = new GLTFExporter();
  const filename = `${safeSlug(asset)}.glb`;

  try {
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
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

    triggerBlobDownload(new Blob([buffer], { type: 'model/gltf-binary' }), filename);
    return filename;
  } finally {
    exportMat.dispose();
    built.dispose();
  }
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
 * Exports the ADR-07 shader & hardware profile manifest for external engine integration (Godot, Unity, Unreal).
 */
export function exportShaderManifestJson(asset: BuiltCharacterAsset): string {
  const filename = `${safeSlug(asset)}-shader-manifest.json`;
  const manifest = {
    schemaVersion: '1.0.0',
    generator: 'RetroCraft Studio',
    character: {
      name: asset.definition.name,
      presetId: asset.definition.presetId,
      seed: asset.definition.seed,
      geometryHash: asset.geometryHash,
      atlasHash: asset.atlas.hash,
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
    retroShader: asset.definition.visual.shader,
    textureAtlas: {
      resolution: asset.atlas.width,
      filtering: asset.definition.visual.shader.nearestFilter ? 'nearest' : 'linear',
      colorSpace: 'sRGB',
      alphaMode: asset.atlas.hasAlphaCutout ? 'MASK' : 'OPAQUE',
      alphaCutoff: asset.atlas.hasAlphaCutout ? 0.5 : 0,
      regions: asset.atlas.regions,
    },
    sockets: asset.morphology.sockets.map((s) => ({
      id: s.id,
      role: s.role,
      ownerNodeId: s.ownerNodeId,
      position: s.position,
      outward: s.outward,
    })),
    animations: Object.values(asset.clips).map((c) => ({
      id: c.id,
      duration: c.duration,
      fps: c.fps,
    })),
  };

  triggerBlobDownload(
    new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json;charset=utf-8' }),
    filename,
  );
  return filename;
}

export function downloadDataUrlPng(dataUrl: string, asset: BuiltCharacterAsset): string {
  const filename = `${safeSlug(asset)}-studio.png`;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return filename;
}

/**
 * Safely parses an imported CharacterDefinition JSON recipe.
 */
export function parseImportedRecipeJson(rawText: string): CharacterDefinition {
  const parsed = JSON.parse(rawText) as Partial<CharacterDefinition>;
  if (
    !parsed ||
    parsed.schemaVersion !== '1.0.0' ||
    !Array.isArray(parsed.nodes) ||
    !parsed.proportions ||
    !parsed.facial ||
    !parsed.style ||
    !parsed.visual
  ) {
    throw new Error('Arquivo JSON incompatível com o esquema RetroCraft v1.0.0.');
  }
  return parsed as CharacterDefinition;
}
