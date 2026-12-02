import * as THREE from 'three';
import type {
  AnimationClipId,
  BakedAnimationClip,
  BuiltCharacterAsset,
  ResolvedMorphology,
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
  skeleton: THREE.Skeleton;
  rootBone: THREE.Bone;
  materialBundle: RetroMaterialBundle;
  texture: THREE.Texture;
  blinkTexture: THREE.DataTexture;
  wireframeMesh: THREE.LineSegments;
  skeletonHelper: THREE.SkeletonHelper;
  socketGroup: THREE.Group;
  clips: Record<AnimationClipId, THREE.AnimationClip>;
  dispose: () => void;
}

/**
 * Converts a pure BuiltCharacterAsset into a live Three.js SkinnedMesh,
 * Skeleton, AnimationClips, named Socket nodes, and diagnostic overlays.
 */
export function buildThreeCharacter(
  asset: BuiltCharacterAsset,
  fogHex: string,
  useCanvasTextureForExport = false,
): BuiltThreeCharacter {
  const { mesh, skeleton: compiledSkel, atlas, definition, morphology } = asset;

  // 1. BufferGeometry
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

  // 2. Material, procedural atlas texture & animated blink face map
  const nearest = definition.visual.shader.enabled && definition.visual.shader.nearestFilter;
  const texture = useCanvasTextureForExport
    ? createAtlasCanvasTexture(atlas, nearest)
    : createAtlasDataTexture(atlas, nearest);
  const blinkTexture = createBlinkFaceDataTexture(atlas.blinkFace, nearest);

  const materialBundle = createRetroCharacterMaterial(
    texture,
    blinkTexture,
    definition.visual.shader,
    fogHex,
    atlas.hasAlphaCutout,
  );

  // 3. Three.js Bone hierarchy matching compiledSkel exactly
  const threeBones: THREE.Bone[] = compiledSkel.bones.map((b) => {
    const bone = new THREE.Bone();
    bone.name = sanitizeTrackName(b.id);
    bone.position.set(b.localPosition[0], b.localPosition[1], b.localPosition[2]);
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

  rootGroup.updateMatrixWorld(true);
  skinnedMesh.bind(skeleton);

  // 5. Named Socket Empties (attached to scene for ADR-07 GLB export & inspection)
  const socketsExportGroup = new THREE.Group();
  socketsExportGroup.name = 'Sockets';
  for (const sock of morphology.sockets) {
    const empty = new THREE.Object3D();
    empty.name = `socket_${sock.id.replace(/[:/]/g, '_')}`;
    empty.position.set(sock.position[0], sock.position[1], sock.position[2]);
    socketsExportGroup.add(empty);
  }
  rootGroup.add(socketsExportGroup);

  // 6. Wireframe diagnostic overlay (static bind mesh overlay; updates neatly on rebuild)
  const wireGeo = new THREE.WireframeGeometry(geometry);
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x0f6858,
    transparent: true,
    opacity: 0.42,
    depthTest: true,
  });
  const wireframeMesh = new THREE.LineSegments(wireGeo, wireMat);
  wireframeMesh.visible = false;
  wireframeMesh.name = 'WireframeOverlay';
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

  // 8. Visual Socket Markers overlay
  const socketGroup = createSocketGizmoGroup(morphology);
  socketGroup.visible = false;
  rootGroup.add(socketGroup);

  // 9. Convert BakedAnimationClips to Three.js AnimationClips
  const clips = {} as Record<AnimationClipId, THREE.AnimationClip>;
  for (const clipId of ['rest', 'idle', 'walk', 'run', 'jump'] as AnimationClipId[]) {
    clips[clipId] = convertBakedClip(asset.clips[clipId]);
  }

  const dispose = () => {
    geometry.dispose();
    wireGeo.dispose();
    wireMat.dispose();
    texture.dispose();
    blinkTexture.dispose();
    materialBundle.material.dispose();
    skeleton.dispose();
    socketGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    rootGroup,
    skinnedMesh,
    skeleton,
    rootBone,
    materialBundle,
    texture,
    blinkTexture,
    wireframeMesh,
    skeletonHelper,
    socketGroup,
    clips,
    dispose,
  };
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

function createSocketGizmoGroup(morph: ResolvedMorphology): THREE.Group {
  const group = new THREE.Group();
  group.name = 'SocketGizmos';

  const sphereGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const occupiedMat = new THREE.MeshBasicMaterial({ color: 0x0f6858, depthTest: false });
  const freeMat = new THREE.MeshBasicMaterial({ color: 0xd97706, depthTest: false });

  for (const sock of morph.sockets) {
    const isOccupied = sock.occupants.length > 0;
    const marker = new THREE.Mesh(sphereGeo, isOccupied ? occupiedMat : freeMat);
    marker.position.set(sock.position[0], sock.position[1], sock.position[2]);
    marker.renderOrder = 10;
    group.add(marker);
  }
  return group;
}
