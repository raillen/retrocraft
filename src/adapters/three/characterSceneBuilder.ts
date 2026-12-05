import * as THREE from 'three';
import { resolveCapsuleBoneIndex } from '../../collision/poseCollision';
import { resolveAtlasFilterConfig } from '../../domain/retroDither';
import type {
  AnimationClipId,
  BakedAnimationClip,
  BuiltCharacterAsset,
  ProceduralAtlasData,
  ProceduralMeshData,
  RetroShaderSettings,
} from '../../domain/types';
import {
  createAtlasCanvasTexture,
  createAtlasDataTexture,
  createBlinkFaceDataTexture,
  createRetroCharacterMaterial,
  type RetroMaterialBundle,
} from './ps1Material';

export interface BuiltThreeCharacter {
  rootGroup: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  outlineMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  rootBone: THREE.Bone;
  materialBundle: RetroMaterialBundle;
  texture: THREE.Texture;
  blinkTexture: THREE.DataTexture;
  wireframeMesh: THREE.SkinnedMesh;
  skeletonHelper: THREE.SkeletonHelper;
  socketNodes: Map<string, THREE.Object3D>;
  socketGizmos: THREE.Mesh[];
  colliderMeshes: THREE.Mesh[];
  activeGeometryLod: 0 | 1 | 2;
  setGeometryLod: (level: 0 | 1 | 2) => number;
  setCelOutlineVisible: (visible: boolean) => void;
  setSocketsVisible: (visible: boolean) => void;
  setCollidersVisible: (visible: boolean) => void;
  updateAtlasTextures: (
    atlas: ProceduralAtlasData,
    shaderOrNearest: RetroShaderSettings | boolean,
  ) => void;
  removeDiagnosticOverlays: () => void;
  clips: Record<AnimationClipId, THREE.AnimationClip>;
  dispose: () => void;
}

function createBufferGeometryFromMeshData(mesh: ProceduralMeshData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(mesh.uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(mesh.colors, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(mesh.skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(mesh.skinWeights, 4));
  geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Converts a pure BuiltCharacterAsset into a live Three.js SkinnedMesh,
 * Skeleton, AnimationClips, bone-parented named Socket nodes (R3),
 * 3-tier geometric LOD BufferGeometries (R15), inverted-hull Cel-Shading outline (§21.7),
 * animated SkinnedMesh wireframe, and bone-parented collision capsule overlays (R10).
 */
export function buildThreeCharacter(
  asset: BuiltCharacterAsset,
  fogHex: string,
  useCanvasTextureForExport = false,
): BuiltThreeCharacter {
  const { mesh, geometryLods, skeleton: compiledSkel, atlas, definition, morphology } = asset;

  // 1. BufferGeometries for LOD0, LOD1, LOD2 (R15)
  const lodMeshes: [ProceduralMeshData, ProceduralMeshData, ProceduralMeshData] = geometryLods
    ? [geometryLods.lod0, geometryLods.lod1, geometryLods.lod2]
    : [mesh, mesh, mesh];

  const lodGeometries: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry] = [
    createBufferGeometryFromMeshData(lodMeshes[0]),
    lodMeshes[1] === lodMeshes[0]
      ? createBufferGeometryFromMeshData(lodMeshes[0])
      : createBufferGeometryFromMeshData(lodMeshes[1]),
    lodMeshes[2] === lodMeshes[0]
      ? createBufferGeometryFromMeshData(lodMeshes[0])
      : createBufferGeometryFromMeshData(lodMeshes[2]),
  ];
  const geometry = lodGeometries[0];

  // 2. Material, procedural atlas texture & animated blink face map
  const filterCfg = resolveAtlasFilterConfig(definition.visual.shader, atlas.hasAlphaCutout);
  let activeTexture: THREE.Texture = useCanvasTextureForExport
    ? createAtlasCanvasTexture(atlas, filterCfg)
    : createAtlasDataTexture(atlas, filterCfg);
  let activeBlinkTexture: THREE.DataTexture = createBlinkFaceDataTexture(
    atlas.blinkFace,
    filterCfg.magFilter === 'nearest',
  );

  const materialBundle = createRetroCharacterMaterial(
    activeTexture,
    activeBlinkTexture,
    definition.visual.shader,
    fogHex,
    atlas.hasAlphaCutout,
  );

  // 3. Three.js Bone hierarchy matching compiledSkel exactly
  const boneById = new Map<string, THREE.Bone>();
  const threeBones: THREE.Bone[] = compiledSkel.bones.map((b) => {
    const bone = new THREE.Bone();
    bone.name = sanitizeTrackName(b.id);
    bone.position.set(b.localPosition[0], b.localPosition[1], b.localPosition[2]);
    boneById.set(b.id, bone);
    return bone;
  });

  for (let i = 0; i < compiledSkel.bones.length; i++) {
    const parentIdx = compiledSkel.bones[i].parentIndex;
    if (parentIdx >= 0 && threeBones[parentIdx]) {
      threeBones[parentIdx].add(threeBones[i]);
    }
  }

  const rootBone = threeBones[0];
  const skeleton = new THREE.Skeleton(threeBones);

  // 4. SkinnedMesh
  const skinnedMesh = new THREE.SkinnedMesh(geometry, materialBundle.material);
  skinnedMesh.name = `RetroCraft_${definition.presetId}`;
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;
  skinnedMesh.add(rootBone);

  const rootGroup = new THREE.Group();
  rootGroup.name = 'RetroCraftCharacterRoot';
  rootGroup.add(skinnedMesh);

  // 5. R3: Bone-parented Named Socket Empties + animated visual gizmos
  const socketNodes = new Map<string, THREE.Object3D>();
  const socketGizmos: THREE.Mesh[] = [];
  const socketGizmoGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const socketOccupiedMat = new THREE.MeshBasicMaterial({ color: 0x0f6858, depthTest: false });
  const socketFreeMat = new THREE.MeshBasicMaterial({ color: 0xd97706, depthTest: false });

  for (const sock of morphology.sockets) {
    const ownerBoneIdx = compiledSkel.idToIndex[sock.boneId];
    const ownerBoneSpec =
      ownerBoneIdx !== undefined ? compiledSkel.bones[ownerBoneIdx] : compiledSkel.bones[0];
    const parentBone = boneById.get(sock.boneId) ?? rootBone;

    const localX = sock.position[0] - ownerBoneSpec.head[0];
    const localY = sock.position[1] - ownerBoneSpec.head[1];
    const localZ = sock.position[2] - ownerBoneSpec.head[2];

    const empty = new THREE.Object3D();
    empty.name = `socket_${sock.id.replace(/[:/]/g, '_')}`;
    empty.position.set(localX, localY, localZ);
    empty.userData = {
      socketId: sock.id,
      role: sock.role,
      ownerNodeId: sock.ownerNodeId,
      boneId: sock.boneId,
      outward: [...sock.outward],
    };
    parentBone.add(empty);
    socketNodes.set(sock.id, empty);

    const isOccupied = sock.occupants.length > 0;
    const marker = new THREE.Mesh(
      socketGizmoGeo,
      isOccupied ? socketOccupiedMat : socketFreeMat,
    );
    marker.name = `socket_gizmo_${sock.id.replace(/[:/]/g, '_')}`;
    marker.visible = false;
    marker.renderOrder = 10;
    empty.add(marker);
    socketGizmos.push(marker);
  }

  // 5b. R10: Bone-parented anatomical Collision Capsule Inspector meshes
  const colliderMeshes: THREE.Mesh[] = [];
  const colliderGeos: THREE.BufferGeometry[] = [];
  const colliderMat = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    wireframe: true,
    transparent: true,
    opacity: 0.48,
    depthTest: false,
  });
  const upAxis = new THREE.Vector3(0, 1, 0);

  for (const cap of morphology.capsules) {
    const ownerBoneIdx = resolveCapsuleBoneIndex(cap, compiledSkel);
    const ownerBoneSpec = compiledSkel.bones[ownerBoneIdx] ?? compiledSkel.bones[0];
    const parentBone = threeBones[ownerBoneIdx] ?? rootBone;

    const la = new THREE.Vector3(
      cap.a[0] - ownerBoneSpec.head[0],
      cap.a[1] - ownerBoneSpec.head[1],
      cap.a[2] - ownerBoneSpec.head[2],
    );
    const lb = new THREE.Vector3(
      cap.b[0] - ownerBoneSpec.head[0],
      cap.b[1] - ownerBoneSpec.head[1],
      cap.b[2] - ownerBoneSpec.head[2],
    );
    const diff = lb.clone().sub(la);
    const segLen = diff.length();
    const mid = la.clone().add(lb).multiplyScalar(0.5);

    const capGeo = new THREE.CapsuleGeometry(cap.radius, Math.max(0.001, segLen), 4, 10);
    colliderGeos.push(capGeo);
    const capMesh = new THREE.Mesh(capGeo, colliderMat);
    capMesh.name = `collider_gizmo_${cap.id}`;
    capMesh.position.copy(mid);
    if (segLen > 1e-5) {
      const dir = diff.clone().normalize();
      capMesh.quaternion.setFromUnitVectors(upAxis, dir);
    }
    capMesh.visible = false;
    capMesh.renderOrder = 9;
    parentBone.add(capMesh);
    colliderMeshes.push(capMesh);
  }

  rootGroup.updateMatrixWorld(true);
  skinnedMesh.bind(skeleton);

  // 5c. Dossier §21.7: Inverted-hull Cel-Shaded outline SkinnedMesh (shares geometry + skeleton)
  const outlineMesh = new THREE.SkinnedMesh(geometry, materialBundle.outlineMaterial);
  outlineMesh.name = 'CelOutlineOverlay';
  outlineMesh.visible = Boolean(
    definition.visual.shader.enabled && definition.visual.shader.celShading,
  );
  outlineMesh.frustumCulled = false;
  outlineMesh.bind(skeleton, skinnedMesh.bindMatrix);
  rootGroup.add(outlineMesh);

  // 6. R10: Live animated SkinnedMesh wireframe overlay (shares geometry + skeleton, zero extra buffers!)
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x0f6858,
    wireframe: true,
    transparent: true,
    opacity: 0.34,
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const wireframeMesh = new THREE.SkinnedMesh(geometry, wireMat);
  wireframeMesh.visible = false;
  wireframeMesh.name = 'WireframeOverlay';
  wireframeMesh.frustumCulled = false;
  wireframeMesh.bind(skeleton, skinnedMesh.bindMatrix);
  rootGroup.add(wireframeMesh);

  // 7. Skeleton Helper overlay
  const skeletonHelper = new THREE.SkeletonHelper(skinnedMesh);
  skeletonHelper.visible = false;
  skeletonHelper.name = 'SkeletonOverlay';
  const skelMat = skeletonHelper.material as THREE.LineBasicMaterial;
  skelMat.depthTest = false;
  skelMat.transparent = true;
  skelMat.opacity = 0.85;
  rootGroup.add(skeletonHelper);

  const setGeometryLod = (level: 0 | 1 | 2): number => {
    const safeLevel: 0 | 1 | 2 = level === 1 ? 1 : level === 2 ? 2 : 0;
    const nextGeo = lodGeometries[safeLevel];
    if (skinnedMesh.geometry !== nextGeo) {
      skinnedMesh.geometry = nextGeo;
      wireframeMesh.geometry = nextGeo;
      outlineMesh.geometry = nextGeo;
    }
    builtHandle.activeGeometryLod = safeLevel;
    return lodMeshes[safeLevel].triangleCount;
  };

  const setCelOutlineVisible = (visible: boolean) => {
    outlineMesh.visible = visible;
  };

  const setSocketsVisible = (visible: boolean) => {
    for (const marker of socketGizmos) {
      marker.visible = visible;
    }
  };

  const setCollidersVisible = (visible: boolean) => {
    for (const capMesh of colliderMeshes) {
      capMesh.visible = visible;
    }
  };

  const removeDiagnosticOverlays = () => {
    rootGroup.remove(outlineMesh);
    rootGroup.remove(wireframeMesh);
    rootGroup.remove(skeletonHelper);
    for (const marker of socketGizmos) {
      marker.parent?.remove(marker);
    }
    for (const capMesh of colliderMeshes) {
      capMesh.parent?.remove(capMesh);
    }
  };

  // 8. Convert BakedAnimationClips to Three.js AnimationClips
  const clips = {} as Record<AnimationClipId, THREE.AnimationClip>;
  for (const clipId of ['rest', 'idle', 'walk', 'run', 'jump'] as AnimationClipId[]) {
    clips[clipId] = convertBakedClip(asset.clips[clipId]);
  }

  const builtHandle: BuiltThreeCharacter = {
    rootGroup,
    skinnedMesh,
    outlineMesh,
    skeleton,
    rootBone,
    materialBundle,
    texture: activeTexture,
    blinkTexture: activeBlinkTexture,
    wireframeMesh,
    skeletonHelper,
    socketNodes,
    socketGizmos,
    colliderMeshes,
    activeGeometryLod: 0,
    setGeometryLod,
    setCelOutlineVisible,
    setSocketsVisible,
    setCollidersVisible,
    updateAtlasTextures: (
      nextAtlas: ProceduralAtlasData,
      shaderOrNearest: RetroShaderSettings | boolean,
    ) => {
      const nextCfg =
        typeof shaderOrNearest === 'boolean'
          ? shaderOrNearest
          : resolveAtlasFilterConfig(shaderOrNearest, nextAtlas.hasAlphaCutout);
      const nextNearest = typeof nextCfg === 'boolean' ? nextCfg : nextCfg.magFilter === 'nearest';
      const nextTex = createAtlasDataTexture(nextAtlas, nextCfg);
      const nextBlink = createBlinkFaceDataTexture(nextAtlas.blinkFace, nextNearest);
      const oldTex = activeTexture;
      const oldBlink = activeBlinkTexture;
      activeTexture = nextTex;
      activeBlinkTexture = nextBlink;
      builtHandle.texture = nextTex;
      builtHandle.blinkTexture = nextBlink;
      materialBundle.updateMaps(nextTex, nextBlink);
      oldTex.dispose();
      oldBlink.dispose();
    },
    removeDiagnosticOverlays,
    clips,
    dispose: () => {
      for (const lg of lodGeometries) lg.dispose();
      wireMat.dispose();
      activeTexture.dispose();
      activeBlinkTexture.dispose();
      materialBundle.material.dispose();
      materialBundle.outlineMaterial.dispose();
      skeleton.dispose();
      socketGizmoGeo.dispose();
      socketOccupiedMat.dispose();
      socketFreeMat.dispose();
      colliderMat.dispose();
      for (const cg of colliderGeos) cg.dispose();
    },
  };

  return builtHandle;
}

function sanitizeTrackName(boneId: string): string {
  // Three.js PropertyBinding treats '/' and '.' specially; convert '/' to '__'
  return boneId.replace(/[/:.]/g, '__');
}

function convertBakedClip(clip: BakedAnimationClip): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = clip.tracks.map((t) => {
    const safeName = sanitizeTrackName(t.boneId);
    if (t.type === 'quaternion') {
      return new THREE.QuaternionKeyframeTrack(
        `${safeName}.quaternion`,
        Array.from(t.times),
        Array.from(t.values),
      );
    }
    return new THREE.VectorKeyframeTrack(
      `${safeName}.position`,
      Array.from(t.times),
      Array.from(t.values),
    );
  });
  return new THREE.AnimationClip(clip.id, clip.duration, tracks);
}
