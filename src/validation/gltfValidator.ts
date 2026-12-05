import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { LBS_WEIGHT_TOLERANCE } from '../rigging/skeleton';

export interface GlbValidationStats {
  byteLength: number;
  nodeCount: number;
  jointCount: number;
  socketNodeCount: number;
  vertexCount: number;
  triangleCount: number;
  animationNames: string[];
  maxWeightSumError: number;
  minIbmDeterminant: number;
  extensionsUsed: string[];
}

export interface GlbValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: GlbValidationStats;
}

export interface GlbRoundTripReport {
  passed: boolean;
  skinnedMeshCount: number;
  boneCount: number;
  socketNodeCount: number;
  vertexCount: number;
  triangleCount: number;
  animationClipNames: string[];
  retrocraftExtras: Record<string, unknown> | null;
  errors: string[];
}

interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  normalized?: boolean;
  count: number;
  type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4' | 'MAT2' | 'MAT3' | 'MAT4';
  min?: number[];
  max?: number[];
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  target?: number;
}

interface GltfJson {
  asset?: { version?: string; generator?: string };
  extensionsUsed?: string[];
  nodes?: Array<{
    name?: string;
    children?: number[];
    mesh?: number;
    skin?: number;
    extras?: Record<string, unknown>;
  }>;
  meshes?: Array<{
    name?: string;
    primitives: Array<{
      attributes: Record<string, number>;
      indices?: number;
      material?: number;
      mode?: number;
    }>;
  }>;
  skins?: Array<{
    joints: number[];
    inverseBindMatrices?: number;
    skeleton?: number;
  }>;
  animations?: Array<{
    name?: string;
    channels: Array<{
      sampler: number;
      target: { node?: number; path: string };
    }>;
    samplers: Array<{
      input: number;
      output: number;
      interpolation?: string;
    }>;
  }>;
  materials?: Array<{
    name?: string;
    extensions?: Record<string, unknown>;
  }>;
  accessors?: GltfAccessor[];
  bufferViews?: GltfBufferView[];
  buffers?: Array<{ byteLength: number }>;
}

const TYPE_COMPONENTS: Record<GltfAccessor['type'], number> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

const COMPONENT_BYTES: Record<number, number> = {
  5120: 1, // BYTE
  5121: 1, // UNSIGNED_BYTE
  5122: 2, // SHORT
  5123: 2, // UNSIGNED_SHORT
  5125: 4, // UNSIGNED_INT
  5126: 4, // FLOAT
};

function readAccessorValues(
  accessor: GltfAccessor,
  bufferViews: GltfBufferView[],
  binBytes: Uint8Array,
): Float64Array {
  const numComponents = TYPE_COMPONENTS[accessor.type] ?? 1;
  const compBytes = COMPONENT_BYTES[accessor.componentType] ?? 4;
  const totalValues = accessor.count * numComponents;
  const out = new Float64Array(totalValues);

  if (accessor.bufferView === undefined) return out;
  const bv = bufferViews[accessor.bufferView];
  if (!bv) return out;

  const baseOffset = (bv.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = bv.byteStride ?? numComponents * compBytes;
  const dv = new DataView(binBytes.buffer, binBytes.byteOffset, binBytes.byteLength);

  for (let i = 0; i < accessor.count; i++) {
    const elemOffset = baseOffset + i * stride;
    for (let c = 0; c < numComponents; c++) {
      const off = elemOffset + c * compBytes;
      let val = 0;
      switch (accessor.componentType) {
        case 5120:
          val = dv.getInt8(off);
          break;
        case 5121:
          val = dv.getUint8(off);
          break;
        case 5122:
          val = dv.getInt16(off, true);
          break;
        case 5123:
          val = dv.getUint16(off, true);
          break;
        case 5125:
          val = dv.getUint32(off, true);
          break;
        case 5126:
          val = dv.getFloat32(off, true);
          break;
      }
      out[i * numComponents + c] = val;
    }
  }
  return out;
}

function determinant4x4(m: Float64Array, offset: number): number {
  const m00 = m[offset + 0], m01 = m[offset + 1], m02 = m[offset + 2], m03 = m[offset + 3];
  const m10 = m[offset + 4], m11 = m[offset + 5], m12 = m[offset + 6], m13 = m[offset + 7];
  const m20 = m[offset + 8], m21 = m[offset + 9], m22 = m[offset + 10], m23 = m[offset + 11];
  const m30 = m[offset + 12], m31 = m[offset + 13], m32 = m[offset + 14], m33 = m[offset + 15];

  const b00 = m00 * m11 - m01 * m10;
  const b01 = m00 * m12 - m02 * m10;
  const b02 = m00 * m13 - m03 * m10;
  const b03 = m01 * m12 - m02 * m11;
  const b04 = m01 * m13 - m03 * m11;
  const b05 = m02 * m13 - m03 * m12;
  const b06 = m20 * m31 - m21 * m30;
  const b07 = m20 * m32 - m22 * m30;
  const b08 = m20 * m33 - m23 * m30;
  const b09 = m21 * m32 - m22 * m31;
  const b10 = m21 * m33 - m23 * m31;
  const b11 = m22 * m33 - m23 * m32;

  return b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
}

/**
 * In-repository glTF 2.0 binary (.glb) structural and numerical conformance validator (Spec R14).
 * Verifies GLB container chunks, bufferView bounds, accessor finiteness and min/max bounds,
 * JOINTS_0 bounds, WEIGHTS_0 normalization (1 ± 1e-5), invertible inverseBindMatrices,
 * monotonic animation time tracks across all 5 clips, and KHR_materials_unlit declarations.
 */
export function validateGlbBinary(glbBuffer: ArrayBuffer): GlbValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats: GlbValidationStats = {
    byteLength: glbBuffer.byteLength,
    nodeCount: 0,
    jointCount: 0,
    socketNodeCount: 0,
    vertexCount: 0,
    triangleCount: 0,
    animationNames: [],
    maxWeightSumError: 0,
    minIbmDeterminant: Infinity,
    extensionsUsed: [],
  };

  if (glbBuffer.byteLength < 20) {
    errors.push(`GLB buffer too small (${glbBuffer.byteLength} bytes).`);
    return { valid: false, errors, warnings, stats };
  }

  const dv = new DataView(glbBuffer);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  const totalLength = dv.getUint32(8, true);

  if (magic !== 0x46546c67) {
    errors.push(`Invalid GLB magic header: 0x${magic.toString(16)} (expected 0x46546c67 "glTF").`);
  }
  if (version !== 2) {
    errors.push(`Unsupported GLB version: ${version} (expected 2).`);
  }
  if (totalLength !== glbBuffer.byteLength) {
    errors.push(`GLB header byteLength (${totalLength}) does not match buffer (${glbBuffer.byteLength}).`);
  }

  const jsonChunkLen = dv.getUint32(12, true);
  const jsonChunkType = dv.getUint32(16, true);
  if (jsonChunkType !== 0x4e4f534a) {
    errors.push(`First GLB chunk is not JSON (0x${jsonChunkType.toString(16)}).`);
    return { valid: false, errors, warnings, stats };
  }
  if (20 + jsonChunkLen > glbBuffer.byteLength) {
    errors.push('JSON chunk exceeds GLB buffer length.');
    return { valid: false, errors, warnings, stats };
  }

  const jsonText = new TextDecoder().decode(new Uint8Array(glbBuffer, 20, jsonChunkLen));
  let gltf: GltfJson;
  try {
    gltf = JSON.parse(jsonText) as GltfJson;
  } catch (err) {
    errors.push(`Invalid JSON in GLB chunk 0: ${String(err)}`);
    return { valid: false, errors, warnings, stats };
  }

  const binHeaderOffset = 20 + jsonChunkLen;
  let binBytes = new Uint8Array(0);
  if (binHeaderOffset + 8 <= glbBuffer.byteLength) {
    const binChunkLen = dv.getUint32(binHeaderOffset, true);
    const binChunkType = dv.getUint32(binHeaderOffset + 4, true);
    if (binChunkType !== 0x004e4942) {
      errors.push(`Second GLB chunk is not BIN (0x${binChunkType.toString(16)}).`);
    } else if (binHeaderOffset + 8 + binChunkLen > glbBuffer.byteLength) {
      errors.push('BIN chunk exceeds GLB buffer length.');
    } else {
      binBytes = new Uint8Array(glbBuffer, binHeaderOffset + 8, binChunkLen);
    }
  } else {
    errors.push('Missing binary BIN chunk in GLB container.');
  }

  if (gltf.asset?.version !== '2.0') {
    errors.push(`Invalid glTF asset.version: "${String(gltf.asset?.version)}" (expected "2.0").`);
  }

  stats.extensionsUsed = gltf.extensionsUsed ?? [];
  const nodes = gltf.nodes ?? [];
  const bufferViews = gltf.bufferViews ?? [];
  const accessors = gltf.accessors ?? [];
  const meshes = gltf.meshes ?? [];
  const skins = gltf.skins ?? [];
  const animations = gltf.animations ?? [];
  const materials = gltf.materials ?? [];

  stats.nodeCount = nodes.length;
  stats.socketNodeCount = nodes.filter((n) => (n.name ?? '').startsWith('socket_')).length;

  // 1. Validate bufferViews
  for (let i = 0; i < bufferViews.length; i++) {
    const bv = bufferViews[i];
    const off = bv.byteOffset ?? 0;
    if (off < 0 || bv.byteLength <= 0 || off + bv.byteLength > binBytes.byteLength) {
      errors.push(
        `bufferView[${i}] out of BIN bounds (offset=${off}, length=${bv.byteLength}, bin=${binBytes.byteLength}).`,
      );
    }
  }

  // 2. Validate accessors (bounds, finiteness, and min/max consistency)
  for (let i = 0; i < accessors.length; i++) {
    const acc = accessors[i];
    const numComp = TYPE_COMPONENTS[acc.type];
    const compBytes = COMPONENT_BYTES[acc.componentType];
    if (!numComp || !compBytes) {
      errors.push(`accessor[${i}] has invalid type/componentType (${acc.type}/${acc.componentType}).`);
      continue;
    }
    if (acc.bufferView !== undefined) {
      const bv = bufferViews[acc.bufferView];
      if (!bv) {
        errors.push(`accessor[${i}] references missing bufferView ${acc.bufferView}.`);
        continue;
      }
      const stride = bv.byteStride ?? numComp * compBytes;
      const requiredBytes =
        (acc.byteOffset ?? 0) + Math.max(0, acc.count - 1) * stride + numComp * compBytes;
      if (requiredBytes > bv.byteLength) {
        errors.push(`accessor[${i}] exceeds bufferView[${acc.bufferView}] byteLength.`);
        continue;
      }
    }

    const values = readAccessorValues(acc, bufferViews, binBytes);
    for (let k = 0; k < values.length; k++) {
      if (!Number.isFinite(values[k])) {
        errors.push(`accessor[${i}] contains non-finite value at index ${k}.`);
        break;
      }
    }

    if (acc.min && acc.max && acc.count > 0 && acc.min.length === numComp && acc.max.length === numComp) {
      for (let c = 0; c < numComp; c++) {
        let actualMin = Infinity;
        let actualMax = -Infinity;
        for (let el = 0; el < acc.count; el++) {
          const v = values[el * numComp + c];
          if (v < actualMin) actualMin = v;
          if (v > actualMax) actualMax = v;
        }
        if (Math.abs(actualMin - acc.min[c]) > 1e-3 || Math.abs(actualMax - acc.max[c]) > 1e-3) {
          errors.push(
            `accessor[${i}] min/max mismatch on component ${c}: header=[${acc.min[c]}, ${acc.max[c]}] vs actual=[${actualMin}, ${actualMax}].`,
          );
        }
      }
    }
  }

  // 3. Validate skins & inverseBindMatrices
  let totalJoints = 0;
  for (let s = 0; s < skins.length; s++) {
    const skin = skins[s];
    totalJoints = Math.max(totalJoints, skin.joints.length);
    for (const jNode of skin.joints) {
      if (jNode < 0 || jNode >= nodes.length) {
        errors.push(`skin[${s}] references invalid joint node index ${jNode}.`);
      }
    }
    if (skin.inverseBindMatrices !== undefined) {
      const ibmAcc = accessors[skin.inverseBindMatrices];
      if (!ibmAcc || ibmAcc.type !== 'MAT4' || ibmAcc.count !== skin.joints.length) {
        errors.push(`skin[${s}] inverseBindMatrices accessor is invalid or count !== joints.length.`);
      } else {
        const ibmVals = readAccessorValues(ibmAcc, bufferViews, binBytes);
        for (let j = 0; j < skin.joints.length; j++) {
          const det = Math.abs(determinant4x4(ibmVals, j * 16));
          if (det < stats.minIbmDeterminant) stats.minIbmDeterminant = det;
          if (!Number.isFinite(det) || det < 1e-6) {
            errors.push(`skin[${s}] joint ${j} has singular/non-invertible inverseBindMatrix (|det|=${det}).`);
          }
        }
      }
    }
  }
  stats.jointCount = totalJoints;
  if (!Number.isFinite(stats.minIbmDeterminant)) stats.minIbmDeterminant = 0;

  // 4. Validate meshes, primitives, JOINTS_0, and WEIGHTS_0
  for (let m = 0; m < meshes.length; m++) {
    for (let p = 0; p < meshes[m].primitives.length; p++) {
      const prim = meshes[m].primitives[p];
      const posAccIdx = prim.attributes.POSITION;
      const normAccIdx = prim.attributes.NORMAL;
      const uvAccIdx = prim.attributes.TEXCOORD_0;
      const jointsAccIdx = prim.attributes.JOINTS_0;
      const weightsAccIdx = prim.attributes.WEIGHTS_0;

      if (posAccIdx === undefined || normAccIdx === undefined || uvAccIdx === undefined) {
        errors.push(`mesh[${m}].primitive[${p}] missing POSITION, NORMAL, or TEXCOORD_0.`);
        continue;
      }

      const posAcc = accessors[posAccIdx];
      stats.vertexCount += posAcc.count;

      if (prim.indices !== undefined) {
        const idxAcc = accessors[prim.indices];
        const idxVals = readAccessorValues(idxAcc, bufferViews, binBytes);
        stats.triangleCount += Math.floor(idxAcc.count / 3);
        for (let k = 0; k < idxVals.length; k++) {
          if (idxVals[k] < 0 || idxVals[k] >= posAcc.count) {
            errors.push(`mesh[${m}].primitive[${p}] index out of bounds: ${idxVals[k]} >= ${posAcc.count}.`);
            break;
          }
        }
      }

      if (jointsAccIdx !== undefined && weightsAccIdx !== undefined) {
        const jAcc = accessors[jointsAccIdx];
        const wAcc = accessors[weightsAccIdx];
        const jVals = readAccessorValues(jAcc, bufferViews, binBytes);
        const wVals = readAccessorValues(wAcc, bufferViews, binBytes);

        for (let v = 0; v < wAcc.count; v++) {
          const base = v * 4;
          const sum = wVals[base] + wVals[base + 1] + wVals[base + 2] + wVals[base + 3];
          const err = Math.abs(sum - 1.0);
          if (err > stats.maxWeightSumError) stats.maxWeightSumError = err;
          if (err > LBS_WEIGHT_TOLERANCE * 2) {
            errors.push(`Vertex ${v} WEIGHTS_0 sum deviation ${err} exceeds tolerance.`);
            break;
          }
          for (let c = 0; c < 4; c++) {
            const w = wVals[base + c];
            const jIdx = jVals[base + c];
            if (w > 0 && (jIdx < 0 || jIdx >= Math.max(1, totalJoints))) {
              errors.push(`Vertex ${v} JOINTS_0[${c}]=${jIdx} out of skin joint bounds [0, ${totalJoints - 1}].`);
              break;
            }
          }
        }
      } else {
        errors.push(`mesh[${m}].primitive[${p}] missing JOINTS_0 or WEIGHTS_0 skinning attributes.`);
      }
    }
  }

  // 5. Validate materials & KHR_materials_unlit declaration
  for (let i = 0; i < materials.length; i++) {
    const mat = materials[i];
    if (mat.extensions && Object.prototype.hasOwnProperty.call(mat.extensions, 'KHR_materials_unlit')) {
      if (!stats.extensionsUsed.includes('KHR_materials_unlit')) {
        errors.push(`material[${i}] uses KHR_materials_unlit but it is not declared in extensionsUsed.`);
      }
    }
  }

  // 6. Validate animations
  for (let a = 0; a < animations.length; a++) {
    const anim = animations[a];
    stats.animationNames.push(anim.name ?? `anim_${a}`);
    for (const ch of anim.channels) {
      if (ch.target.node === undefined || ch.target.node < 0 || ch.target.node >= nodes.length) {
        errors.push(`animation "${anim.name}" channel targets invalid node ${String(ch.target.node)}.`);
      }
    }
    for (let s = 0; s < anim.samplers.length; s++) {
      const samp = anim.samplers[s];
      const inAcc = accessors[samp.input];
      if (!inAcc) {
        errors.push(`animation "${anim.name}" sampler[${s}] input accessor missing.`);
        continue;
      }
      const times = readAccessorValues(inAcc, bufferViews, binBytes);
      for (let t = 1; t < times.length; t++) {
        if (times[t] < times[t - 1] - 1e-6) {
          errors.push(`animation "${anim.name}" sampler[${s}] timestamps are not monotonic at index ${t}.`);
          break;
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats,
  };
}

/**
 * Parses a binary .glb ArrayBuffer back through Three.js GLTFLoader (Spec R14 round-trip proof)
 * and verifies that the reconstructed SkinnedMesh, Skeleton, bone-parented sockets,
 * RetroCraft metadata extras, and 5 animation clips evaluate cleanly in Three.js AnimationMixer.
 */
export async function roundTripGlbWithThreeLoader(
  glbBuffer: ArrayBuffer,
): Promise<GlbRoundTripReport> {
  const errors: string[] = [];
  const loader = new GLTFLoader();

  const gltf = await new Promise<{
    scene: THREE.Group;
    animations: THREE.AnimationClip[];
  }>((resolve, reject) => {
    loader.parse(
      glbBuffer,
      '',
      (parsed) => resolve({ scene: parsed.scene, animations: parsed.animations }),
      (err) => reject(err),
    );
  });

  let skinnedMeshCount = 0;
  let boneCount = 0;
  let socketNodeCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;
  let retrocraftExtras: Record<string, unknown> | null = null;
  const skinnedMeshes: THREE.SkinnedMesh[] = [];

  gltf.scene.traverse((obj) => {
    if (obj.userData && typeof obj.userData.retrocraft === 'object' && obj.userData.retrocraft !== null) {
      retrocraftExtras = obj.userData.retrocraft as Record<string, unknown>;
    }
    if (obj.name.startsWith('socket_')) {
      socketNodeCount++;
    }
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      skinnedMeshCount++;
      skinnedMeshes.push(sm);
      if (sm.skeleton) {
        boneCount = Math.max(boneCount, sm.skeleton.bones.length);
      }
      const posAttr = sm.geometry.getAttribute('position');
      if (posAttr) vertexCount += posAttr.count;
      const idxAttr = sm.geometry.getIndex();
      if (idxAttr) triangleCount += Math.floor(idxAttr.count / 3);
      else if (posAttr) triangleCount += Math.floor(posAttr.count / 3);
    }
  });

  if (skinnedMeshCount === 0) {
    errors.push('No THREE.SkinnedMesh reconstructed by GLTFLoader.');
  }
  if (boneCount === 0) {
    errors.push('Reconstructed SkinnedMesh has 0 bones.');
  }
  if (!retrocraftExtras) {
    errors.push('Missing userData.retrocraft extras on reconstructed glTF scene.');
  }

  const animationClipNames = gltf.animations.map((c) => c.name);
  for (const expectedClip of ['idle', 'walk', 'run', 'jump', 'rest']) {
    if (!animationClipNames.includes(expectedClip)) {
      errors.push(`Missing expected animation clip "${expectedClip}" in GLTFLoader output.`);
    }
  }

  // Step AnimationMixer across each reconstructed clip and verify finite bone world matrices
  const mixer = new THREE.AnimationMixer(gltf.scene);
  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip);
    action.play();
    mixer.setTime(Math.min(0.25, clip.duration * 0.5));
    gltf.scene.updateMatrixWorld(true);
    for (const sm of skinnedMeshes) {
      sm.skeleton.update();
      for (const bone of sm.skeleton.bones) {
        for (let k = 0; k < 16; k++) {
          if (!Number.isFinite(bone.matrixWorld.elements[k])) {
            errors.push(`Non-finite bone.matrixWorld element during clip "${clip.name}" on bone "${bone.name}".`);
            break;
          }
        }
      }
    }
    action.stop();
  }

  return {
    passed: errors.length === 0,
    skinnedMeshCount,
    boneCount,
    socketNodeCount,
    vertexCount,
    triangleCount,
    animationClipNames,
    retrocraftExtras,
    errors,
  };
}
