import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateBlinkWeight, evaluateSingleBlinkCurve, SINGLE_BLINK_DURATION_SEC } from './animation/blink';
import {
  evaluateProceduralPose,
  resolveWalkCycleSpec,
  solveTwoBoneLegIK,
} from './animation/locomotion';
import { evaluatePoseCollisions, resolveCapsuleBoneIndex } from './collision/poseCollision';
import {
  buildGlbArrayBuffer,
  buildShaderManifest,
  formatCraftSuiteSlug,
  resolveExportMaterialSurface,
} from './export/exporters';
import { applyEraStyleToDraft, ERA_STYLE_PRESETS } from './domain/eraStyles';
import {
  enforceHeadgearConstraints,
  getAllowedFootwearForFootType,
  getHeadgearRimFraction,
  getHeadSlotLocks,
  isFaceMaskBlockedByHeadFamily,
  isFootwearAllowedForFootType,
  isFullHeadCovering,
  isHairBlockedByHeadFamily,
  resolveEffectiveFootType,
} from './domain/headgearRules';
import { CHARACTER_PRESETS, cloneCharacterDefinition, findPresetById, getPresetById } from './domain/presets';
import { createSeededStream, createSfc32Stream } from './domain/prng';
import { MODELING_TIERS, RENDER_PROFILES } from './domain/profiles';
import { randomizeCharacter } from './domain/randomize';
import { MAX_ANATOMY_NODES, parseAndValidateRecipeJson } from './domain/recipeValidation';
import {
  BAYER_4X4_MATRIX,
  PS1_HW_DITHER_4X4_MATRIX,
  computeAtlasLodSpec,
  evaluateDitherOffset,
  quantizeRgb555Channel,
  resolveAtlasFilterConfig,
} from './domain/retroDither';
import { LBS_WEIGHT_TOLERANCE } from './rigging/skeleton';
import { HEAD_PROPORTION_ARCHETYPES } from './morphology/proportions';
import {
  encodeOotFaceExpression,
  WALK_CYCLE_24FPS,
  type BackpackStyle,
  type BottomGarment,
  type ClothPattern,
  type EarringStyle,
  type EyeHighlightStyle,
  type EyeShape,
  type EyewearStyle,
  type FaceExpressionId,
  type FaceMaskStyle,
  type FootType,
  type HairStyle,
  type HeadFamily,
  type HelmetStyle,
  type ModelingTierId,
  type PupilStyle,
  type TopGarment,
} from './domain/types';
import { BODY_COMPOSITION_PRESETS } from './morphology/anatomicalSurface';
import {
  applyBodyPlan,
  hasExtraArmPair,
  toggleExtraArmPair,
  toggleHornPair,
  toggleTailNode,
} from './morphology/graph';
import { buildCharacter, clearBuildCharacterCache } from './pipeline/buildCharacter';
import {
  ATLAS_REGIONS,
  computeFaceUvEyes,
  computeMechanicalVisorBand,
  faceUvToLoft,
  SKELETAL_SKIN_SUBREGIONS,
} from './textures/atlasLayout';
import { yOfFaceV } from './geometry/skull';
import { roundTripGlbWithThreeLoader, validateGlbBinary } from './validation/gltfValidator';
import { validateBuiltAsset } from './validation/validator';

test('PRNG streams are strictly deterministic and namespace-isolated', () => {
  const a1 = createSeededStream('RC-A7K4M2', 'geometry', 'arm_upper_l', 'profile');
  const a2 = createSeededStream('RC-A7K4M2', 'geometry', 'arm_upper_l', 'profile');
  const b = createSeededStream('RC-A7K4M2', 'geometry', 'arm_lower_l', 'profile');

  for (let i = 0; i < 16; i++) {
    assert.equal(a1.next(), a2.next(), 'Same key must yield identical stream');
  }
  assert.notEqual(a1.seedInt, b.seedInt, 'Different stableNodeId must yield distinct stream');
});

test('All 14 curated presets build cleanly with zero errors, valid normals, acyclic rig, and normalized LBS weights', () => {
  assert.equal(CHARACTER_PRESETS.length, 14, 'Expected all 14 curated presets');
  for (const preset of CHARACTER_PRESETS) {
    const def = preset.create();
    const asset = buildCharacter(def);
    const v = asset.validation;

    assert.equal(v.nonFiniteValues, 0, `${preset.id}: non-finite values found`);
    assert.equal(v.degenerateTriangles, 0, `${preset.id}: degenerate triangles found`);
    assert.equal(v.errorCount, 0, `${preset.id}: validation errors: ${JSON.stringify(v.issues)}`);
    assert.ok(v.passed, `${preset.id}: validation must pass`);
    assert.ok(v.maxSkinWeightError <= LBS_WEIGHT_TOLERANCE, `${preset.id}: skin weights must sum to 1 ± ${LBS_WEIGHT_TOLERANCE}`);
    assert.ok(v.maxBoneInfluences <= 4, `${preset.id}: max 4 bone influences per vertex`);
    assert.ok(asset.mesh.triangleCount > 300, `${preset.id}: mesh should have sculpted geometry`);
    assert.ok(asset.skeleton.bones.length >= 12, `${preset.id}: skeleton should have full bone hierarchy`);
    assert.ok(
      asset.mesh.triangleCount <= asset.modelingTier.triangleBudgetMax,
      `${preset.id}: exceeded tier budget (${asset.mesh.triangleCount} > ${asset.modelingTier.triangleBudgetMax} for ${asset.modelingTier.id})`,
    );

    // Verify unit-length normals
    for (let i = 0; i < asset.mesh.normals.length; i += 3) {
      const len = Math.hypot(
        asset.mesh.normals[i],
        asset.mesh.normals[i + 1],
        asset.mesh.normals[i + 2],
      );
      assert.ok(Math.abs(len - 1) < 1e-3, `${preset.id}: non-unit normal (${len})`);
    }
  }
});

test('All 23 hairstyles (22 sculpted + none) build cleanly with zero errors and distinct geometry', () => {
  const styles: HairStyle[] = [
    'none',
    'buzz_cut',
    'short_crop',
    'messy_shag',
    'spiky_jrpg',
    'anime_swept',
    'curtain_part',
    'slick_back',
    'pompadour',
    'bob_cut',
    'layered_shoulder',
    'long_straight',
    'long_wavy',
    'ponytail_high',
    'ponytail_low',
    'twin_tails',
    'top_bun',
    'double_buns',
    'braid_back',
    'mohawk',
    'afro_puff',
    'dreadlocks',
    'long_mane',
  ];
  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 64; // fast unit sweep
  const hashes = new Set<string>();

  for (const hs of styles) {
    const def = cloneCharacterDefinition(base);
    def.facial.hairStyle = hs;
    const asset = buildCharacter(def);
    assert.equal(asset.validation.errorCount, 0, `hairStyle=${hs}: build errors`);
    assert.equal(asset.validation.nonFiniteValues, 0, `hairStyle=${hs}: non-finite values`);
    assert.equal(asset.validation.degenerateTriangles, 0, `hairStyle=${hs}: degenerate triangles`);
    hashes.add(asset.geometryHash);
  }
  assert.ok(hashes.size >= 20, `Expected distinct hair meshes across 23 styles, got ${hashes.size}`);
});

test('All head families, garments, eyewear, back items, and cloth patterns build without errors', () => {
  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 64;

  const families: HeadFamily[] = ['human', 'elf', 'orc', 'bovine', 'feline', 'reptilian', 'skeletal', 'mechanical'];
  for (const fam of families) {
    const def = cloneCharacterDefinition(base);
    def.facial.headFamily = fam;
    const asset = buildCharacter(def);
    assert.equal(asset.validation.errorCount, 0, `headFamily=${fam}`);
    assert.equal(asset.validation.degenerateTriangles, 0, `headFamily=${fam} degenerate`);
  }

  const tops: TopGarment[] = [
    'none', 'tshirt', 'tunic', 'shirt_collar', 'vest', 'jacket',
    'hoodie', 'sweater', 'tank_top', 'trench_coat', 'armor_cuirass',
    'chainmail', 'robe', 'crop_top', 'dress_casual', 'dress_long',
  ];
  const bottoms: BottomGarment[] = [
    'none', 'pants', 'cargo_pants', 'baggy_pants', 'shorts',
    'skirt_short', 'skirt_long', 'kilt', 'armor_greaves', 'loincloth',
  ];
  const helmets: HelmetStyle[] = [
    'none', 'knight_helm', 'helmet_sci_fi', 'open_helm', 'hood', 'wizard_hat',
    'beanie', 'beret', 'tophat', 'bandana', 'headband', 'cap', 'crown',
  ];
  const eyewear: EyewearStyle[] = [
    'none', 'glasses_round', 'glasses_rect', 'sunglasses', 'aviator', 'visor', 'eyepatch', 'monocle',
  ];
  const faceMasks: FaceMaskStyle[] = ['none', 'urban_mask', 'bandana_mask', 'tech_mask'];
  const earrings: EarringStyle[] = ['none', 'studs', 'hoops', 'drops'];
  const backs: BackpackStyle[] = [
    'none', 'adventurer_pack', 'quiver', 'shield_back', 'sword_back', 'jetpack', 'wings_bat', 'wings_angel',
  ];
  const patterns: ClothPattern[] = [
    'solid_shaded', 'woven_linen', 'quilted', 'striped', 'vertical_stripes', 'plaid',
    'polka', 'denim', 'knit', 'worn_leather', 'camo', 'center_emblem', 'ornate_trim',
    'herringbone', 'houndstooth', 'gingham', 'chevron', 'argyle', 'floral', 'stars',
    'marble', 'tie_dye', 'circuit', 'pinstripe', 'terrazzo', 'chainmail', 'scales',
  ];

  const maxLen = Math.max(
    tops.length,
    bottoms.length,
    helmets.length,
    eyewear.length,
    backs.length,
    patterns.length,
  );
  for (let i = 0; i < maxLen; i++) {
    const def = cloneCharacterDefinition(base);
    def.style.top = tops[i % tops.length];
    def.style.bottom = bottoms[i % bottoms.length];
    def.style.helmet = helmets[i % helmets.length];
    def.style.eyewear = eyewear[i % eyewear.length];
    def.style.faceMask = faceMasks[i % faceMasks.length];
    def.style.earrings = earrings[i % earrings.length];
    def.style.backpack = backs[i % backs.length];
    def.visual.clothPattern = patterns[i % patterns.length];
    enforceHeadgearConstraints(def);
    const asset = buildCharacter(def);
    assert.equal(asset.validation.errorCount, 0, `wardrobe combo #${i}`);
    assert.equal(asset.validation.nonFiniteValues, 0, `wardrobe combo #${i} non-finite`);
    assert.equal(asset.validation.degenerateTriangles, 0, `wardrobe combo #${i} degenerate`);
  }
});

test('Determinism & subgraph stability: facial/palette/accessory edits keep body hashes unchanged', () => {
  const baseDef = getPresetById('humanoid-ps1').create();
  const buildA = buildCharacter(baseDef);
  const buildB = buildCharacter(cloneCharacterDefinition(baseDef));

  assert.equal(buildA.geometryHash, buildB.geometryHash, 'Identical definitions must hash identically');
  assert.equal(buildA.atlas.hash, buildB.atlas.hash, 'Identical definitions must yield identical atlas');

  // Mutate facial expression, eye shape, scar, and backpack: body torso & arm limb geometry hashes must remain untouched
  const edited = cloneCharacterDefinition(baseDef);
  edited.visual.palette.eye = '#ff2244';
  edited.facial.eyeShape = 'cat';
  edited.facial.mouthStyle = 'fangs';
  edited.facial.scar = 'eye_slash';
  edited.style.backpack = 'wings_angel';
  const buildC = buildCharacter(edited);

  assert.equal(buildA.partHashes['body_torso'], buildC.partHashes['body_torso']);
  assert.equal(buildA.partHashes['limb_arm_upper_l'], buildC.partHashes['limb_arm_upper_l']);
  assert.notEqual(buildA.atlas.hash, buildC.atlas.hash);
});

test('ADR-01 & ADR-04: Four-arms creature creates 4 arm chains, 4 adapted sleeves, and zero cross-arm skin weight bleed', () => {
  const def = getPresetById('four-arm-monk').create();
  assert.equal(hasExtraArmPair(def.nodes), true);

  const asset = buildCharacter(def);
  assert.equal(asset.morphology.capabilities.armChainCount, 4);

  for (const armId of ['arm_upper_l', 'arm_upper_r', 'arm_lower_l', 'arm_lower_r']) {
    assert.ok(`${armId}/upper_arm` in asset.skeleton.idToIndex, `Missing ${armId}/upper_arm bone`);
    assert.ok(`${armId}/forearm` in asset.skeleton.idToIndex, `Missing ${armId}/forearm bone`);
    assert.ok(`${armId}/hand` in asset.skeleton.idToIndex, `Missing ${armId}/hand bone`);
  }

  const lowerLeftPart = asset.mesh.parts.find((p) => p.id === 'limb_arm_lower_l');
  assert.ok(lowerLeftPart, 'limb_arm_lower_l part must exist');
  if (!lowerLeftPart) return;
  const allowedBones = new Set([
    asset.skeleton.idToIndex['arm_lower_l/upper_arm'],
    asset.skeleton.idToIndex['arm_lower_l/forearm'],
    asset.skeleton.idToIndex['arm_lower_l/hand'],
  ]);
  for (let v = lowerLeftPart.vertexStart; v < lowerLeftPart.vertexStart + lowerLeftPart.vertexCount; v++) {
    for (let k = 0; k < 4; k++) {
      const w = asset.mesh.skinWeights[v * 4 + k];
      const bi = asset.mesh.skinIndices[v * 4 + k];
      if (w > 1e-6) {
        assert.ok(allowedBones.has(bi), `Cross-arm weight bleed detected on arm_lower_l (bone index ${bi})`);
      }
    }
  }

  assert.ok(
    asset.morphology.occupancyDiagnostics.some((d) => d.code === 'GARMENT_AUTO_BRANCHED'),
    'Four-arm tunic should report automatic garment sleeve branching',
  );
});

test('Occupancy conflict diagnostics trigger cleanly for helmet+horns and backpack+cape', () => {
  const def = getPresetById('humanoid-ps1').create();
  def.nodes = toggleHornPair(def.nodes, true);
  def.style.helmet = 'knight_helm';
  def.style.cape = 'long_cape';
  def.style.backpack = 'adventurer_pack';

  const asset = buildCharacter(def);
  const codes = new Set(asset.morphology.occupancyDiagnostics.map((d) => d.code));
  assert.ok(codes.has('OCCUPANCY_HELMET_HORNS'), 'Should detect helmet + horns conflict');
  assert.ok(codes.has('OCCUPANCY_BACK_OVERLAP'), 'Should detect backpack + cape conflict');

  const with4 = toggleExtraArmPair(def.nodes, true);
  assert.equal(with4.filter((n) => n.family === 'arm').length, 4);
  const backTo2 = toggleExtraArmPair(with4, false);
  assert.equal(backTo2.filter((n) => n.family === 'arm').length, 2);
});

test('Procedural locomotion evaluates finite normalized quaternions and animates all 4 arms distinctly', () => {
  const asset = buildCharacter(getPresetById('four-arm-monk').create());
  const walk0 = evaluateProceduralPose('walk', 0.25, asset.skeleton, asset.morphology.capabilities);
  const upperQ = walk0.boneRotations['arm_upper_l/upper_arm'];
  const lowerQ = walk0.boneRotations['arm_lower_l/upper_arm'];

  assert.ok(upperQ && lowerQ, 'Both upper and lower arm bones must receive rotations');
  const lenU = Math.hypot(upperQ[0], upperQ[1], upperQ[2], upperQ[3]);
  const lenL = Math.hypot(lowerQ[0], lowerQ[1], lowerQ[2], lowerQ[3]);
  assert.ok(Math.abs(lenU - 1) < 1e-4, 'Quaternion must be unit length');
  assert.ok(Math.abs(lenL - 1) < 1e-4, 'Quaternion must be unit length');
  assert.notEqual(
    Number(upperQ[0].toFixed(3)),
    Number(lowerQ[0].toFixed(3)),
    'Upper and lower arms should counter-phase rather than moving identically',
  );
});

test('Lock-aware deterministic randomizer respects locked parameter paths', () => {
  const base = getPresetById('humanoid-ps1').create();
  const locked = new Set(['proportions.height', 'facial.headFamily', 'visual.palette']);
  const rand1 = randomizeCharacter(base, 42, locked);
  const rand2 = randomizeCharacter(base, 42, locked);

  assert.equal(rand1.seed, rand2.seed);
  assert.equal(rand1.proportions.height, base.proportions.height);
  assert.equal(rand1.facial.headFamily, base.facial.headFamily);
  assert.equal(rand1.visual.palette.skin, base.visual.palette.skin);
  assert.notEqual(rand1.seed, base.seed);
});

test('Three modeling tiers (PS1 Autêntico, N64/Dreamcast, Retrô HD) scale topology cleanly within their triangle budgets', () => {
  const tiers: ModelingTierId[] = ['ps1-authentic', 'n64-dreamcast', 'retro-hd'];
  const counts: Record<string, number> = {};

  for (const tierId of tiers) {
    const def = getPresetById('humanoid-ps1').create();
    def.visual.modelingTier = tierId;
    def.visual.atlasResolution = 64;
    const asset = buildCharacter(def);

    assert.equal(asset.modelingTier.id, tierId);
    assert.equal(asset.validation.errorCount, 0, `${tierId}: errors ${JSON.stringify(asset.validation.issues)}`);
    assert.ok(asset.validation.passed, `${tierId}: validation should pass`);
    assert.ok(
      asset.mesh.triangleCount <= MODELING_TIERS[tierId].triangleBudgetMax,
      `${tierId}: exceeded tier budget (${asset.mesh.triangleCount} > ${MODELING_TIERS[tierId].triangleBudgetMax})`,
    );
    counts[tierId] = asset.mesh.triangleCount;
  }

  assert.ok(
    counts['ps1-authentic'] < counts['n64-dreamcast'] && counts['n64-dreamcast'] < counts['retro-hd'],
    `Expected strictly ascending tris across tiers, got ${JSON.stringify(counts)}`,
  );
  assert.ok(counts['retro-hd'] > 3800, `Retrô HD tier should surpass legacy 3800-tri cap (got ${counts['retro-hd']})`);
});

test('All 12 eye shapes, 10 pupil styles, 5 highlights, and blinkFace eyelid mask build cleanly', () => {
  const shapes: EyeShape[] = [
    'almond', 'round', 'sharp', 'anime_ps1', 'heroic', 'fox',
    'sleepy', 'doll', 'droopy', 'wide', 'narrow', 'cat',
  ];
  const pupils: PupilStyle[] = [
    'round', 'slit', 'ring', 'cross', 'star', 'heart', 'diamond', 'goat', 'void', 'cyber',
  ];
  const highlights: EyeHighlightStyle[] = ['dual', 'anime_sparkle', 'soft', 'ring', 'none'];

  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 128;

  for (let i = 0; i < shapes.length; i++) {
    const def = cloneCharacterDefinition(base);
    def.facial.eyeShape = shapes[i];
    def.facial.pupilStyle = pupils[i % pupils.length];
    def.facial.eyeHighlight = highlights[i % highlights.length];
    def.facial.irisSize = 0.9 + (i % 3) * 0.15;
    def.facial.eyelidOpenness = 0.8 + (i % 3) * 0.12;
    def.facial.eyeshadow = (i % 4) * 0.25;
    def.facial.eyeBags = (i % 3) * 0.3;
    def.facial.eyeGlow = i % 2 === 0 ? 0 : 0.45;
    const asset = buildCharacter(def);

    assert.equal(asset.validation.errorCount, 0, `eyeShape=${shapes[i]} error`);
    const bf = asset.atlas.blinkFace;
    assert.equal(bf.width, 64, 'blinkFace should match half atlas width (face quadrant)');
    assert.equal(bf.height, 64, 'blinkFace should match half atlas height (face quadrant)');

    let maskPixels = 0;
    for (let p = 3; p < bf.rgba.length; p += 4) {
      if (bf.rgba[p] > 0) maskPixels++;
    }
    assert.ok(maskPixels > 12, `eyeShape=${shapes[i]} should paint non-empty blinkFace aperture mask`);
  }

  // Zero-eye character must produce an empty blinkFace mask
  const faceless = cloneCharacterDefinition(base);
  faceless.facial.eyeCount = 0;
  const facelessAsset = buildCharacter(faceless);
  let facelessMask = 0;
  for (let p = 3; p < facelessAsset.atlas.blinkFace.rgba.length; p += 4) {
    if (facelessAsset.atlas.blinkFace.rgba[p] > 0) facelessMask++;
  }
  assert.equal(facelessMask, 0, 'eyeCount=0 must produce empty blinkFace mask');
});

test('Deterministic organic blink curve closes cleanly, peaks at 1.0, and supports forced blink preview', () => {
  assert.equal(evaluateSingleBlinkCurve(-0.1), 0);
  assert.equal(evaluateSingleBlinkCurve(0), 0);
  assert.equal(evaluateSingleBlinkCurve(0.08), 1, 'Hold window around 65–100ms must reach full closure (1.0)');
  assert.equal(evaluateSingleBlinkCurve(SINGLE_BLINK_DURATION_SEC + 0.01), 0);

  // Negative timeSec (auto-blink disabled) stays open unless forcedBlinkElapsed is active
  assert.equal(evaluateBlinkWeight(-1, 'natural', 0, null), 0);
  assert.equal(evaluateBlinkWeight(-1, 'natural', 0, 0.08), 1);

  // Sampling over 8 seconds with natural rate must produce at least one complete blink peak
  let maxWeight = 0;
  let openSamples = 0;
  for (let t = 0; t < 8.0; t += 0.02) {
    const w = evaluateBlinkWeight(t, 'natural', 42, null);
    assert.ok(w >= 0 && w <= 1, `Blink weight out of range: ${w}`);
    if (w > maxWeight) maxWeight = w;
    if (w < 0.01) openSamples++;
  }
  assert.ok(maxWeight > 0.95, `Expected full blink peak within 8s, got max=${maxWeight}`);
  assert.ok(openSamples > 300, 'Eyes should remain open most of the time between blinks');
});

// Helper: Pure-JS Linear Blend Skinning evaluator for animated deformation tests
function rotateVecByQuat(v: [number, number, number], q: [number, number, number, number]): [number, number, number] {
  const [vx, vy, vz] = v;
  const [qx, qy, qz, qw] = q;
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

function mulQuat(a: [number, number, number, number], b: [number, number, number, number]): [number, number, number, number] {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function evaluateSkinnedPositions(
  asset: ReturnType<typeof buildCharacter>,
  clipId: 'rest' | 'idle' | 'walk' | 'run' | 'jump',
  phase01: number,
): Float32Array {
  const pose = evaluateProceduralPose(clipId, phase01, asset.skeleton, asset.morphology.capabilities);
  const bones = asset.skeleton.bones;
  const worldPos: Array<[number, number, number]> = new Array(bones.length);
  const worldQuat: Array<[number, number, number, number]> = new Array(bones.length);

  for (let i = 0; i < bones.length; i++) {
    const b = bones[i];
    const localRot = pose.boneRotations[b.id] ?? [0, 0, 0, 1];
    const lp: [number, number, number] =
      b.role === 'pelvis'
        ? [
            b.localPosition[0] + pose.pelvisOffset[0],
            b.localPosition[1] + pose.pelvisOffset[1],
            b.localPosition[2] + pose.pelvisOffset[2],
          ]
        : [b.localPosition[0], b.localPosition[1], b.localPosition[2]];

    if (b.parentIndex < 0) {
      worldPos[i] = lp;
      worldQuat[i] = localRot;
    } else {
      const pq = worldQuat[b.parentIndex];
      const pp = worldPos[b.parentIndex];
      const rp = rotateVecByQuat(lp, pq);
      worldPos[i] = [pp[0] + rp[0], pp[1] + rp[1], pp[2] + rp[2]];
      worldQuat[i] = mulQuat(pq, localRot);
    }
  }

  const pos = asset.mesh.positions;
  const si = asset.mesh.skinIndices;
  const sw = asset.mesh.skinWeights;
  const out = new Float32Array(pos.length);
  const vCount = pos.length / 3;

  for (let v = 0; v < vCount; v++) {
    const vx = pos[v * 3];
    const vy = pos[v * 3 + 1];
    const vz = pos[v * 3 + 2];
    let ox = 0;
    let oy = 0;
    let oz = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw[v * 4 + k];
      if (w <= 1e-6) continue;
      const bi = si[v * 4 + k];
      const b = bones[bi];
      const rel: [number, number, number] = [vx - b.head[0], vy - b.head[1], vz - b.head[2]];
      const rot = rotateVecByQuat(rel, worldQuat[bi]);
      ox += w * (worldPos[bi][0] + rot[0]);
      oy += w * (worldPos[bi][1] + rot[1]);
      oz += w * (worldPos[bi][2] + rot[2]);
    }
    out[v * 3] = ox;
    out[v * 3 + 1] = oy;
    out[v * 3 + 2] = oz;
  }

  return out;
}

test('Capes anchor snugly over shoulders with front clasps/yoke and zero detached floating gap', () => {
  const capedPresets = CHARACTER_PRESETS.filter((p) => p.create().style.cape !== 'none');
  assert.ok(capedPresets.length >= 5, 'Expected multiple curated presets with capes');

  for (const preset of capedPresets) {
    const def = preset.create();
    def.visual.atlasResolution = 64;
    const asset = buildCharacter(def);
    const scaleH = asset.morphology.capabilities.totalHeight / 1.75;
    const pelvisY = asset.morphology.metrics.pelvisY;
    const torsoTopY = asset.morphology.metrics.torsoTopY;
    const torsoH = torsoTopY - pelvisY;

    const capePart = asset.mesh.parts.find((p) => p.id.startsWith('garment_cape_'));
    const bodyTorso = asset.mesh.parts.find((p) => p.id === 'body_torso');
    assert.ok(capePart && bodyTorso, `${preset.id}: expected cape and body_torso parts`);
    if (!capePart || !bodyTorso) continue;

    let frontAnchorVerts = 0;
    let maxCapeBackZAtShoulder = -Infinity;
    let minBodyBackZAtShoulder = Infinity;

    for (let v = bodyTorso.vertexStart; v < bodyTorso.vertexStart + bodyTorso.vertexCount; v++) {
      const y = asset.mesh.positions[v * 3 + 1];
      const z = asset.mesh.positions[v * 3 + 2];
      if (y >= pelvisY + torsoH * 0.8 && y <= torsoTopY) {
        if (z < minBodyBackZAtShoulder) minBodyBackZAtShoulder = z;
      }
    }

    for (let v = capePart.vertexStart; v < capePart.vertexStart + capePart.vertexCount; v++) {
      const y = asset.mesh.positions[v * 3 + 1];
      const z = asset.mesh.positions[v * 3 + 2];
      if (y >= pelvisY + torsoH * 0.72 && y <= torsoTopY + 0.05 * scaleH) {
        if (z > 0.04 * scaleH) frontAnchorVerts++;
        if (y >= pelvisY + torsoH * 0.84 && y <= pelvisY + torsoH * 0.91 && z < 0) {
          if (z > maxCapeBackZAtShoulder) maxCapeBackZAtShoulder = z;
        }
      }
    }

    assert.ok(
      frontAnchorVerts >= 16,
      `${preset.id}: cape must wrap over shoulders with front mantle/clasps (found ${frontAnchorVerts} front anchor vertices)`,
    );
    const backGap = minBodyBackZAtShoulder - maxCapeBackZAtShoulder;
    assert.ok(
      backGap < 0.055 * scaleH,
      `${preset.id}: cape shoulder back floats too far from body (gap=${backGap.toFixed(4)}m)`,
    );
  }
});

test('All 15 top garments have anatomically fitted necklines/collars bound to head_primary/neck without capsule blow-out', () => {
  const tops: TopGarment[] = [
    'tshirt',
    'tunic',
    'shirt_collar',
    'vest',
    'jacket',
    'hoodie',
    'sweater',
    'tank_top',
    'trench_coat',
    'armor_cuirass',
    'chainmail',
    'robe',
    'crop_top',
    'dress_casual',
    'dress_long',
  ];
  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 64;

  for (const top of tops) {
    const def = cloneCharacterDefinition(base);
    def.style.top = top;
    const asset = buildCharacter(def);
    const scaleH = asset.morphology.capabilities.totalHeight / 1.75;
    const torsoTopY = asset.morphology.metrics.torsoTopY;
    const neckBoneIdx = asset.skeleton.idToIndex['head_primary/neck'];
    assert.ok(neckBoneIdx !== undefined, 'head_primary/neck bone must exist');

    const topPart = asset.mesh.parts.find((p) => p.id === `garment_top_${top}`);
    assert.ok(topPart, `Missing garment_top_${top}`);
    if (!topPart) continue;

    let maxFrontLateralR = 0;
    let neckVerts = 0;
    let neckBoneBoundVerts = 0;

    for (let v = topPart.vertexStart; v < topPart.vertexStart + topPart.vertexCount; v++) {
      const x = asset.mesh.positions[v * 3];
      const y = asset.mesh.positions[v * 3 + 1];
      const z = asset.mesh.positions[v * 3 + 2];

      if (y >= torsoTopY - 0.002 * scaleH) {
        neckVerts++;
        // Exclude hoodie's rear draped cowl bulge when measuring front/lateral neck fit
        if (!(top === 'hoodie' && z < -0.05 * scaleH)) {
          const r = Math.hypot(x, z);
          if (r > maxFrontLateralR) maxFrontLateralR = r;
        }
        for (let k = 0; k < 4; k++) {
          if (
            asset.mesh.skinIndices[v * 4 + k] === neckBoneIdx &&
            asset.mesh.skinWeights[v * 4 + k] > 0.05
          ) {
            neckBoneBoundVerts++;
            break;
          }
        }
      }
    }

    assert.ok(neckVerts >= 8, `top=${top}: expected fitted neckline vertices near torsoTopY`);
    assert.ok(
      maxFrontLateralR < 0.118 * scaleH,
      `top=${top}: neckline too wide/unfitted (maxR=${maxFrontLateralR.toFixed(4)}m >= ${(0.118 * scaleH).toFixed(4)}m)`,
    );
    assert.ok(
      neckBoneBoundVerts >= 6,
      `top=${top}: neckline/collar must bind to head_primary/neck (found ${neckBoneBoundVerts} verts)`,
    );
  }
});

test('Belts clear top and bottom garments across rest, walk, run, and jump without dynamic interpenetration', () => {
  const beltedPresets = CHARACTER_PRESETS.filter((p) => p.create().style.belt !== 'none');
  assert.ok(beltedPresets.length >= 8, 'Expected belted presets');

  const poses: Array<{ clip: 'rest' | 'walk' | 'run' | 'jump'; phase: number }> = [
    { clip: 'rest', phase: 0 },
    { clip: 'walk', phase: 0.25 },
    { clip: 'run', phase: 0.25 },
    { clip: 'run', phase: 0.75 },
    { clip: 'jump', phase: 0.12 },
  ];

  for (const preset of beltedPresets) {
    const def = preset.create();
    def.visual.atlasResolution = 64;
    const asset = buildCharacter(def);
    const scaleH = asset.morphology.capabilities.totalHeight / 1.75;
    const pelvisY = asset.morphology.metrics.pelvisY;
    const torsoH = asset.morphology.metrics.torsoTopY - pelvisY;
    const beltY = pelvisY + torsoH * 0.2;
    const beltHalfH = (def.style.belt === 'sash' ? 0.044 : 0.03) * scaleH;

    const beltPart = asset.mesh.parts.find((p) => p.id.startsWith('accessory_belt_'));
    const garmentParts = asset.mesh.parts.filter(
      (p) => p.id.startsWith('garment_top_') || p.id.startsWith('garment_bottom_'),
    );
    assert.ok(beltPart, `${preset.id}: expected belt part`);
    if (!beltPart || garmentParts.length === 0) continue;

    // Compare belt & garment vertices within the matched mid-belt slice (|y - beltY| <= 0.35 * beltHalfH)
    // so conical waist tapers (e.g. wide hip -> narrow waist) are tested apples-to-apples at the same height.
    const sliceTol = beltHalfH * 0.55;
    const beltVerts: number[] = [];
    for (let v = beltPart.vertexStart; v < beltPart.vertexStart + beltPart.vertexCount; v++) {
      const y = asset.mesh.positions[v * 3 + 1];
      if (Math.abs(y - beltY) <= sliceTol) {
        beltVerts.push(v);
      }
    }
    const torsoBoneSet = new Set(
      asset.skeleton.bones
        .filter((b) => b.nodeId === 'torso_main')
        .map((b) => b.index),
    );
    const clothVerts: number[] = [];
    for (const gp of garmentParts) {
      for (let v = gp.vertexStart; v < gp.vertexStart + gp.vertexCount; v++) {
        const y = asset.mesh.positions[v * 3 + 1];
        const primaryBone = asset.mesh.skinIndices[v * 4];
        if (Math.abs(y - beltY) <= sliceTol && torsoBoneSet.has(primaryBone)) {
          clothVerts.push(v);
        }
      }
    }
    assert.ok(beltVerts.length >= 8, `${preset.id}: expected belt strap vertices at beltY`);
    if (clothVerts.length === 0) continue;

    for (const sample of poses) {
      const skinned = evaluateSkinnedPositions(asset, sample.clip, sample.phase);

      // Compute true posed waist centroid from symmetric torso cloth vertices (unaffected by asymmetric sash tail)
      let cx = 0;
      let cz = 0;
      for (const v of clothVerts) {
        cx += skinned[v * 3];
        cz += skinned[v * 3 + 2];
      }
      cx /= clothVerts.length;
      cz /= clothVerts.length;

      // Build sorted angular loop of the belt's mid-ring vertices around (cx, cz)
      // (keeping the inner envelope per unique angle so buckles/pouches outside the strap don't mask strap clearance)
      const beltPts: Array<{ ang: number; r: number }> = [];
      for (const v of beltVerts) {
        const dx = skinned[v * 3] - cx;
        const dz = skinned[v * 3 + 2] - cz;
        beltPts.push({ ang: Math.atan2(dz, dx), r: Math.hypot(dx, dz) });
      }
      beltPts.sort((a, b) => a.ang - b.ang);

      // Deduplicate closely-spaced seam/buckle angles keeping minimum radius (the strap surface itself)
      const loop: Array<{ ang: number; r: number }> = [];
      for (const pt of beltPts) {
        if (loop.length > 0 && Math.abs(pt.ang - loop[loop.length - 1].ang) < 0.04) {
          if (pt.r < loop[loop.length - 1].r) loop[loop.length - 1].r = pt.r;
        } else {
          loop.push({ ...pt });
        }
      }
      assert.ok(loop.length >= 6, `${preset.id}: expected closed belt polygon loop`);

      const evalBeltRadiusAt = (ang: number): number => {
        const n = loop.length;
        for (let i = 0; i < n; i++) {
          const a = loop[i];
          const b = loop[(i + 1) % n];
          const bAng = i === n - 1 ? b.ang + Math.PI * 2 : b.ang;
          const qAng = ang < loop[0].ang ? ang + Math.PI * 2 : ang;
          if (qAng >= a.ang && qAng <= bAng) {
            const span = Math.max(1e-5, bAng - a.ang);
            const t = (qAng - a.ang) / span;
            return a.r + (b.r - a.r) * t;
          }
        }
        return loop[0].r;
      };

      for (const v of clothVerts) {
        const dx = skinned[v * 3] - cx;
        const dz = skinned[v * 3 + 2] - cz;
        const rCloth = Math.hypot(dx, dz);
        const ang = Math.atan2(dz, dx);
        const rBelt = evalBeltRadiusAt(ang);
        assert.ok(
          rBelt >= rCloth + 0.002 * scaleH,
          `${preset.id} [${sample.clip}@${sample.phase}] ang=${ang.toFixed(2)}: clothing clips belt (beltR=${rBelt.toFixed(4)}m < clothR=${rCloth.toFixed(4)}m)`,
        );
      }
    }
  }
});

test('Full-head helmets (knight_helm, helmet_sci_fi) block eyewear, masks, earrings, hair, and facial hair', () => {
  for (const fullHelm of ['knight_helm', 'helmet_sci_fi'] as const) {
    assert.equal(isFullHeadCovering(fullHelm), true);
    const def = getPresetById('humanoid-ps1').create();
    def.visual.atlasResolution = 64;
    def.facial.hairStyle = 'spiky_jrpg';
    def.facial.facialHair = 'full_beard';
    def.style.eyewear = 'visor';
    def.style.faceMask = 'tech_mask';
    def.style.earrings = 'hoops';
    def.style.helmet = fullHelm;

    const locks = getHeadSlotLocks(def.style);
    assert.equal(locks.fullHeadActive, true);
    assert.equal(locks.eyewearLocked, true);
    assert.equal(locks.faceMaskLocked, true);
    assert.equal(locks.earringsLocked, true);
    assert.equal(locks.hairLocked, true);

    // Even before calling enforceHeadgearConstraints, geometry layer must suppress eyewear/mask/earrings/hair
    const assetRaw = buildCharacter(def);
    assert.equal(
      assetRaw.mesh.parts.some((p) => p.id.startsWith('hair_')),
      false,
      `${fullHelm} must suppress all hair geometry`,
    );
    assert.equal(
      assetRaw.mesh.parts.some((p) => p.id.startsWith('accessory_eyewear_')),
      false,
      `${fullHelm} must suppress eyewear geometry`,
    );
    assert.equal(
      assetRaw.mesh.parts.some((p) => p.id.startsWith('accessory_facemask_')),
      false,
      `${fullHelm} must suppress faceMask geometry`,
    );
    assert.equal(
      assetRaw.mesh.parts.some((p) => p.id.startsWith('accessory_earrings_')),
      false,
      `${fullHelm} must suppress earrings geometry`,
    );

    enforceHeadgearConstraints(def);
    assert.equal(def.style.eyewear, 'none');
    assert.equal(def.style.faceMask, 'none');
    assert.equal(def.style.earrings, 'none');
  }
});

test('Crown-covering hats tuck/contain volumetric hair strictly inside hat cavity with zero crown poke-through', () => {
  const crownHats: HelmetStyle[] = ['open_helm', 'wizard_hat', 'beanie', 'cap', 'beret', 'tophat'];
  const bigHairs: HairStyle[] = ['spiky_jrpg', 'afro_puff', 'bob_cut', 'ponytail_high', 'mohawk'];

  for (const hat of crownHats) {
    for (const hs of bigHairs) {
      const def = getPresetById('humanoid-ps1').create();
      def.visual.atlasResolution = 64;
      def.facial.hairStyle = hs;
      def.style.helmet = hat;
      const asset = buildCharacter(def);

      assert.equal(asset.validation.errorCount, 0, `hat=${hat}, hair=${hs}`);

      const hairPart = asset.mesh.parts.find((p) => p.id.startsWith('hair_'));
      const hatPart = asset.mesh.parts.find((p) => p.id.startsWith('accessory_helmet_'));
      assert.ok(hatPart, `Missing hat part for ${hat}`);
      if (!hairPart || !hatPart) continue;

      const headY = asset.morphology.metrics.headCenterY;
      const headRy = asset.morphology.metrics.headRadiusY;
      const headMaxHoriz = Math.max(
        asset.morphology.metrics.headRadiusX,
        asset.morphology.metrics.headRadiusZ,
      );
      const rimY = headY + getHeadgearRimFraction(hat) * headRy;

      // Measure hat upper dome radial envelope above rimY + small margin
      let minHatUpperR = Infinity;
      let maxHatUpperR = 0;
      for (let v = hatPart.vertexStart; v < hatPart.vertexStart + hatPart.vertexCount; v++) {
        const x = asset.mesh.positions[v * 3];
        const y = asset.mesh.positions[v * 3 + 1];
        const z = asset.mesh.positions[v * 3 + 2];
        if (y >= rimY + 0.01 && y <= headY + headRy * 0.95) {
          const r = Math.hypot(x, z);
          if (r > 0.04) {
            if (r < minHatUpperR) minHatUpperR = r;
            if (r > maxHatUpperR) maxHatUpperR = r;
          }
        }
      }

      // Check hair vertices clearly inside the crown zone (above rimY + 0.02) stay compact inside the skull/hat
      let maxHairCrownR = 0;
      for (let v = hairPart.vertexStart; v < hairPart.vertexStart + hairPart.vertexCount; v++) {
        const x = asset.mesh.positions[v * 3];
        const y = asset.mesh.positions[v * 3 + 1];
        const z = asset.mesh.positions[v * 3 + 2];
        if (y >= rimY + 0.02) {
          const r = Math.hypot(x, z);
          if (r > maxHairCrownR) maxHairCrownR = r;
        }
      }

      const skullR = headMaxHoriz * 1.04;
      assert.ok(
        maxHairCrownR <= skullR,
        `hat=${hat} + hair=${hs}: hair crown radius ${maxHairCrownR.toFixed(4)}m exceeds safe inner skull limit ${skullR.toFixed(4)}m`,
      );
    }
  }
});

test('Skirts and kilts wrap cleanly around pelvis hips without triangular skin poke-through', () => {
  for (const bottom of ['skirt_short', 'skirt_long', 'kilt'] as const) {
    const def = getPresetById('humanoid-ps1').create();
    def.visual.atlasResolution = 64;
    def.proportions.hipWidth = 1.2;
    def.style.top = 'crop_top';
    def.style.bottom = bottom;
    const asset = buildCharacter(def);
    assert.equal(asset.validation.errorCount, 0, `bottom=${bottom}`);

    const skirtPart = asset.mesh.parts.find((p) => p.id.startsWith('garment_bottom_'));
    const bodyPart = asset.mesh.parts.find((p) => p.id === 'body_torso');
    assert.ok(skirtPart && bodyPart, `Expected skirt and body_torso parts for ${bottom}`);
    if (!skirtPart || !bodyPart) continue;

    const pelvisY = asset.morphology.metrics.pelvisY;
    let maxBodyHipX = 0;
    for (let v = bodyPart.vertexStart; v < bodyPart.vertexStart + bodyPart.vertexCount; v++) {
      const y = asset.mesh.positions[v * 3 + 1];
      if (Math.abs(y - pelvisY) < 0.05) {
        const ax = Math.abs(asset.mesh.positions[v * 3]);
        if (ax > maxBodyHipX) maxBodyHipX = ax;
      }
    }
    let maxSkirtHipX = 0;
    for (let v = skirtPart.vertexStart; v < skirtPart.vertexStart + skirtPart.vertexCount; v++) {
      const y = asset.mesh.positions[v * 3 + 1];
      if (Math.abs(y - pelvisY) < 0.05) {
        const ax = Math.abs(asset.mesh.positions[v * 3]);
        if (ax > maxSkirtHipX) maxSkirtHipX = ax;
      }
    }
    assert.ok(
      maxSkirtHipX > maxBodyHipX + 0.008,
      `${bottom}: skirt hip half-width (${maxSkirtHipX.toFixed(4)}m) must clear body hip (${maxBodyHipX.toFixed(4)}m)`,
    );
  }
});

test('Per-item inline material overrides repaint independent UV atlas tiles without mutating geometry', () => {
  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 128;
  base.style.helmet = 'wizard_hat';
  base.style.eyewear = 'visor';
  const buildBase = buildCharacter(base);

  const editedTop = cloneCharacterDefinition(base);
  editedTop.visual.materials = {
    top: { color: '#ff2244', secondaryColor: '#112233', pattern: 'circuit', patternScale: 1.4 },
  };
  const buildTop = buildCharacter(editedTop);

  const editedHat = cloneCharacterDefinition(editedTop);
  editedHat.visual.materials = {
    ...editedTop.visual.materials,
    helmet: { color: '#22cc88', secondaryColor: '#ffee55', pattern: 'stars', patternScale: 1.2 },
  };
  const buildHat = buildCharacter(editedHat);

  assert.equal(buildBase.geometryHash, buildTop.geometryHash, 'Color/pattern override must not mutate geometry');
  assert.equal(buildTop.geometryHash, buildHat.geometryHash);
  assert.notEqual(buildBase.atlas.hash, buildTop.atlas.hash, 'Top material override must update atlas');
  assert.notEqual(buildTop.atlas.hash, buildHat.atlas.hash, 'Helmet material override must independently update atlas');
});

test('Hollow PS1 skeleton uses alpha-cutout bone atlas with fringe-free transparent dilation and zero blink mask', () => {
  const def = getPresetById('skeleton-ps1').create();
  def.visual.atlasResolution = 256;
  const asset = buildCharacter(def);

  assert.equal(asset.validation.errorCount, 0, `skeleton-ps1 errors: ${JSON.stringify(asset.validation.issues)}`);
  assert.equal(asset.validation.nonFiniteValues, 0);
  assert.equal(asset.validation.degenerateTriangles, 0);
  assert.equal(asset.atlas.hasAlphaCutout, true, 'Skeleton atlas must advertise hasAlphaCutout = true');

  const size = asset.atlas.width;
  const rgba = asset.atlas.rgba;

  // Verify each hollow sub-tile has BOTH transparent cutout texels (alpha === 0) AND solid bone texels (alpha === 255),
  // and that transparent texels carry warm bone-shadow RGB dilation (never pure black 0,0,0) to avoid dark fringes.
  const hollowTiles = [
    ['ribcage', SKELETAL_SKIN_SUBREGIONS.ribcage.rect],
    ['pelvis', SKELETAL_SKIN_SUBREGIONS.pelvis.rect],
    ['dualBone', SKELETAL_SKIN_SUBREGIONS.dualBone.rect],
    ['handFoot', SKELETAL_SKIN_SUBREGIONS.handFoot.rect],
  ] as const;

  for (const [name, rect] of hollowTiles) {
    const x0 = Math.floor(rect.u0 * size);
    const x1 = Math.ceil(rect.u1 * size);
    const y0 = Math.floor(rect.v0 * size);
    const y1 = Math.ceil(rect.v1 * size);
    let transparentCount = 0;
    let opaqueCount = 0;
    let blackCutoutCount = 0;

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * size + x) * 4;
        const a = rgba[idx + 3];
        if (a === 0) {
          transparentCount++;
          if (rgba[idx] + rgba[idx + 1] + rgba[idx + 2] < 40) {
            blackCutoutCount++;
          }
        } else if (a === 255) {
          opaqueCount++;
        }
      }
    }

    assert.ok(transparentCount > 20, `${name}: expected genuine alpha-cutout transparent pixels (found ${transparentCount})`);
    assert.ok(opaqueCount > 20, `${name}: expected solid bone pixels (found ${opaqueCount})`);
    assert.equal(blackCutoutCount, 0, `${name}: transparent pixels must carry bone-shadow RGB dilation to prevent black fringes`);
  }

  // Skeleton skulls must not paint fleshy eyelids into blinkFace
  let blinkPixels = 0;
  for (let p = 3; p < asset.atlas.blinkFace.rgba.length; p += 4) {
    if (asset.atlas.blinkFace.rgba[p] > 0) blinkPixels++;
  }
  assert.equal(blinkPixels, 0, 'Skeletal skulls must not emit blinkFace eyelid alpha mask');

  // Non-skeletal presets remain strictly opaque (hasAlphaCutout === false)
  for (const id of ['humanoid-ps1', 'valkyrie-jrpg', 'minotaur-guardian'] as const) {
    const nonSkel = getPresetById(id).create();
    nonSkel.visual.atlasResolution = 64;
    const nonAsset = buildCharacter(nonSkel);
    assert.equal(nonAsset.atlas.hasAlphaCutout, false, `${id} must have hasAlphaCutout === false`);
    for (let p = 3; p < nonAsset.atlas.rgba.length; p += 4) {
      assert.equal(nonAsset.atlas.rgba[p], 255, `${id} must remain 100% opaque`);
    }
  }

  // Dressed skeleton knight (armor + pauldrons + open helm + tattered cape + sword + belt) builds cleanly
  const knight = cloneCharacterDefinition(def);
  knight.visual.atlasResolution = 64;
  knight.style.top = 'armor_cuirass';
  knight.style.bottom = 'pants';
  knight.style.footwear = 'boots';
  knight.style.belt = 'leather_belt';
  knight.style.pauldrons = 'plate';
  knight.style.helmet = 'open_helm';
  knight.style.cape = 'tattered_cape';
  knight.style.backpack = 'sword_back';
  const knightAsset = buildCharacter(knight);
  assert.equal(knightAsset.validation.errorCount, 0, `Dressed skeleton errors: ${JSON.stringify(knightAsset.validation.issues)}`);
  assert.equal(knightAsset.validation.nonFiniteValues, 0);
  assert.equal(knightAsset.validation.degenerateTriangles, 0);
  assert.equal(knightAsset.atlas.hasAlphaCutout, true);
});

test('R2/R7: Independent body composition presets span slim to very-corpulent monotonically with clean clothing & belt fit', () => {
  const maxFrontZByPreset: Record<string, number> = {};

  for (const preset of BODY_COMPOSITION_PRESETS) {
    const def = getPresetById('humanoid-ps1').create();
    def.visual.atlasResolution = 64;
    Object.assign(def.proportions, preset.patch);
    const asset = buildCharacter(def);

    assert.equal(
      asset.validation.errorCount,
      0,
      `Body composition ${preset.id} had errors: ${JSON.stringify(asset.validation.issues)}`,
    );
    assert.equal(asset.validation.nonFiniteValues, 0);
    assert.equal(asset.validation.degenerateTriangles, 0);

    const torsoPart = asset.mesh.parts.find((p) => p.id === 'body_torso');
    const topPart = asset.mesh.parts.find((p) => p.id.startsWith('garment_top_'));
    const beltPart = asset.mesh.parts.find((p) => p.id.startsWith('accessory_belt_'));
    assert.ok(torsoPart && topPart && beltPart, `Expected torso, top, belt for ${preset.id}`);
    if (!torsoPart || !topPart || !beltPart) continue;

    const pelvisY = asset.morphology.metrics.pelvisY;
    const torsoH = asset.morphology.metrics.torsoTopY - pelvisY;
    const bellyY = pelvisY + torsoH * 0.24;

    const maxFrontZNear = (part: typeof torsoPart): number => {
      let maxZ = -Infinity;
      for (let v = part.vertexStart; v < part.vertexStart + part.vertexCount; v++) {
        const y = asset.mesh.positions[v * 3 + 1];
        if (Math.abs(y - bellyY) < 0.05) {
          const z = asset.mesh.positions[v * 3 + 2];
          if (z > maxZ) maxZ = z;
        }
      }
      return maxZ;
    };

    const bodyFrontZ = maxFrontZNear(torsoPart);
    const topFrontZ = maxFrontZNear(topPart);
    const beltFrontZ = maxFrontZNear(beltPart);

    assert.ok(
      topFrontZ > bodyFrontZ + 0.004,
      `${preset.id}: top front Z (${topFrontZ.toFixed(4)}) must clear body belly Z (${bodyFrontZ.toFixed(4)})`,
    );
    assert.ok(
      beltFrontZ > topFrontZ + 0.004,
      `${preset.id}: belt front Z (${beltFrontZ.toFixed(4)}) must clear top garment Z (${topFrontZ.toFixed(4)})`,
    );
    maxFrontZByPreset[preset.id] = bodyFrontZ;
  }

  assert.ok(
    maxFrontZByPreset['very-corpulent'] > maxFrontZByPreset['average'] + 0.04,
    `Very corpulent belly (${maxFrontZByPreset['very-corpulent'].toFixed(4)}) must exceed average (${maxFrontZByPreset['average'].toFixed(4)}) by >4cm`,
  );
  assert.ok(
    maxFrontZByPreset['very-slim'] < maxFrontZByPreset['average'] - 0.012,
    `Very slim belly (${maxFrontZByPreset['very-slim'].toFixed(4)}) must be narrower than average (${maxFrontZByPreset['average'].toFixed(4)})`,
  );
});

test('R3: Every resolved socket declares a valid boneId in the compiled skeleton across all presets and extra appendages', () => {
  for (const preset of CHARACTER_PRESETS) {
    const def = preset.create();
    def.visual.atlasResolution = 64;
    const asset = buildCharacter(def);
    assert.ok(asset.morphology.sockets.length > 0);
    for (const sock of asset.morphology.sockets) {
      assert.ok(
        sock.boneId in asset.skeleton.idToIndex,
        `${preset.id}: socket ${sock.id} references missing boneId ${sock.boneId}`,
      );
    }
  }

  // Also test dynamic 4-arm + horns + tail creature graph
  const mut = getPresetById('humanoid-ps1').create();
  mut.visual.atlasResolution = 64;
  mut.nodes = toggleExtraArmPair(mut.nodes, true);
  mut.nodes = toggleHornPair(mut.nodes, true);
  mut.nodes = toggleTailNode(mut.nodes, true);
  const mutAsset = buildCharacter(mut);
  for (const sock of mutAsset.morphology.sockets) {
    assert.ok(
      sock.boneId in mutAsset.skeleton.idToIndex,
      `4-arm+horns+tail: socket ${sock.id} references missing boneId ${sock.boneId}`,
    );
  }
});

test('R5: Skirts, dresses, robes, and trench coats emit 4 animated auxiliary drape bones and bind lower hem vertices to them', () => {
  const cases: Array<{ label: string; mutate: (d: ReturnType<typeof getPresetById>['create'] extends () => infer T ? T : never) => void }> = [
    { label: 'valkyrie-skirt', mutate: () => {} },
    {
      label: 'dress-long',
      mutate: (d) => {
        d.style.top = 'dress_long';
        d.style.bottom = 'none';
      },
    },
    {
      label: 'robe',
      mutate: (d) => {
        d.style.top = 'robe';
        d.style.bottom = 'pants';
      },
    },
    {
      label: 'trench-coat',
      mutate: (d) => {
        d.style.top = 'trench_coat';
        d.style.bottom = 'pants';
      },
    },
  ];

  const expectedBones = [
    'garment_skirt/front',
    'garment_skirt/back',
    'garment_skirt/left',
    'garment_skirt/right',
  ];

  for (const tc of cases) {
    const def = getPresetById('valkyrie-jrpg').create();
    def.visual.atlasResolution = 64;
    tc.mutate(def);
    const asset = buildCharacter(def);

    assert.equal(asset.morphology.capabilities.hasSkirtDrape, true, `${tc.label}: hasSkirtDrape must be true`);
    const skirtIndices = new Set<number>();
    for (const boneId of expectedBones) {
      assert.ok(boneId in asset.skeleton.idToIndex, `${tc.label}: missing drape bone ${boneId}`);
      skirtIndices.add(asset.skeleton.idToIndex[boneId]);
    }

    // Verify at least one mesh vertex carries non-zero weight on each auxiliary skirt drape bone
    const touchedBones = new Set<number>();
    for (let v = 0; v < asset.mesh.vertexCount; v++) {
      for (let k = 0; k < 4; k++) {
        const bi = asset.mesh.skinIndices[v * 4 + k];
        const w = asset.mesh.skinWeights[v * 4 + k];
        if (w > 0.05 && skirtIndices.has(bi)) touchedBones.add(bi);
      }
    }
    assert.equal(touchedBones.size, 4, `${tc.label}: all 4 skirt drape bones must influence lower hem vertices`);

    // Verify run animation actively swings the front and back drape bones
    const runPose = evaluateProceduralPose('run', 0.25, asset.skeleton, asset.morphology.capabilities);
    const frontQuat = runPose.boneRotations['garment_skirt/front'];
    const backQuat = runPose.boneRotations['garment_skirt/back'];
    assert.ok(frontQuat && Math.abs(frontQuat[0]) > 0.12, `${tc.label}: skirt_front must swing during run`);
    assert.ok(backQuat && Math.abs(backQuat[0]) > 0.12, `${tc.label}: skirt_back must swing during run`);
  }
});

test('R1: Headless pose collision validator evaluates rest/walk/run/jump cleanly and detects injected garment penetration', () => {
  const def = getPresetById('valkyrie-jrpg').create();
  def.visual.atlasResolution = 64;
  const asset = buildCharacter(def);

  const report = asset.validation.poseCollision;
  assert.ok(report, 'ValidationReport must include poseCollision');
  assert.ok(report.evaluatedClips.includes('rest'));
  assert.ok(report.evaluatedClips.includes('walk'));
  assert.ok(report.evaluatedClips.includes('run'));
  assert.ok(report.evaluatedClips.includes('jump'));
  assert.ok(report.sampledFrames >= 7);
  assert.equal(
    report.passed,
    true,
    `valkyrie-jrpg posed collision failed: max=${report.maxPenetrationMeters}m witnesses=${JSON.stringify(report.witnesses)}`,
  );

  // Negative/defect detection test: push a skirt vertex straight into the thigh capsule center
  const sabotagedPositions = new Float32Array(asset.mesh.positions);
  const skirtPart = asset.mesh.parts.find((p) => p.id.startsWith('garment_bottom_'));
  const thighCap = asset.morphology.capsules.find((c) => c.id.endsWith('_thigh'));
  assert.ok(skirtPart && thighCap);
  if (skirtPart && thighCap) {
    const midX = (thighCap.a[0] + thighCap.b[0]) * 0.5;
    const midY = (thighCap.a[1] + thighCap.b[1]) * 0.5;
    const midZ = (thighCap.a[2] + thighCap.b[2]) * 0.5;
    const targetV = skirtPart.vertexStart + skirtPart.vertexCount - 1;
    sabotagedPositions[targetV * 3] = midX;
    sabotagedPositions[targetV * 3 + 1] = midY;
    sabotagedPositions[targetV * 3 + 2] = midZ;

    const sabotagedMesh = { ...asset.mesh, positions: sabotagedPositions };
    const defectReport = evaluatePoseCollisions(
      sabotagedMesh,
      asset.morphology,
      asset.skeleton,
      asset.clips,
    );
    assert.equal(defectReport.passed, false, 'Injected deep thigh penetration must fail pose collision check');
    assert.ok(defectReport.severeConflictCount >= 1);
    assert.ok(defectReport.maxPenetrationMeters >= 0.03);
    assert.ok(defectReport.witnesses.length >= 1);
  }
});

test('R9: Incremental buildCharacter cache reuses structural mesh/skeleton/clips on palette & shader edits', () => {
  clearBuildCharacterCache();
  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 128;
  const a1 = buildCharacter(base);

  // Pure palette/pattern edit -> must reuse exact structural references while repainting atlas
  const recolored = cloneCharacterDefinition(base);
  recolored.visual.palette.primaryCloth = '#e11d48';
  recolored.visual.clothPattern = 'plaid';
  const a2 = buildCharacter(recolored);

  assert.strictEqual(a2.mesh, a1.mesh, 'Palette edit must reuse cached mesh reference');
  assert.strictEqual(a2.skeleton, a1.skeleton, 'Palette edit must reuse cached skeleton reference');
  assert.strictEqual(a2.clips, a1.clips, 'Palette edit must reuse cached clips reference');
  assert.notEqual(a2.atlas.hash, a1.atlas.hash, 'Palette edit must repaint atlas');

  // Pure shader edit -> must reuse BOTH structural and atlas references
  const shaderTweaked = cloneCharacterDefinition(recolored);
  shaderTweaked.visual.shader.vertexSnap = !shaderTweaked.visual.shader.vertexSnap;
  shaderTweaked.visual.shader.bayerDither = !shaderTweaked.visual.shader.bayerDither;
  const a3 = buildCharacter(shaderTweaked);

  assert.strictEqual(a3.mesh, a2.mesh, 'Shader-only edit must reuse cached mesh');
  assert.strictEqual(a3.atlas, a2.atlas, 'Shader-only edit must reuse cached atlas');

  // Structural proportion edit -> must invalidate structural cache and produce new mesh
  const resized = cloneCharacterDefinition(base);
  resized.proportions.shoulderWidth = 1.38;
  const a4 = buildCharacter(resized);
  assert.notStrictEqual(a4.mesh, a1.mesh, 'Proportion edit must rebuild mesh');
  assert.notEqual(a4.geometryHash, a1.geometryHash);
});

test('R12: Deep recipe validator round-trips valid definitions and rejects malicious/corrupt payloads', () => {
  const valid = getPresetById('arcane-mage').create();
  const roundTripped = parseAndValidateRecipeJson(JSON.stringify(valid));
  assert.equal(roundTripped.seed, valid.seed);
  assert.equal(roundTripped.presetId, valid.presetId);

  // Reject prototype pollution
  const protoPayload = `{"__proto__":{"polluted":true},"schemaVersion":"1.0.0"}`;
  assert.throws(() => parseAndValidateRecipeJson(protoPayload), /insegura/i);

  // Reject wrong schemaVersion
  const badVer = cloneCharacterDefinition(valid) as unknown as Record<string, unknown>;
  badVer.schemaVersion = '2.0.0';
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(badVer)), /esquema/i);

  // Reject oversized >2 MiB payload
  const huge = ' '.repeat(2 * 1024 * 1024 + 64);
  assert.throws(() => parseAndValidateRecipeJson(huge), /2 MiB/i);

  // Reject > MAX_ANATOMY_NODES
  const tooMany = cloneCharacterDefinition(valid);
  for (let i = 0; i <= MAX_ANATOMY_NODES; i++) {
    tooMany.nodes.push({
      id: `extra_${i}`,
      family: 'horn',
      label: `Extra ${i}`,
      side: 'center',
      parentConnection: { nodeId: 'torso_main', socketId: 'torso_main:neck' },
      seedNamespace: `extra_${i}`,
      parameters: {},
    });
  }
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(tooMany)), /limite máximo/i);

  // Reject orphan parent reference
  const orphan = cloneCharacterDefinition(valid);
  orphan.nodes[1].parentConnection = { nodeId: 'non_existent_node', socketId: 'bad:socket' };
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(orphan)), /inexistente/i);

  // Reject cyclic parent graph
  const cyclic = cloneCharacterDefinition(valid);
  const head = cyclic.nodes.find((n) => n.id === 'head_primary');
  const arm = cyclic.nodes.find((n) => n.family === 'arm');
  assert.ok(head && arm, 'Preset must contain head and arm nodes for cycle test');
  head.parentConnection = { nodeId: arm.id, socketId: `${arm.id}:hand` };
  arm.parentConnection = { nodeId: head.id, socketId: `${head.id}:helmet` };
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(cyclic)), /Ciclo/i);
});

test('R6: Dorsal wings emit dedicated chest-parented wing bones, receive mesh skin weights, and flap during animation', () => {
  const valkyrie = getPresetById('valkyrie-jrpg')!;
  for (const wingStyle of ['wings_angel', 'wings_bat'] as const) {
    const def = cloneCharacterDefinition(valkyrie.create());
    def.style.backpack = wingStyle;
    const asset = buildCharacter(def);
    const presetId = wingStyle;

    assert.equal(asset.morphology.capabilities.hasWings, true, `${presetId}: capabilities.hasWings must be true`);
    const chestIdx = asset.skeleton.idToIndex['torso_main/chest'];
    const wingLIdx = asset.skeleton.idToIndex['garment_wings/wing_l'];
    const wingRIdx = asset.skeleton.idToIndex['garment_wings/wing_r'];
    assert.notEqual(chestIdx, undefined, `${presetId}: chest bone missing`);
    assert.notEqual(wingLIdx, undefined, `${presetId}: garment_wings/wing_l bone missing`);
    assert.notEqual(wingRIdx, undefined, `${presetId}: garment_wings/wing_r bone missing`);
    assert.equal(asset.skeleton.bones[wingLIdx].parentIndex, chestIdx, `${presetId}: wing_l must be parented to chest`);
    assert.equal(asset.skeleton.bones[wingRIdx].parentIndex, chestIdx, `${presetId}: wing_r must be parented to chest`);

    // Verify wing vertices are actually weighted to wing_l and wing_r
    let wingLVerts = 0;
    let wingRVerts = 0;
    for (let v = 0; v < asset.mesh.vertexCount; v++) {
      for (let k = 0; k < 4; k++) {
        const bIdx = asset.mesh.skinIndices[v * 4 + k];
        const w = asset.mesh.skinWeights[v * 4 + k];
        if (w > 0.05 && bIdx === wingLIdx) wingLVerts++;
        if (w > 0.05 && bIdx === wingRIdx) wingRVerts++;
      }
    }
    assert.ok(wingLVerts >= 20, `${presetId}: expected >=20 vertices weighted to wing_l, got ${wingLVerts}`);
    assert.ok(wingRVerts >= 20, `${presetId}: expected >=20 vertices weighted to wing_r, got ${wingRVerts}`);

    // Verify procedural animation drives mirrored non-identity rotations in jump and differs from idle
    const jumpPose = evaluateProceduralPose(
      'jump',
      0.35,
      asset.skeleton,
      asset.morphology.capabilities,
    );
    const idlePose = evaluateProceduralPose(
      'idle',
      0.35,
      asset.skeleton,
      asset.morphology.capabilities,
    );
    const jL = jumpPose.boneRotations['garment_wings/wing_l'];
    const jR = jumpPose.boneRotations['garment_wings/wing_r'];
    const iL = idlePose.boneRotations['garment_wings/wing_l'];
    assert.ok(jL && jR && iL, `${presetId}: wing bone rotations must be present in pose samples`);
    assert.ok(
      Math.abs(jL[1]) > 0.05 || Math.abs(jL[2]) > 0.05,
      `${presetId}: wing_l should rotate noticeably during jump`,
    );
    assert.ok(
      Math.abs(jL[1] + jR[1]) < 1e-4 && Math.abs(jL[2] + jR[2]) < 1e-4,
      `${presetId}: wing_l and wing_r Y/Z flap rotations must mirror symmetrically`,
    );
    assert.ok(
      Math.abs(jL[2] - iL[2]) > 0.08 || Math.abs(jL[1] - iL[1]) > 0.08,
      `${presetId}: jump wing flap must differ distinctly from idle pose`,
    );
  }

  // Wingless preset must not emit wing bones
  const scout = getPresetById('urban-scout-90s');
  const scoutAsset = buildCharacter(scout.create());
  assert.equal(scoutAsset.morphology.capabilities.hasWings, false);
  assert.equal(scoutAsset.skeleton.idToIndex['garment_wings/wing_l'], undefined);
  assert.equal(scoutAsset.skeleton.idToIndex['garment_wings/wing_r'], undefined);
});

test('R10: Every morphological collision capsule resolves to a valid skeleton bone across all presets', () => {
  for (const preset of CHARACTER_PRESETS) {
    const asset = buildCharacter(preset.create());
    assert.ok(asset.morphology.capsules.length > 0, `${preset.id}: expected at least 1 collision capsule`);
    for (const cap of asset.morphology.capsules) {
      const idx = resolveCapsuleBoneIndex(cap, asset.skeleton);
      assert.ok(
        Number.isInteger(idx) && idx >= 0 && idx < asset.skeleton.bones.length,
        `${preset.id}: capsule ${cap.id} resolved to invalid bone index ${idx}`,
      );
    }
  }
});

test('R11: Portable binary GLB export preserves vertex AO, skinning, animations, sockets, extras, and supports Standard & Unlit modes', async () => {
  const prevFileReader = (globalThis as unknown as { FileReader?: unknown }).FileReader;
  if (typeof prevFileReader === 'undefined') {
    class NodeFileReader {
      result: ArrayBuffer | null = null;
      onloadend: (() => void) | null = null;
      readAsArrayBuffer(blob: Blob): void {
        blob.arrayBuffer().then((buf) => {
          this.result = buf;
          this.onloadend?.();
        });
      }
    }
    (globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReader;
  }

  try {
    const preset = getPresetById('valkyrie-jrpg')!;
    const asset = buildCharacter(preset.create());

    const parseGlbJson = (buffer: ArrayBuffer): Record<string, unknown> => {
      const view = new DataView(buffer);
      assert.ok(buffer.byteLength > 28, 'GLB buffer must be larger than header');
      assert.equal(view.getUint32(0, true), 0x46546c67, 'GLB magic must be glTF');
      assert.equal(view.getUint32(4, true), 2, 'GLB version must be 2');
      assert.equal(view.getUint32(8, true), buffer.byteLength, 'GLB declared total length must match buffer');
      const jsonChunkLength = view.getUint32(12, true);
      const jsonChunkType = view.getUint32(16, true);
      assert.equal(jsonChunkType, 0x4e4f534a, 'First GLB chunk must be JSON');
      const jsonBytes = new Uint8Array(buffer, 20, jsonChunkLength);
      return JSON.parse(new TextDecoder().decode(jsonBytes)) as Record<string, unknown>;
    };

    const stdBuffer = await buildGlbArrayBuffer(asset, { materialMode: 'standard', embedTexture: false });
    const stdGltf = parseGlbJson(stdBuffer) as {
      extensionsUsed?: string[];
      meshes?: Array<{ primitives: Array<{ attributes: Record<string, number> }> }>;
      skins?: unknown[];
      animations?: Array<{ name?: string }>;
      nodes?: Array<{ name?: string; extras?: { retrocraft?: Record<string, unknown> } }>;
    };

    assert.equal(stdGltf.skins?.length, 1, 'Standard GLB must contain 1 skin');
    assert.equal(stdGltf.animations?.length, 5, 'Standard GLB must contain all 5 baked animations (including rest)');
    const stdAttrs = stdGltf.meshes?.[0]?.primitives?.[0]?.attributes ?? {};
    assert.notEqual(stdAttrs.POSITION, undefined, 'Mesh must have POSITION');
    assert.notEqual(stdAttrs.NORMAL, undefined, 'Mesh must have NORMAL');
    assert.notEqual(stdAttrs.TEXCOORD_0, undefined, 'Mesh must have TEXCOORD_0');
    assert.notEqual(stdAttrs.COLOR_0, undefined, 'Mesh must preserve baked COLOR_0 vertex AO');
    assert.notEqual(stdAttrs.JOINTS_0, undefined, 'Mesh must have JOINTS_0');
    assert.notEqual(stdAttrs.WEIGHTS_0, undefined, 'Mesh must have WEIGHTS_0');
    assert.ok(
      !(stdGltf.extensionsUsed ?? []).includes('KHR_materials_unlit'),
      'Standard PBR GLB must not declare KHR_materials_unlit',
    );

    const nodes = stdGltf.nodes ?? [];
    const socketNodes = nodes.filter((n) => (n.name ?? '').startsWith('socket_'));
    assert.ok(socketNodes.length >= 4, `Expected >=4 socket_* nodes in GLB, got ${socketNodes.length}`);
    const diagNodes = nodes.filter(
      (n) =>
        n.name === 'WireframeOverlay' ||
        n.name === 'SkeletonOverlay' ||
        (n.name ?? '').startsWith('collider_gizmo_'),
    );
    assert.equal(diagNodes.length, 0, 'Diagnostic overlays must be stripped from exported GLB');

    const rootWithExtras = nodes.find((n) => n.extras?.retrocraft !== undefined);
    assert.ok(rootWithExtras, 'Root node must embed extras.retrocraft metadata');
    assert.equal(rootWithExtras!.extras!.retrocraft!.seed, asset.definition.seed);
    assert.equal(rootWithExtras!.extras!.retrocraft!.materialMode, 'standard');
    assert.equal(rootWithExtras!.extras!.retrocraft!.geometryHash, asset.geometryHash);

    const unlitBuffer = await buildGlbArrayBuffer(asset, { materialMode: 'unlit', embedTexture: false });
    const unlitGltf = parseGlbJson(unlitBuffer) as {
      extensionsUsed?: string[];
      nodes?: Array<{ extras?: { retrocraft?: Record<string, unknown> } }>;
    };
    assert.ok(
      (unlitGltf.extensionsUsed ?? []).includes('KHR_materials_unlit'),
      'Unlit GLB must declare KHR_materials_unlit in extensionsUsed',
    );
    const unlitRoot = (unlitGltf.nodes ?? []).find((n) => n.extras?.retrocraft !== undefined);
    assert.equal(unlitRoot?.extras?.retrocraft?.materialMode, 'unlit');
  } finally {
    if (typeof prevFileReader === 'undefined') {
      delete (globalThis as unknown as { FileReader?: unknown }).FileReader;
    }
  }
});

test('R13: Non-biped body plans (centaur, arachnid, serpentine) build valid anatomy, adapted garments, and distinct gaits', () => {
  // 1. Round-trip switching via applyBodyPlan on a dressed humanoid
  const baseDef = cloneCharacterDefinition(getPresetById('humanoid-ps1').create());
  baseDef.style.top = 'tunic';
  baseDef.style.bottom = 'pants';
  baseDef.style.footwear = 'boots';
  baseDef.style.cape = 'long_cape';

  for (const plan of ['centaur', 'arachnid', 'serpentine', 'biped'] as const) {
    const def = cloneCharacterDefinition(baseDef);
    applyBodyPlan(def, plan);
    const asset = buildCharacter(def);

    assert.equal(asset.morphology.capabilities.bodyPlan, plan, `${plan}: bodyPlan capability mismatch`);
    assert.equal(asset.validation.passed, true, `${plan}: validation failed: ${JSON.stringify(asset.validation.issues)}`);
    assert.equal(asset.validation.errorCount, 0, `${plan}: validation errorCount non-zero`);
    assert.equal(asset.validation.nonFiniteValues, 0, `${plan}: non-finite values found`);
    assert.equal(asset.validation.degenerateTriangles, 0, `${plan}: degenerate triangles found`);
    assert.ok(asset.validation.maxSkinWeightError <= LBS_WEIGHT_TOLERANCE, `${plan}: excessive skin weight error (${asset.validation.maxSkinWeightError})`);
    assert.ok(asset.validation.maxBoneInfluences <= 4, `${plan}: exceeded 4 bone influences`);

    if (plan === 'biped') {
      assert.equal(asset.morphology.capabilities.legChainCount, 2);
      assert.equal(asset.morphology.capabilities.bipedal, true);
    } else if (plan === 'centaur') {
      assert.equal(asset.morphology.capabilities.legChainCount, 4);
      assert.notEqual(asset.skeleton.idToIndex['torso_main/hind_pelvis'], undefined);
      assert.ok(asset.mesh.parts.some((p) => p.id === 'body_centaur_chassis'));
      assert.ok(
        asset.morphology.occupancyDiagnostics.some((d) => d.code === 'GARMENT_BODYPLAN_ADAPTED'),
        'centaur with pants/boots should report GARMENT_BODYPLAN_ADAPTED diagnostic',
      );
      assert.ok(!asset.mesh.parts.some((p) => p.id.startsWith('garment_bottom_pants')));
      assert.ok(!asset.mesh.parts.some((p) => p.id.startsWith('garment_footwear_')));
    } else if (plan === 'arachnid') {
      assert.equal(asset.morphology.capabilities.legChainCount, 8);
      assert.notEqual(asset.skeleton.idToIndex['torso_main/hind_pelvis'], undefined);
      assert.ok(asset.mesh.parts.some((p) => p.id === 'body_arachnid_chassis'));
      assert.ok(!asset.mesh.parts.some((p) => p.id.startsWith('garment_footwear_')));
    } else if (plan === 'serpentine') {
      assert.equal(asset.morphology.capabilities.legChainCount, 0);
      assert.equal(asset.morphology.capabilities.hasSerpentTail, true);
      assert.equal(asset.morphology.capabilities.serpentBoneIds.length, 6);
      assert.ok(asset.mesh.parts.some((p) => p.id === 'body_serpentine_tail'));
      assert.ok(!asset.mesh.parts.some((p) => p.id.startsWith('garment_bottom_pants')));
    }

    // Verify all capsules resolve to valid bones
    for (const cap of asset.morphology.capsules) {
      const idx = resolveCapsuleBoneIndex(cap, asset.skeleton);
      assert.ok(idx >= 0 && idx < asset.skeleton.bones.length, `${plan}: invalid capsule bone index for ${cap.id}`);
    }
  }

  // 2. Curated R13 presets: Centaur quadruped diagonal trot, Arachnid tetrapod scuttle, Naga slither wave
  const centaur = buildCharacter(getPresetById('centaur-ranger')!.create());
  assert.equal(centaur.validation.passed, true, 'centaur-ranger must pass validation');
  const cWalk = evaluateProceduralPose('walk', 0.25, centaur.skeleton, centaur.morphology.capabilities);
  const flQ = cWalk.boneRotations['leg_l/thigh'];
  const frQ = cWalk.boneRotations['leg_r/thigh'];
  const hlQ = cWalk.boneRotations['leg_hind_l/thigh'];
  const hrQ = cWalk.boneRotations['leg_hind_r/thigh'];
  assert.ok(flQ && frQ && hlQ && hrQ, 'centaur must animate all 4 thigh bones');
  // In diagonal trot (phase=0.25, sin=1): FL & HR swing forward (-X), FR & HL swing backward (+X)
  assert.ok(flQ[0] < -0.05 && hrQ[0] < -0.05, `centaur FL/HR should swing in diagonal phase (got ${flQ[0]}, ${hrQ[0]})`);
  assert.ok(frQ[0] > 0.05 && hlQ[0] > 0.05, `centaur FR/HL should counter-swing (got ${frQ[0]}, ${hlQ[0]})`);

  const drider = buildCharacter(getPresetById('drider-weaver')!.create());
  assert.equal(drider.validation.passed, true, 'drider-weaver must pass validation');
  assert.equal(drider.morphology.capabilities.legChainCount, 8);
  const dWalk = evaluateProceduralPose('walk', 0.25, drider.skeleton, drider.morphology.capabilities);
  const s0L = dWalk.boneRotations['leg_s0_l/thigh'];
  const s1L = dWalk.boneRotations['leg_s1_l/thigh'];
  assert.ok(s0L && s1L, 'drider spider thighs must be animated');
  assert.ok(
    Math.abs(s0L[1] - s1L[1]) > 0.05 || Math.abs(s0L[2] - s1L[2]) > 0.05,
    'adjacent spider leg pairs must alternate phase in tetrapod gait',
  );

  const naga = buildCharacter(getPresetById('naga-oracle')!.create());
  assert.equal(naga.validation.passed, true, 'naga-oracle must pass validation');
  const nWalk = evaluateProceduralPose('walk', 0.25, naga.skeleton, naga.morphology.capabilities);
  assert.equal(nWalk.pelvisOffset[1], 0, 'serpentine walk must stay ground-hugging (pelvisOffset.y === 0)');
  const segYaws = naga.morphology.capabilities.serpentBoneIds.map((id) => nWalk.boneRotations[id][1]);
  assert.ok(
    segYaws.some((y) => y > 0.05) && segYaws.some((y) => y < -0.05),
    `serpentine walk must produce a travelling S-wave across segments (got ${segYaws.map((v) => v.toFixed(3)).join(', ')})`,
  );
  // Verify serpentine tail rests above/on the ground plane (no severe below-floor sinking)
  let minY = Infinity;
  for (let i = 1; i < naga.mesh.positions.length; i += 3) {
    if (naga.mesh.positions[i] < minY) minY = naga.mesh.positions[i];
  }
  assert.ok(minY >= -0.03, `naga mesh should rest cleanly near y=0, got minY=${minY}`);
});

test('Chest and abdominal muscle definition sculpt torso mesh and atlas cleanly, and Minotaur builds with zero warnings', () => {
  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 128;
  base.style.top = 'none';
  base.proportions.musculature = 0.8;
  base.proportions.chestDefinition = 0.0;
  base.proportions.abDefinition = 0.0;
  const softAsset = buildCharacter(base);

  const defined = cloneCharacterDefinition(base);
  defined.proportions.chestDefinition = 0.95;
  defined.proportions.abDefinition = 0.95;
  const definedAsset = buildCharacter(defined);

  assert.equal(softAsset.validation.errorCount, 0);
  assert.equal(definedAsset.validation.errorCount, 0);
  assert.notEqual(
    softAsset.geometryHash,
    definedAsset.geometryHash,
    'chestDefinition/abDefinition must sculpt 3D torso mesh geometry',
  );
  assert.notEqual(
    softAsset.atlas.hash,
    definedAsset.atlas.hash,
    'chestDefinition/abDefinition must paint pectoral & 6-pack abdominal definition into torso atlas',
  );

  const minotaurDef = getPresetById('minotaur-guardian').create();
  const minotaur = buildCharacter(minotaurDef);
  assert.equal(minotaur.validation.passed, true, 'minotaur-guardian must pass validation');
  assert.equal(minotaur.validation.errorCount, 0, 'minotaur-guardian must have 0 errors');
  assert.equal(
    resolveEffectiveFootType(minotaurDef),
    'cloven_hoof',
    'minotaur-guardian should use cloven_hoof feet',
  );
  assert.equal(
    minotaur.validation.warningCount,
    0,
    `minotaur-guardian should have 0 validation/collision warnings, got: ${minotaur.validation.issues.map((i) => i.message).join('; ')}`,
  );
});

test('All 6 foot types and per-foot customization sliders build valid grounded meshes and restrict incompatible footwear', () => {
  const footTypes: FootType[] = [
    'human',
    'cloven_hoof',
    'horse_hoof',
    'avian',
    'webbed',
    'beast_paw',
  ];
  const hashes = new Set<string>();

  for (const ft of footTypes) {
    const def = getPresetById('humanoid-ps1').create();
    def.visual.atlasResolution = 64;
    def.proportions.footType = ft;
    def.style.footwear = 'sneakers';
    enforceHeadgearConstraints(def);

    if (ft === 'human') {
      assert.equal(def.style.footwear, 'sneakers', 'human feet allow sneakers');
      assert.equal(isFootwearAllowedForFootType(ft, 'boots'), true);
    } else {
      assert.equal(def.style.footwear, 'none', `${ft} must clear incompatible sneakers`);
      assert.equal(isFootwearAllowedForFootType(ft, 'sneakers'), false);
      assert.equal(isFootwearAllowedForFootType(ft, 'armored_boots'), true);
      assert.ok(getAllowedFootwearForFootType(ft).includes('armored_boots'));
    }

    const asset = buildCharacter(def);
    assert.equal(asset.validation.errorCount, 0, `footType=${ft} must build with 0 errors`);
    hashes.add(asset.geometryHash);

    let minY = Infinity;
    for (let i = 1; i < asset.mesh.positions.length; i += 3) {
      const y = asset.mesh.positions[i];
      assert.ok(Number.isFinite(y), `footType=${ft} must not emit NaN vertices`);
      if (y < minY) minY = y;
    }
    assert.ok(minY >= -0.04 && minY <= 0.06, `footType=${ft} should rest near ground plane, got minY=${minY}`);

    // Verify hooves sit FLAT on the ground with their most-forward toe edge on y <= 0.01 (never tilted up/inverted!)
    if (ft === 'cloven_hoof' || ft === 'horse_hoof') {
      const legPart = asset.mesh.parts.find((p) => p.id === 'limb_leg_l');
      assert.ok(legPart, `Expected limb_leg_l for ${ft}`);
      if (legPart) {
        let maxFrontZ = -Infinity;
        let yAtMaxFrontZ = Infinity;
        for (let v = legPart.vertexStart; v < legPart.vertexStart + legPart.vertexCount; v++) {
          const y = asset.mesh.positions[v * 3 + 1];
          const z = asset.mesh.positions[v * 3 + 2];
          if (y < 0.12 && z > maxFrontZ) {
            maxFrontZ = z;
            yAtMaxFrontZ = y;
          }
        }
        assert.ok(
          yAtMaxFrontZ <= 0.012,
          `${ft} most-forward toe edge must rest flat on the ground (got y=${yAtMaxFrontZ.toFixed(4)} at z=${maxFrontZ.toFixed(4)})`,
        );
      }
    }
  }

  assert.equal(hashes.size, footTypes.length, 'Each of the 6 foot types must produce distinct 3D geometry');

  // Verify per-foot editable sliders visibly mutate geometry (avian claws, webbed membrane, hoof height)
  const avianShort = getPresetById('humanoid-ps1').create();
  avianShort.visual.atlasResolution = 64;
  avianShort.proportions.footType = 'avian';
  avianShort.proportions.clawLength = 0.3;
  avianShort.style.footwear = 'none';
  const avianLong = cloneCharacterDefinition(avianShort);
  avianLong.proportions.clawLength = 1.9;
  const bShort = buildCharacter(avianShort);
  const bLong = buildCharacter(avianLong);
  assert.notEqual(bShort.geometryHash, bLong.geometryHash, 'clawLength must mutate avian talon geometry');

  const duckLow = getPresetById('humanoid-ps1').create();
  duckLow.visual.atlasResolution = 64;
  duckLow.proportions.footType = 'webbed';
  duckLow.proportions.webbingAmount = 0.25;
  duckLow.style.footwear = 'none';
  const duckFull = cloneCharacterDefinition(duckLow);
  duckFull.proportions.webbingAmount = 1.2;
  assert.notEqual(
    buildCharacter(duckLow).geometryHash,
    buildCharacter(duckFull).geometryHash,
    'webbingAmount must mutate duck foot webbing geometry',
  );
});

test('Bovine/minotaur head blocks face masks and completely suppresses all hair geometry to prevent clipping', () => {
  assert.equal(isFaceMaskBlockedByHeadFamily('bovine'), true);
  assert.equal(isFaceMaskBlockedByHeadFamily('human'), false);
  assert.equal(isHairBlockedByHeadFamily('bovine'), true);
  assert.equal(isHairBlockedByHeadFamily('human'), false);

  const def = getPresetById('minotaur-guardian').create();
  def.visual.atlasResolution = 64;
  def.style.faceMask = 'urban_mask';
  def.facial.hairStyle = 'long_wavy';
  def.facial.bangsStyle = 'full';

  const locks = getHeadSlotLocks(def.style, def.facial.headFamily);
  assert.equal(locks.faceMaskLocked, true, 'bovine head must lock faceMask slot');
  assert.ok(locks.faceMaskReason, 'bovine faceMask lock must expose a user-facing reason');
  assert.equal(locks.hairLocked, true, 'bovine head must lock hair slot');
  assert.ok(locks.hairReason, 'bovine hair lock must expose a user-facing reason');

  // Even raw un-sanitized definition must suppress both mask AND hair geometry on bovine head
  const rawAsset = buildCharacter(def);
  assert.equal(
    rawAsset.mesh.parts.some((p) => p.id.startsWith('accessory_mask_')),
    false,
    'bovine head must never emit faceMask geometry',
  );
  assert.equal(
    rawAsset.mesh.parts.some((p) => p.id.startsWith('hair_')),
    false,
    'bovine head must never emit hair geometry',
  );

  // Verify ALL tested hairstyles + bangs produce ZERO hair geometry on bovine head
  const testStyles: HairStyle[] = ['short_crop', 'spiky_jrpg', 'long_wavy', 'mohawk', 'ponytail_high', 'long_mane'];
  for (const hs of testStyles) {
    const hDef = cloneCharacterDefinition(def);
    hDef.facial.hairStyle = hs;
    hDef.facial.bangsStyle = 'full';
    const asset = buildCharacter(hDef);
    assert.equal(asset.validation.errorCount, 0, `bovine hairStyle=${hs} must build with 0 errors`);
    assert.equal(
      asset.mesh.parts.some((p) => p.id.startsWith('hair_')),
      false,
      `bovine hairStyle=${hs} must emit zero hair geometry`,
    );
  }

  enforceHeadgearConstraints(def);
  assert.equal(def.style.faceMask, 'none', 'enforceHeadgearConstraints must clear faceMask on bovine');
  assert.equal(def.facial.hairStyle, 'none', 'enforceHeadgearConstraints must clear hairStyle on bovine');
  assert.equal(def.facial.bangsStyle, 'none', 'enforceHeadgearConstraints must clear bangsStyle on bovine');
});

test('All 6 foot types connect continuously to the ankle with zero floating vertical gaps', () => {
  const footTypes: FootType[] = ['human', 'cloven_hoof', 'horse_hoof', 'avian', 'webbed', 'beast_paw'];
  for (const ft of footTypes) {
    const def = getPresetById('humanoid-ps1').create();
    def.visual.atlasResolution = 64;
    def.proportions.footType = ft;
    def.style.footwear = 'none';
    const asset = buildCharacter(def);
    assert.equal(asset.validation.errorCount, 0, `${ft} must build cleanly`);

    const legPart = asset.mesh.parts.find((p) => p.id === 'limb_leg_l');
    const footBone = asset.skeleton.bones.find((b) => b.id === 'leg_l/foot');
    assert.ok(legPart && footBone, `Expected leg_l mesh and foot bone for ${ft}`);
    if (!legPart || !footBone) continue;

    const ankleY = footBone.head[1];
    // Partition [0, ankleY] into 4 vertical bands and ensure every band has leg/foot vertices (no floating break!)
    const bandCounts = [0, 0, 0, 0];
    let minY = Infinity;
    for (let v = legPart.vertexStart; v < legPart.vertexStart + legPart.vertexCount; v++) {
      const y = asset.mesh.positions[v * 3 + 1];
      if (y < minY) minY = y;
      if (y >= 0 && y <= ankleY + 0.015) {
        const bi = Math.min(3, Math.max(0, Math.floor((y / Math.max(ankleY, 0.02)) * 4)));
        bandCounts[bi]++;
      }
    }
    assert.ok(minY <= 0.015, `${ft} must rest on floor (minY=${minY.toFixed(4)})`);
    for (let b = 0; b < 4; b++) {
      assert.ok(
        bandCounts[b] > 0,
        `${ft} has a floating vertical gap in ankle band ${b}/4 (counts=${JSON.stringify(bandCounts)}, ankleY=${ankleY.toFixed(4)})`,
      );
    }
  }
});

test('Walk and run animations advance lifted legs forward (+Z) and push planted legs backward (-Z) on biped, animal feet, centaur, and arachnid rigs', () => {
  const rotateVecByQuat = (v: [number, number, number], q: [number, number, number, number]): [number, number, number] => {
    const [vx, vy, vz] = v;
    const [qx, qy, qz, qw] = q;
    const tx = 2 * (qy * vz - qz * vy);
    const ty = 2 * (qz * vx - qx * vz);
    const tz = 2 * (qx * vy - qy * vx);
    return [
      vx + qw * tx + (qy * tz - qz * ty),
      vy + qw * ty + (qz * tx - qx * tz),
      vz + qw * tz + (qx * ty - qy * tx),
    ];
  };

  // 1. Biped (Minotaur with cloven hooves) + Centaur quadruped
  for (const presetId of ['minotaur-guardian', 'centaur-ranger'] as const) {
    const def = getPresetById(presetId).create();
    def.visual.atlasResolution = 64;
    const asset = buildCharacter(def);
    const thighBone = asset.skeleton.bones.find((b) => b.role === 'thigh' && b.side === 'left');
    const shinBone = asset.skeleton.bones.find((b) => b.role === 'shin' && b.side === 'left' && b.nodeId === thighBone?.nodeId);
    assert.ok(thighBone && shinBone, `Expected left thigh/shin on ${presetId}`);
    if (!thighBone || !shinBone) continue;

    for (const clip of ['walk', 'run'] as const) {
      // Phase 0 -> mid-swing for left leg (cos(0) = +1): knee MUST be flexed AND thigh sweeping FORWARD (+Z)!
      const pBefore = evaluateProceduralPose(clip, 0.96, asset.skeleton, asset.morphology.capabilities);
      const pMidSwing = evaluateProceduralPose(clip, 0.0, asset.skeleton, asset.morphology.capabilities);
      const pAfter = evaluateProceduralPose(clip, 0.04, asset.skeleton, asset.morphology.capabilities);
      const pMidStance = evaluateProceduralPose(clip, 0.5, asset.skeleton, asset.morphology.capabilities);
      const pStanceAfter = evaluateProceduralPose(clip, 0.54, asset.skeleton, asset.morphology.capabilities);

      const swingShinX = pMidSwing.boneRotations[shinBone.id][0];
      const stanceShinX = pMidStance.boneRotations[shinBone.id][0];
      assert.ok(
        swingShinX > stanceShinX + 0.12,
        `${presetId} ${clip}: knee must flex higher during swing (${swingShinX.toFixed(3)}) than stance (${stanceShinX.toFixed(3)})`,
      );

      const zBefore = rotateVecByQuat([0, -1, 0], pBefore.boneRotations[thighBone.id])[2];
      const zAfter = rotateVecByQuat([0, -1, 0], pAfter.boneRotations[thighBone.id])[2];
      assert.ok(
        zAfter > zBefore + 0.05,
        `${presetId} ${clip}: lifted swing leg must move FORWARD (+Z), got ${zBefore.toFixed(3)} -> ${zAfter.toFixed(3)}`,
      );

      const zStanceMid = rotateVecByQuat([0, -1, 0], pMidStance.boneRotations[thighBone.id])[2];
      const zStanceNext = rotateVecByQuat([0, -1, 0], pStanceAfter.boneRotations[thighBone.id])[2];
      assert.ok(
        zStanceNext < zStanceMid - 0.05,
        `${presetId} ${clip}: planted stance leg must push BACKWARD (-Z), got ${zStanceMid.toFixed(3)} -> ${zStanceNext.toFixed(3)}`,
      );
    }
  }

  // 2. Arachnid 8-leg forward scuttle: lifted left leg (+X) must sweep FORWARD (+Z) when lifted!
  const spiderDef = getPresetById('drider-weaver').create();
  spiderDef.visual.atlasResolution = 64;
  const spider = buildCharacter(spiderDef);
  const spThigh = spider.skeleton.bones.find((b) => b.id === 'leg_s0_l/thigh');
  assert.ok(spThigh, 'Expected arachnid leg_s0_l/thigh');
  if (spThigh) {
    const pA = evaluateProceduralPose('walk', 0.96, spider.skeleton, spider.morphology.capabilities);
    const pB = evaluateProceduralPose('walk', 0.04, spider.skeleton, spider.morphology.capabilities);
    const tipA = rotateVecByQuat([1, 0, 0], pA.boneRotations[spThigh.id]);
    const tipB = rotateVecByQuat([1, 0, 0], pB.boneRotations[spThigh.id]);
    assert.ok(tipA[1] > 0.05 && tipB[1] > 0.05, `Arachnid leg should be lifted at phase 0 (yA=${tipA[1].toFixed(3)}, yB=${tipB[1].toFixed(3)})`);
    assert.ok(
      tipB[2] > tipA[2] + 0.02,
      `Arachnid lifted leg must advance FORWARD (+Z), got zA=${tipA[2].toFixed(3)} -> zB=${tipB[2].toFixed(3)}`,
    );
  }
});

test('P0 Integrity: strict preset lookup, full recipe enum/range validation without silent mutation, and slot-derived GLB material surface', () => {
  // 1. Strict preset lookup rejects typos instead of falling back silently
  assert.equal(findPresetById('centaur-warden'), undefined);
  assert.equal(findPresetById('adventurer-ps1'), undefined);
  assert.throws(() => getPresetById('centaur-warden'), /Preset desconhecido/i);
  assert.throws(() => getPresetById('adventurer-ps1'), /Preset desconhecido/i);

  // 2. Recipe validation catches invalid enums, ranges, and palette colors
  const base = getPresetById('humanoid-ps1').create();
  const badHeight = cloneCharacterDefinition(base);
  badHeight.proportions.height = -2;
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(badHeight)), /intervalo/i);

  const badTop = cloneCharacterDefinition(base);
  (badTop.style as unknown as Record<string, unknown>).top = 'spacesuit_invalid';
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(badTop)), /style\.top/i);

  const badColor = cloneCharacterDefinition(base);
  badColor.visual.palette.skin = 'not-a-hex';
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(badColor)), /palette\.skin/i);

  // 3. Recipe validation does NOT silently mutate explicit bovine fields (geometry/UI enforces locks)
  const mino = getPresetById('minotaur-guardian').create();
  mino.facial.hairStyle = 'spiky_jrpg';
  mino.style.faceMask = 'urban_mask';
  const parsedMino = parseAndValidateRecipeJson(JSON.stringify(mino));
  assert.equal(parsedMino.facial.hairStyle, 'spiky_jrpg', 'Validator must not silently mutate explicit hairStyle');
  assert.equal(parsedMino.style.faceMask, 'urban_mask', 'Validator must not silently mutate explicit faceMask');

  // 4. buildCharacter keeps returned definition.visual.topologyDetail synchronized with modelingTier
  const tierTest = getPresetById('humanoid-ps1').create();
  tierTest.visual.modelingTier = 'retro-hd';
  tierTest.visual.topologyDetail = 'low';
  tierTest.visual.atlasResolution = 64;
  const builtTier = buildCharacter(tierTest);
  assert.equal(builtTier.definition.visual.topologyDetail, MODELING_TIERS['retro-hd'].topologyDetail);

  // 5. Export material surface derives roughness/metalness from active recipe material slots
  const minoAsset = buildCharacter(getPresetById('minotaur-guardian').create());
  const minoSurface = resolveExportMaterialSurface(minoAsset);
  assert.equal(minoSurface.source, 'recipe-slots', 'Minotaur with golden armor slot materials must derive surface from slots');
  assert.ok(minoSurface.metalness > 0.3, `Expected metallic export surface for minotaur armor, got ${minoSurface.metalness}`);
  assert.ok(minoSurface.roughness < 0.7, `Expected smoother export surface for minotaur armor, got ${minoSurface.roughness}`);
});

test('P1 Morphology: parametric headsTall archetypes (2.8 to 9.0 heads) scale head-to-body ratio monotonically with zero errors', () => {
  const base = getPresetById('humanoid-ps1').create();
  base.visual.atlasResolution = 64;
  let prevRatio = 0;

  for (const arch of HEAD_PROPORTION_ARCHETYPES) {
    const def = cloneCharacterDefinition(base);
    Object.assign(def.proportions, arch.patch);
    const asset = buildCharacter(def);
    assert.equal(asset.validation.errorCount, 0, `${arch.id}: validation errors ${JSON.stringify(asset.validation.issues)}`);
    assert.ok(asset.validation.passed, `${arch.id}: validation must pass`);
    assert.ok(
      Math.abs(asset.mesh.boundsMin[1]) < 0.04,
      `${arch.id}: feet should stay grounded near y=0 (got ${asset.mesh.boundsMin[1].toFixed(4)})`,
    );
    const ratio = asset.morphology.metrics.effectiveHeadsTall;
    assert.ok(
      ratio > prevRatio,
      `${arch.id}: effectiveHeadsTall (${ratio}) must strictly exceed previous archetype (${prevRatio})`,
    );
    prevRatio = ratio;
  }

  // Verify curated presets reflect their canonical Dossier head scales
  const chibi = buildCharacter(getPresetById('chibi-hero').create());
  assert.ok(
    chibi.morphology.metrics.effectiveHeadsTall < 3.6,
    `chibi-hero should measure as true chibi (<3.6 heads), got ${chibi.morphology.metrics.effectiveHeadsTall}`,
  );
  const knight = buildCharacter(getPresetById('heroic-knight').create());
  assert.ok(
    knight.morphology.metrics.effectiveHeadsTall >= 7.8,
    `heroic-knight should measure as heroic (>=7.8 heads), got ${knight.morphology.metrics.effectiveHeadsTall}`,
  );
});

test('P1 PRNG & Retro Dither: sfc32 determinism/uniformity and Bayer 4x4 vs PS1 GPU HW 4x4 RGB555 matrices', () => {
  // 1. sfc32 determinism & namespace isolation (Dossier §15)
  const s1 = createSfc32Stream('RC-A7K4M2', 'textures', 'atlas_main', 'grain');
  const s2 = createSfc32Stream('RC-A7K4M2', 'textures', 'atlas_main', 'grain');
  const sOther = createSfc32Stream('RC-A7K4M2', 'textures', 'atlas_main', 'weave');

  let sum = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const a = s1.next();
    const b = s2.next();
    assert.equal(a, b, 'sfc32 must be strictly deterministic');
    assert.ok(a >= 0 && a < 1, `sfc32 output out of [0,1): ${a}`);
    sum += a;
  }
  const mean = sum / N;
  assert.ok(Math.abs(mean - 0.5) < 0.03, `sfc32 mean should be close to 0.5, got ${mean.toFixed(4)}`);
  assert.notEqual(s1.seedInt, sOther.seedInt, 'Distinct purpose must produce distinct sfc32 stream');

  // 2. Bayer 4x4 & PS1 GPU HW 4x4 matrix invariants (Dossier §13)
  const bayerVals = BAYER_4X4_MATRIX.flat();
  assert.equal(new Set(bayerVals).size, 16, 'Bayer 4x4 must contain all 16 unique values 0..15');

  const ps1Vals = PS1_HW_DITHER_4X4_MATRIX.flat();
  assert.equal(ps1Vals.length, 16);
  assert.equal(Math.min(...ps1Vals), -4, 'PS1 HW dither min offset must be -4');
  assert.equal(Math.max(...ps1Vals), 3, 'PS1 HW dither max offset must be +3');
  assert.equal(
    ps1Vals.reduce((acc, v) => acc + v, 0),
    -8,
    'PS1 HW 4x4 table sum must be -8 (-0.5 LSB average)',
  );

  // 3. RGB555 quantization produces exact 5-bit multiples (0..31 / 31)
  for (const mode of ['bayer4x4', 'ps1_hw4x4', null] as const) {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (mode) {
          const off = evaluateDitherOffset(x, y, mode);
          assert.ok(Math.abs(off) <= 0.02, `Dither offset out of safe LSB band: ${off}`);
        }
        const q = quantizeRgb555Channel(0.47, x, y, mode);
        const step = Math.round(q * 31);
        assert.ok(Math.abs(q - step / 31) < 1e-6, `Quantized channel must be exact 1/31 step, got ${q}`);
        assert.ok(q >= 0 && q <= 1);
      }
    }
  }
});

test('P1 glTF 2.0 Structural Check: binary GLB accessors, JOINTS_0 bounds, WEIGHTS_0 normalization, and 5 clips match manifest', async () => {
  const prevFileReader = (globalThis as unknown as { FileReader?: unknown }).FileReader;
  if (typeof prevFileReader === 'undefined') {
    class NodeFileReader {
      result: ArrayBuffer | null = null;
      onloadend: (() => void) | null = null;
      onerror: ((err: unknown) => void) | null = null;
      readAsArrayBuffer(blob: Blob) {
        blob
          .arrayBuffer()
          .then((buf) => {
            this.result = buf;
            this.onloadend?.();
          })
          .catch((err) => this.onerror?.(err));
      }
    }
    (globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReader;
  }

  try {
    const asset = buildCharacter(getPresetById('minotaur-guardian').create());
    const glb = await buildGlbArrayBuffer(asset, { materialMode: 'standard', embedTexture: false });
    const dv = new DataView(glb);
    const jsonLen = dv.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen))) as {
      accessors: Array<{ bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }>;
      bufferViews: Array<{ byteOffset?: number; byteLength: number }>;
      meshes: Array<{ primitives: Array<{ attributes: Record<string, number> }> }>;
      skins: Array<{ joints: number[] }>;
      nodes: Array<{ name?: string }>;
      animations: Array<{ name: string; channels: Array<{ target: { node: number } }>; samplers: unknown[] }>;
    };

    const binHeaderOffset = 20 + jsonLen;
    assert.equal(dv.getUint32(binHeaderOffset + 4, true), 0x004e4942, 'Second GLB chunk must be BIN');
    const binOffset = binHeaderOffset + 8;

    const primAttrs = json.meshes[0].primitives[0].attributes;
    const jointCount = json.skins[0].joints.length;

    // Validate JOINTS_0 indices strictly < jointCount
    const jAcc = json.accessors[primAttrs.JOINTS_0];
    const jView = json.bufferViews[jAcc.bufferView];
    const jByteStart = binOffset + (jView.byteOffset ?? 0) + (jAcc.byteOffset ?? 0);
    const jointsArr =
      jAcc.componentType === 5121
        ? new Uint8Array(glb, jByteStart, jAcc.count * 4)
        : new Uint16Array(glb, jByteStart, jAcc.count * 4);
    for (let i = 0; i < jointsArr.length; i++) {
      assert.ok(jointsArr[i] < jointCount, `GLB JOINTS_0[${i}]=${jointsArr[i]} out of bounds (<${jointCount})`);
    }

    // Validate WEIGHTS_0 sum = 1 ± LBS_WEIGHT_TOLERANCE
    const wAcc = json.accessors[primAttrs.WEIGHTS_0];
    const wView = json.bufferViews[wAcc.bufferView];
    const wByteStart = binOffset + (wView.byteOffset ?? 0) + (wAcc.byteOffset ?? 0);
    const weightsArr = new Float32Array(glb, wByteStart, wAcc.count * 4);
    for (let v = 0; v < wAcc.count; v++) {
      const sum =
        weightsArr[v * 4] + weightsArr[v * 4 + 1] + weightsArr[v * 4 + 2] + weightsArr[v * 4 + 3];
      assert.ok(
        Math.abs(sum - 1) <= LBS_WEIGHT_TOLERANCE,
        `GLB WEIGHTS_0 vertex ${v} sum=${sum} exceeds tolerance ${LBS_WEIGHT_TOLERANCE}`,
      );
    }

    // Validate all 5 animation clips present & targeting valid node indices
    const animNames = new Set(json.animations.map((a) => a.name));
    for (const clip of Object.values(asset.clips)) {
      assert.ok(animNames.has(clip.id), `GLB missing expected animation clip "${clip.id}"`);
    }
    for (const anim of json.animations) {
      assert.ok(anim.channels.length > 0 && anim.samplers.length > 0, `Animation "${anim.name}" has empty channels`);
      for (const ch of anim.channels) {
        assert.ok(
          ch.target.node >= 0 && ch.target.node < json.nodes.length,
          `Animation "${anim.name}" targets invalid node index ${ch.target.node}`,
        );
      }
    }
  } finally {
    if (typeof prevFileReader === 'undefined') {
      delete (globalThis as unknown as { FileReader?: unknown }).FileReader;
    }
  }
});

test('P2 Budget Enforcement (R16: teto 3×): all 14 curated presets pass ps1-authentic (<=6600), n64-dreamcast (<=16500), and retro-hd (<=36000)', () => {
  assert.deepEqual(
    [MODELING_TIERS['ps1-authentic'].triangleBudgetMax, MODELING_TIERS['n64-dreamcast'].triangleBudgetMax, MODELING_TIERS['retro-hd'].triangleBudgetMax],
    [6600, 16500, 36000],
    'R16 (07/12/2026): user-approved 3× ceiling over the original 2200/5500/12000',
  );
  const tiers: ModelingTierId[] = ['ps1-authentic', 'n64-dreamcast', 'retro-hd'];
  for (const preset of CHARACTER_PRESETS) {
    for (const tierId of tiers) {
      const def = preset.create('RC-P2BUDG');
      def.visual.modelingTier = tierId;
      const asset = buildCharacter(def);
      const maxBudget = MODELING_TIERS[tierId].triangleBudgetMax;
      assert.ok(
        asset.mesh.triangleCount <= maxBudget,
        `Preset "${preset.id}" in tier "${tierId}" exceeded budget: ${asset.mesh.triangleCount} > ${maxBudget}`,
      );
    }
  }
});

test('P2 Console Mipmaps & Atlas LOD Manifest (Dossier §23.1–23.2): PS1/cutouts disable mipmaps, N64/DC enable trilinear, manifest exports LOD tiers', () => {
  // PS1 authentic keeps mipmaps OFF & nearest/nearest
  const ps1Cfg = resolveAtlasFilterConfig(RENDER_PROFILES['ps1-authentic'].shader, false);
  assert.equal(ps1Cfg.generateMipmaps, false);
  assert.equal(ps1Cfg.magFilter, 'nearest');
  assert.equal(ps1Cfg.minFilter, 'nearest');
  assert.equal(ps1Cfg.anisotropy, 1);

  // Clean gate / N64 linear enables trilinear mipmaps on opaque characters
  const cleanCfg = resolveAtlasFilterConfig(RENDER_PROFILES['clean-gate'].shader, false);
  assert.equal(cleanCfg.generateMipmaps, true);
  assert.equal(cleanCfg.magFilter, 'linear');
  assert.equal(cleanCfg.minFilter, 'linear_mipmap_linear');

  // Alpha-cutout skeletons ALWAYS force mipmaps OFF per Dossier §23.2 #5
  const cutoutCfg = resolveAtlasFilterConfig(RENDER_PROFILES['clean-gate'].shader, true);
  assert.equal(cutoutCfg.generateMipmaps, false);
  assert.equal(cutoutCfg.minFilter, 'linear');

  // Atlas LOD chain & derived texel density
  const lod256 = computeAtlasLodSpec(256, 1.76, false);
  assert.equal(lod256.recommendedPaddingPx, 2);
  assert.deepEqual(
    lod256.tiers.map((t) => t.resolution),
    [256, 128, 64],
  );
  assert.ok(lod256.estimatedTexelsPerMeter >= 120 && lod256.estimatedTexelsPerMeter <= 180);

  const lod512Mips = computeAtlasLodSpec(512, 1.76, true);
  assert.equal(lod512Mips.recommendedPaddingPx, 8);
  assert.deepEqual(
    lod512Mips.tiers.map((t) => t.resolution),
    [512, 256, 128],
  );

  // Manifest payload check on skeleton (alpha cutout) vs adventurer
  const skelAsset = buildCharacter(getPresetById('skeleton-ps1').create('RC-SKEL'));
  const skelManifest = buildShaderManifest(skelAsset);
  assert.equal(skelManifest.textureAtlas.alphaMode, 'MASK');
  assert.equal(skelManifest.textureAtlas.mipmaps, false);
  assert.equal(skelManifest.textureAtlas.lod.tiers.length, 3);
  assert.ok(skelManifest.character.effectiveHeadsTall > 5);
});

test('P2 Era Style Presets (§21) & Shader Validation: all 17 era styles produce valid recipes and respect palette lock', () => {
  assert.equal(ERA_STYLE_PRESETS.length, 17);
  for (const style of ERA_STYLE_PRESETS) {
    const draft = getPresetById('humanoid-ps1').create('RC-ERA21');
    const origSkin = draft.visual.palette.skin;
    const origCloth = draft.visual.palette.primaryCloth;

    // 1. Respect palette lock when applyPalette: false
    applyEraStyleToDraft(draft, style.id, { applyPalette: false, applyHeadsTall: false });
    assert.equal(draft.visual.palette.primaryCloth, origCloth, `Palette lock violated on ${style.id}`);
    assert.equal(draft.visual.palette.skin, origSkin);

    // 2. Full application passes strict recipe validation & builds cleanly
    applyEraStyleToDraft(draft, style.id, { applyPalette: true, applyHeadsTall: true });
    const parsed = parseAndValidateRecipeJson(JSON.stringify(draft));
    assert.equal(parsed.visual.atlasResolution, style.atlasResolution);
    assert.equal(parsed.proportions.headsTall, style.suggestedHeadsTall);
    assert.equal(Boolean(parsed.visual.shader.celShading), Boolean(style.shader.celShading));
  }

  // Invalid optional shader params rejected by validator
  const badMip = getPresetById('humanoid-ps1').create();
  (badMip.visual.shader as unknown as Record<string, unknown>).mipmaps = 'yes';
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(badMip)), /mipmaps/i);

  const badFogNear = getPresetById('humanoid-ps1').create();
  badFogNear.visual.shader.fogNear = 99;
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(badFogNear)), /fogNear/i);

  const badCelOutline = getPresetById('humanoid-ps1').create();
  badCelOutline.visual.shader.celOutlineWidth = 0.5;
  assert.throws(() => parseAndValidateRecipeJson(JSON.stringify(badCelOutline)), /celOutlineWidth/i);
});

test('Garment clavicle envelope, tunic/skirt drape rig, snug waist/belt fit, and equine/bovine head accessory adaptation', () => {
  // 1. Chainmail / Tunic over pants receives auxiliary skirt drape bones & zero severe pose collisions
  const chainDef = getPresetById('humanoid-ps1').create('RC-CHAIN-FIT');
  chainDef.visual.atlasResolution = 64;
  chainDef.style.top = 'chainmail';
  chainDef.style.bottom = 'pants';
  chainDef.style.belt = 'leather_belt';
  chainDef.style.cape = 'shoulder_mantle';
  chainDef.style.neckwear = 'necklace';
  chainDef.proportions.musculature = 0.88;
  const chainAsset = buildCharacter(chainDef);
  assert.ok(
    chainAsset.skeleton.bones.some((b) => b.id === 'garment_skirt/front'),
    'Chainmail/tunic over pants must include auxiliary skirt drape bones',
  );
  assert.equal(chainAsset.validation.poseCollision.severeConflictCount, 0);

  // 2. Narrow waist + wide hips with skirt & belt hugs the waist instead of creating a hula-hoop gap
  const waistDef = getPresetById('humanoid-ps1').create('RC-WAIST-FIT');
  waistDef.visual.atlasResolution = 64;
  waistDef.proportions.waistWidth = 0.72;
  waistDef.proportions.hipWidth = 1.28;
  waistDef.style.top = 'tshirt';
  waistDef.style.bottom = 'skirt_short';
  waistDef.style.belt = 'leather_belt';
  const waistAsset = buildCharacter(waistDef);
  const beltPart = waistAsset.mesh.parts.find((p) => p.id.startsWith('accessory_belt_'));
  assert.ok(beltPart, 'Expected belt part');
  const waistPelvisY = waistAsset.morphology.metrics.pelvisY;
  const waistTorsoH = waistAsset.morphology.metrics.torsoTopY - waistPelvisY;
  const waistBeltY = waistPelvisY + waistTorsoH * 0.2;
  let maxMidBeltX = 0;
  let maxAllBeltX = 0;
  for (let v = beltPart.vertexStart; v < beltPart.vertexStart + beltPart.vertexCount; v++) {
    const x = Math.abs(waistAsset.mesh.positions[v * 3]);
    const y = waistAsset.mesh.positions[v * 3 + 1];
    if (x > maxAllBeltX) maxAllBeltX = x;
    if (Math.abs(y - waistBeltY) < 0.012 && x > maxMidBeltX) maxMidBeltX = x;
  }
  // With waistWidth=0.72 (~0.088 m) and hipWidth=1.28 (~0.173 m), belt midline must hug the waist (< 0.145 m)
  assert.ok(
    maxMidBeltX > 0.08 && maxMidBeltX < 0.145 && maxAllBeltX < 0.162,
    `Expected belt to hug narrow waist (mid < 0.145 m, all < 0.162 m), got mid=${maxMidBeltX.toFixed(4)}, all=${maxAllBeltX.toFixed(4)}`,
  );

  // 3. Centaur / Equine / Bovine head adapts eyewear, earrings, and open_helm to high orbital & ear sockets
  const centaurDef = getPresetById('minotaur-guardian').create('RC-CENTAUR-HEAD');
  applyBodyPlan(centaurDef, 'centaur');
  centaurDef.visual.atlasResolution = 64;
  centaurDef.facial.headFamily = 'bovine';
  centaurDef.style.helmet = 'open_helm';
  centaurDef.style.eyewear = 'glasses_round';
  centaurDef.style.earrings = 'hoops';
  const centaurAsset = buildCharacter(centaurDef);
  assert.equal(centaurAsset.validation.errorCount, 0);

  const hY = centaurAsset.morphology.metrics.headCenterY;
  const hRy = centaurAsset.morphology.metrics.headRadiusY;
  const eyePart = centaurAsset.mesh.parts.find((p) => p.id.startsWith('accessory_eyewear_'));
  const earPart = centaurAsset.mesh.parts.find((p) => p.id.startsWith('accessory_earrings_'));
  assert.ok(eyePart && earPart, 'Expected eyewear and earrings parts on bovine head');

  let sumEyeY = 0;
  let countEye = 0;
  for (let v = eyePart.vertexStart; v < eyePart.vertexStart + eyePart.vertexCount; v++) {
    sumEyeY += centaurAsset.mesh.positions[v * 3 + 1];
    countEye++;
  }
  const avgEyeY = sumEyeY / Math.max(1, countEye);
  assert.ok(
    avgEyeY > hY + hRy * 0.15,
    `Expected bovine eyewear above snout at high orbital plane (> ${(hY + hRy * 0.15).toFixed(3)}), got ${avgEyeY.toFixed(3)}`,
  );

  let sumEarY = 0;
  let countEar = 0;
  for (let v = earPart.vertexStart; v < earPart.vertexStart + earPart.vertexCount; v++) {
    sumEarY += centaurAsset.mesh.positions[v * 3 + 1];
    countEar++;
  }
  const avgEarY = sumEarY / Math.max(1, countEar);
  assert.ok(
    avgEarY > hY + hRy * 0.08,
    `Expected bovine earrings anchored to high ear pinnae (> ${(hY + hRy * 0.08).toFixed(3)}), got ${avgEarY.toFixed(3)}`,
  );
});

test('Onda 3 (P3): randomizeCharacter covers full schema parameters and respects category locks', () => {
  const base = getPresetById('humanoid-ps1').create('RC-BASE-O3');
  const seenLegStyles = new Set<string>();
  const seenFootTypes = new Set<string>();
  const seenExpressions = new Set<string>();
  const seenWalkPaces = new Set<string>();
  let minHeight = Infinity;
  let maxHeight = -Infinity;
  let sawMultiToneHair = false;

  for (let i = 1; i <= 40; i++) {
    const rnd = randomizeCharacter(base, i);
    if (rnd.style.legStyle) seenLegStyles.add(rnd.style.legStyle);
    if (rnd.proportions.footType) seenFootTypes.add(rnd.proportions.footType);
    if (rnd.facial.expression) seenExpressions.add(rnd.facial.expression);
    if (rnd.proportions.walkPace) seenWalkPaces.add(rnd.proportions.walkPace);
    if (rnd.proportions.height < minHeight) minHeight = rnd.proportions.height;
    if (rnd.proportions.height > maxHeight) maxHeight = rnd.proportions.height;
    if (rnd.facial.hairColor?.secondary || rnd.facial.hairColor?.tip) {
      sawMultiToneHair = true;
    }
    const validated = parseAndValidateRecipeJson(JSON.stringify(rnd));
    assert.equal(validated.seed, rnd.seed);
  }

  assert.ok(seenLegStyles.size >= 2, `Expected multiple legStyle values, got ${[...seenLegStyles].join(', ')}`);
  assert.ok(seenFootTypes.size >= 4, `Expected diverse footType values, got ${[...seenFootTypes].join(', ')}`);
  assert.ok(seenExpressions.size >= 5, `Expected diverse facial expressions, got ${[...seenExpressions].join(', ')}`);
  assert.ok(seenWalkPaces.size >= 3, `Expected diverse walkPace values, got ${[...seenWalkPaces].join(', ')}`);
  assert.ok(maxHeight - minHeight > 0.7, `Expected height span across [1.05..2.35], got [${minHeight}, ${maxHeight}]`);
  assert.ok(sawMultiToneHair, 'Expected randomizeCharacter to populate multi-tone hairColor');

  const lockedSet = new Set<string>(['group.body', 'group.palette']);
  const lockedRnd = randomizeCharacter(base, 77, lockedSet);
  assert.deepEqual(lockedRnd.proportions, base.proportions, 'group.body lock must preserve proportions');
  assert.deepEqual(lockedRnd.visual.palette, base.visual.palette, 'group.palette lock must preserve palette');
});

test('Randomize: unlocked rolls never produce chibi/big-head proportions; user-locked chibi is preserved', () => {
  const base = getPresetById('humanoid-ps1').create('RC-RAND-PROP');
  for (let i = 1; i <= 200; i++) {
    const rnd = randomizeCharacter(base, i);
    const headsTall = rnd.proportions.headsTall ?? 7.2;
    const headScale = rnd.proportions.headScale;
    assert.ok(headsTall >= 5.0, `seed ${i}: random headsTall ${headsTall} is in the chibi/big-head zone (<5.0)`);
    assert.ok(headScale <= 1.2, `seed ${i}: derived headScale ${headScale} would inflate the head`);
    assert.ok(
      headsTall / headScale >= 4.0,
      `seed ${i}: effective proportion ${(headsTall / headScale).toFixed(2)} heads is chibi/big-head`,
    );
  }

  // User-marked chibi (archetype picked and proportions locked in the UI) must survive randomize verbatim.
  const chibiMarked = getPresetById('chibi-hero').create('RC-RAND-CHIBI');
  const lockedRnd = randomizeCharacter(
    chibiMarked,
    7,
    new Set(['proportions.headsTall', 'proportions.headScale']),
  );
  assert.equal(lockedRnd.proportions.headsTall, chibiMarked.proportions.headsTall);
  assert.equal(lockedRnd.proportions.headScale, chibiMarked.proportions.headScale);
  assert.ok(
    (lockedRnd.proportions.headsTall ?? 7.2) < 5.0,
    'locked chibi proportion must be preserved, not re-rolled into the normal range',
  );
});

test('Onda 3 (P3): OoT 8x4 facial expression 1-byte encoder and procedural atlas expression rendering', () => {
  const expressions: FaceExpressionId[] = [
    'neutral',
    'happy',
    'angry',
    'surprised',
    'sad',
    'wink',
    'shock',
    'determined',
  ];
  const seenCodes = new Set<number>();
  const seenAtlasHashes = new Set<string>();

  for (const expr of expressions) {
    const def = getPresetById('humanoid-ps1').create('RC-OOT-FACE');
    def.visual.atlasResolution = 64;
    def.facial.expression = expr;
    const spec = encodeOotFaceExpression(def.facial);
    assert.equal(spec.byte, ((spec.eyeIndex & 0x0f) << 4) | (spec.mouthIndex & 0x0f));
    assert.match(spec.hex, /^0x[0-9A-F]{2}$/);
    seenCodes.add(spec.byte);

    const asset = buildCharacter(def);
    seenAtlasHashes.add(asset.atlas.hash);
  }

  assert.equal(seenCodes.size, expressions.length, 'Each named OoT expression must map to a distinct 1-byte code');
  assert.ok(seenAtlasHashes.size >= 7, `Expected distinct procedural face atlas hashes, got ${seenAtlasHashes.size}`);
});

test('Onda 3 (P3): 24fps walk cadence presets, 2-bone analytical leg IK, idle collision audit, and CraftSuite export slug', () => {
  assert.equal(WALK_CYCLE_24FPS.brisk.framesPerCycle, 16);
  assert.equal(WALK_CYCLE_24FPS.normal.framesPerCycle, 24);
  assert.equal(WALK_CYCLE_24FPS.slow.framesPerCycle, 32);
  assert.equal(WALK_CYCLE_24FPS.tired.framesPerCycle, 40);
  assert.equal(WALK_CYCLE_24FPS.keyPosesPerStep, 4);
  assert.equal(resolveWalkCycleSpec('normal').framesPerCycle, 24);

  const briskDef = getPresetById('humanoid-ps1').create();
  briskDef.seed = 'RC-PACE';
  briskDef.visual.atlasResolution = 64;
  briskDef.proportions.walkPace = 'brisk';
  const briskAsset = buildCharacter(briskDef);

  const slowDef = getPresetById('humanoid-ps1').create();
  slowDef.seed = 'RC-PACE';
  slowDef.visual.atlasResolution = 64;
  slowDef.proportions.walkPace = 'slow';
  const slowAsset = buildCharacter(slowDef);

  assert.ok(
    Math.abs(briskAsset.clips.walk.duration - 16 / 24) < 0.01,
    `Expected brisk walk duration ~0.667s, got ${briskAsset.clips.walk.duration}`,
  );
  assert.ok(
    Math.abs(slowAsset.clips.walk.duration - 32 / 24) < 0.01,
    `Expected slow walk duration ~1.333s, got ${slowAsset.clips.walk.duration}`,
  );
  assert.ok(slowAsset.clips.run.duration > briskAsset.clips.run.duration);

  const ikSolution = solveTwoBoneLegIK(0.42, 0.40, 0.72, -0.1);
  assert.ok(ikSolution.kneeBend > 0.2, `Expected positive knee flexion when targetReach < L1+L2, got ${ikSolution.kneeBend}`);
  assert.ok(Number.isFinite(ikSolution.thighPitch) && Number.isFinite(ikSolution.ankleFlatPitch));

  assert.ok(
    briskAsset.validation.poseCollision?.evaluatedClips.includes('idle') &&
      briskAsset.validation.poseCollision?.evaluatedClips.length === 5 &&
      (briskAsset.validation.poseCollision?.sampledFrames ?? 0) >= 9,
    `Expected 5 clips including idle and >= 9 sampledFrames, got ${briskAsset.validation.poseCollision?.sampledFrames}`,
  );

  const slug = formatCraftSuiteSlug(briskAsset);
  assert.equal(slug, 'retrocraft-biped-humanoid-ps1-rc-pace');
});

test('R15: 3-tier Geometric LOD chain (LOD0 > LOD1 > LOD2) shares skeleton and UV atlas with normalized LBS weights across all 14 presets', () => {
  for (const preset of CHARACTER_PRESETS) {
    const def = preset.create('RC-R15-LOD');
    def.visual.atlasResolution = 64;
    const asset = buildCharacter(def);
    assert.ok(asset.geometryLods, `${preset.id}: expected geometryLods on BuiltCharacterAsset`);
    const { lod0, lod1, lod2 } = asset.geometryLods!;

    assert.strictEqual(lod0, asset.mesh, `${preset.id}: lod0 must equal base asset.mesh`);
    assert.ok(
      lod0.triangleCount > lod1.triangleCount && lod1.triangleCount > lod2.triangleCount,
      `${preset.id}: expected strictly descending triangle counts LOD0 (${lod0.triangleCount}) > LOD1 (${lod1.triangleCount}) > LOD2 (${lod2.triangleCount})`,
    );
    assert.equal(
      lod1.parts.length,
      lod0.parts.length,
      `${preset.id}: LOD1 must preserve all ${lod0.parts.length} submesh parts`,
    );
    assert.equal(
      lod2.parts.length,
      lod0.parts.length,
      `${preset.id}: LOD2 must preserve all ${lod0.parts.length} submesh parts`,
    );

    // Validate LOD1 and LOD2 meshes against the shared CompiledSkeleton
    for (const [label, lodMesh] of [
      ['LOD1', lod1],
      ['LOD2', lod2],
    ] as const) {
      const report = validateBuiltAsset(
        lodMesh,
        asset.skeleton,
        asset.morphology,
        asset.profile,
        asset.modelingTier,
      );
      assert.equal(report.errorCount, 0, `${preset.id} ${label} validation errors: ${JSON.stringify(report.issues)}`);
      assert.equal(report.nonFiniteValues, 0, `${preset.id} ${label} has non-finite values`);
      assert.ok(report.maxSkinWeightError <= LBS_WEIGHT_TOLERANCE, `${preset.id} ${label} LBS weight error ${report.maxSkinWeightError}`);
    }

    const manifest = buildShaderManifest(asset);
    assert.equal(manifest.geometryLod.lod0Triangles, lod0.triangleCount);
    assert.equal(manifest.geometryLod.lod1Triangles, lod1.triangleCount);
    assert.equal(manifest.geometryLod.lod2Triangles, lod2.triangleCount);
    assert.equal(manifest.geometryLod.tiers.length, 3);
  }
});

test('R14: In-repo glTF 2.0 binary conformance validator and Three.js GLTFLoader round-trip verification across body plans and material modes', async () => {
  const prevFileReader = (globalThis as unknown as { FileReader?: unknown }).FileReader;
  if (typeof prevFileReader === 'undefined') {
    class NodeFileReaderPolyfill {
      public result: ArrayBuffer | string | null = null;
      public onloadend: (() => void) | null = null;
      public onload: (() => void) | null = null;
      public onerror: ((err: unknown) => void) | null = null;
      public readAsArrayBuffer(blob: Blob): void {
        blob
          .arrayBuffer()
          .then((buf) => {
            this.result = buf;
            if (this.onload) this.onload();
            if (this.onloadend) this.onloadend();
          })
          .catch((err) => {
            if (this.onerror) this.onerror(err);
          });
      }
      public readAsDataURL(blob: Blob): void {
        blob
          .arrayBuffer()
          .then((buf) => {
            const b64 = Buffer.from(buf).toString('base64');
            this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
            if (this.onload) this.onload();
            if (this.onloadend) this.onloadend();
          })
          .catch((err) => {
            if (this.onerror) this.onerror(err);
          });
      }
    }
    (globalThis as unknown as { FileReader: unknown }).FileReader = NodeFileReaderPolyfill;
  }

  try {
    const cases: Array<{
      label: string;
      buildDef: () => ReturnType<typeof CHARACTER_PRESETS[0]['create']>;
      materialMode: 'standard' | 'unlit';
      lodLevel?: 0 | 1 | 2;
    }> = [
      {
        label: 'biped-standard-lod0',
        buildDef: () => {
          const d = getPresetById('humanoid-ps1').create('RC-R14-BIP');
          d.visual.atlasResolution = 64;
          return d;
        },
        materialMode: 'standard',
        lodLevel: 0,
      },
      {
        label: 'biped-unlit-lod1',
        buildDef: () => {
          const d = getPresetById('skeleton-ps1').create('RC-R14-UNLIT');
          d.visual.atlasResolution = 64;
          return d;
        },
        materialMode: 'unlit',
        lodLevel: 1,
      },
      {
        label: 'centaur-standard-lod0',
        buildDef: () => {
          const d = getPresetById('minotaur-guardian').create('RC-R14-CEN');
          applyBodyPlan(d, 'centaur');
          d.visual.atlasResolution = 64;
          return d;
        },
        materialMode: 'standard',
        lodLevel: 0,
      },
      {
        label: 'arachnid-standard-lod2',
        buildDef: () => {
          const d = getPresetById('drider-weaver').create('RC-R14-ARA');
          applyBodyPlan(d, 'arachnid');
          d.visual.atlasResolution = 64;
          return d;
        },
        materialMode: 'standard',
        lodLevel: 2,
      },
      {
        label: 'serpentine-unlit-lod0',
        buildDef: () => {
          const d = getPresetById('naga-oracle').create('RC-R14-SER');
          applyBodyPlan(d, 'serpentine');
          d.visual.atlasResolution = 64;
          return d;
        },
        materialMode: 'unlit',
        lodLevel: 0,
      },
    ];

    for (const c of cases) {
      const asset = buildCharacter(c.buildDef());
      const glb = await buildGlbArrayBuffer(asset, {
        materialMode: c.materialMode,
        embedTexture: false,
        lodLevel: c.lodLevel ?? 0,
      });

      // 1. Binary GLB 2.0 structural & mathematical conformance validation
      const validation = validateGlbBinary(glb);
      assert.equal(
        validation.valid,
        true,
        `${c.label} failed GLB conformance validation: ${validation.errors.join('; ')}`,
      );
      assert.equal(validation.stats.jointCount, asset.skeleton.bones.length, `${c.label}: jointCount mismatch`);
      assert.equal(validation.stats.socketNodeCount, asset.morphology.sockets.length, `${c.label}: socketNodeCount mismatch`);
      assert.ok(validation.stats.maxWeightSumError <= LBS_WEIGHT_TOLERANCE * 2, `${c.label}: WEIGHTS_0 error ${validation.stats.maxWeightSumError}`);
      assert.ok(validation.stats.minIbmDeterminant > 0.1, `${c.label}: min IBM determinant ${validation.stats.minIbmDeterminant}`);
      if (c.materialMode === 'unlit') {
        assert.ok(validation.stats.extensionsUsed.includes('KHR_materials_unlit'), `${c.label}: missing KHR_materials_unlit`);
      }

      // 2. Three.js GLTFLoader round-trip reconstruction & AnimationMixer evaluation
      const roundTrip = await roundTripGlbWithThreeLoader(glb);
      assert.equal(
        roundTrip.passed,
        true,
        `${c.label} failed GLTFLoader round-trip: ${roundTrip.errors.join('; ')}`,
      );
      assert.equal(roundTrip.skinnedMeshCount, 1, `${c.label}: expected 1 SkinnedMesh`);
      assert.equal(roundTrip.boneCount, asset.skeleton.bones.length, `${c.label}: round-trip boneCount mismatch`);
      assert.equal(roundTrip.socketNodeCount, asset.morphology.sockets.length, `${c.label}: round-trip socketNodeCount mismatch`);
      const expectedLodMesh =
        c.lodLevel === 1
          ? asset.geometryLods!.lod1
          : c.lodLevel === 2
            ? asset.geometryLods!.lod2
            : asset.geometryLods!.lod0;
      assert.equal(roundTrip.triangleCount, expectedLodMesh.triangleCount, `${c.label}: round-trip triangleCount mismatch`);
      assert.equal(roundTrip.retrocraftExtras?.seed, asset.definition.seed, `${c.label}: retrocraft.seed mismatch`);
      assert.equal(roundTrip.retrocraftExtras?.lodLevel, c.lodLevel ?? 0, `${c.label}: retrocraft.lodLevel mismatch`);
    }
  } finally {
    if (typeof prevFileReader === 'undefined') {
      delete (globalThis as unknown as { FileReader?: unknown }).FileReader;
    }
  }
});







test('Centaur: equine proportions stay inside the Dossier ranges (withers, barrel, cannon, hock)', () => {
  const asset = buildCharacter(getPresetById('centaur-ranger').create());
  const chassis = asset.mesh.parts.find((p) => p.id === 'body_centaur_chassis');
  assert.ok(chassis, 'centaur must emit a chassis part');

  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let v = chassis.vertexStart; v < chassis.vertexStart + chassis.vertexCount; v++) {
    for (let k = 0; k < 3; k++) {
      const x = asset.mesh.positions[v * 3 + k];
      lo[k] = Math.min(lo[k], x);
      hi[k] = Math.max(hi[k], x);
    }
  }
  let totalH = 0;
  for (let i = 1; i < asset.mesh.positions.length; i += 3) totalH = Math.max(totalH, asset.mesh.positions[i]);

  const m = asset.morphology.metrics;
  const torso = m.torsoTopY - m.pelvisY;
  const backTop = hi[1];
  const bone = (id: string) => {
    const b = asset.skeleton.bones.find((x) => x.id === id);
    assert.ok(b, `missing bone ${id}`);
    return b;
  };
  const front = bone('leg_l/thigh');
  const frontShin = bone('leg_l/shin');
  const hind = bone('leg_hind_l/thigh');
  const hindShin = bone('leg_hind_l/shin');

  // Withers ≈ 4 ft under a ~7 ft creature (§20.7c): 0.52–0.60 of total height.
  assert.ok(backTop / totalH > 0.5 && backTop / totalH < 0.6, `withers/height ${(backTop / totalH).toFixed(3)}`);
  // Barrel ≈ 1.5× (§24.1) to ≈ 2× (§20.7c) the human torso (loft caps add a few percent).
  const barrelRatio = (hi[2] - lo[2]) / torso;
  assert.ok(barrelRatio > 1.5 && barrelRatio < 2.1, `barrel/torso ${barrelRatio.toFixed(3)}`);
  // A real barrel is deep, not a tube: depth ≥ 40% of the withers height.
  assert.ok((hi[1] - lo[1]) / backTop >= 0.4, 'barrel too shallow');
  // Legs are about half the withers height below the belly.
  assert.ok(lo[1] / backTop > 0.45 && lo[1] / backTop < 0.62, `belly clearance ${(lo[1] / backTop).toFixed(3)}`);
  // Carpus/hock sit low (35–45% of the span) instead of at a human knee's ~60%.
  assert.ok(frontShin.head[1] / backTop < 0.45, 'carpus too high (human-knee proportions)');
  assert.ok(hindShin.head[1] / backTop < 0.45, 'hock too high (human-knee proportions)');
  // Forelegs are nearly straight below the carpus; the hock points rearward and the cannon returns forward.
  assert.ok(Math.abs(frontShin.head[2] - front.head[2]) < 0.06, 'foreleg carpus not under the shoulder');
  assert.ok(hindShin.head[2] < hind.head[2] - 0.05, 'hock must sit behind the hip');
  assert.ok(hindShin.tail[2] > hindShin.head[2], 'hind cannon must return forward to the fetlock');
  assert.equal(asset.validation.passed, true, 'reshaped centaur must still pass validation');
});

// ---------------------------------------------------------------------------------------------
// R16 Fase A: crânio por estações, amostragem angular frontal, nariz integrado, órbitas alinhadas
// ---------------------------------------------------------------------------------------------
type R16Def = ReturnType<(typeof CHARACTER_PRESETS)[number]['create']>;
const R16_TIERS = ['ps1-authentic', 'n64-dreamcast', 'retro-hd'] as const;

function buildR16Head(family: string, tier: string, mutate?: (d: R16Def) => void) {
  const def = CHARACTER_PRESETS[0].create();
  def.facial.headFamily = family as R16Def['facial']['headFamily'];
  def.visual.modelingTier = tier as R16Def['visual']['modelingTier'];
  def.visual.atlasResolution = 64;
  mutate?.(def);
  const asset = buildCharacter(def);
  assert.equal(asset.validation.passed, true, `${family}/${tier}: validation`);
  const part = asset.mesh.parts.find((p) => p.id === 'head_cranium');
  assert.ok(part, 'head_cranium part');
  const bone = asset.skeleton.bones[asset.skeleton.idToIndex['head_primary/head']];
  return { asset, part, cx: bone.head[0], cz: bone.head[2], cy: asset.morphology.metrics.headCenterY, def };
}

test('R16 A: >=55% of head_cranium vertices sit in the front hemisphere (+-75deg from +Z) for organic families', () => {
  // head_cranium inclui nariz, orelhas e presas: a medida vale para a peça inteira.
  for (const family of ['human', 'elf', 'orc', 'feline', 'reptilian']) {
    for (const tier of R16_TIERS) {
      const { asset, part, cx, cz } = buildR16Head(family, tier);
      let front = 0;
      for (let i = part.vertexStart; i < part.vertexStart + part.vertexCount; i++) {
        const ang = (Math.abs(Math.atan2(asset.mesh.positions[i * 3] - cx, asset.mesh.positions[i * 3 + 2] - cz)) * 180) / Math.PI;
        if (ang <= 75) front++;
      }
      const share = front / part.vertexCount;
      assert.ok(share >= 0.55, `${family}/${tier}: front share ${(share * 100).toFixed(1)}% < 55%`);
    }
  }
});

test('R16 A: nose is real geometry projecting >=12% of rz beyond the face plane, and scales with noseProjection', () => {
  for (const tier of R16_TIERS) {
    const protrusion = (mutate?: (d: R16Def) => void) => {
      const { asset, part, cx, cz, cy } = buildR16Head('human', tier, mutate);
      const m = asset.morphology.metrics;
      let maxZ = -Infinity;
      for (let i = part.vertexStart; i < part.vertexStart + part.vertexCount; i++) {
        const x = asset.mesh.positions[i * 3] - cx;
        const y = asset.mesh.positions[i * 3 + 1] - cy;
        if (Math.abs(x) < 0.1 * m.headRadiusX && y > -0.3 * m.headRadiusY && y < -0.1 * m.headRadiusY) {
          maxZ = Math.max(maxZ, asset.mesh.positions[i * 3 + 2] - cz);
        }
      }
      return maxZ / m.headRadiusZ;
    };
    const flat = protrusion((d) => { d.facial.noseStyle = 'flat'; });
    const normal = protrusion((d) => { d.facial.noseStyle = 'straight'; d.facial.noseProjection = 1; });
    const big = protrusion((d) => { d.facial.noseStyle = 'straight'; d.facial.noseProjection = 1.6; });
    assert.ok(normal - flat >= 0.12, `${tier}: nose projects ${(100 * (normal - flat)).toFixed(1)}% of rz (< 12%)`);
    assert.ok(big > normal + 0.03, `${tier}: noseProjection 1.6 must project more than 1.0`);
  }
});

test('R16 A: painted eyes land on the recessed orbits (geometry, UV and world angle agree)', () => {
  for (const tier of R16_TIERS) {
    const eyed = buildR16Head('human', tier);
    const blind = buildR16Head('human', tier, (d) => { d.facial.eyeCount = 0; });
    assert.equal(eyed.part.vertexCount, blind.part.vertexCount, 'eye count must not change topology');
    const f = ATLAS_REGIONS.face.rect;
    const eyes = computeFaceUvEyes(eyed.def.facial.eyeCount, 'human', eyed.def.facial.eyeSpacing, eyed.def.facial.eyeHeight);
    assert.equal(eyes.length, 2);
    // vértice mais afundado de cada lado = centro da órbita real.
    for (const [eu, ev] of eyes) {
      const side = eu < 0.5 ? -1 : 1;
      let best = -1;
      let at = -1;
      for (let k = 0; k < eyed.part.vertexCount; k++) {
        const i = eyed.part.vertexStart + k;
        const j = blind.part.vertexStart + k;
        if (Math.sign(eyed.asset.mesh.positions[i * 3] - eyed.cx) !== side) continue;
        const d = Math.hypot(
          eyed.asset.mesh.positions[i * 3] - blind.asset.mesh.positions[j * 3],
          eyed.asset.mesh.positions[i * 3 + 1] - blind.asset.mesh.positions[j * 3 + 1],
          eyed.asset.mesh.positions[i * 3 + 2] - blind.asset.mesh.positions[j * 3 + 2],
        );
        if (d > best) { best = d; at = i; }
      }
      assert.ok(best > 0.003, `${tier}: orbit recess too shallow (${(best * 1000).toFixed(1)} mm)`);
      const lu = (eyed.asset.mesh.uvs[at * 2] - f.u0) / (f.u1 - f.u0);
      const lv = (eyed.asset.mesh.uvs[at * 2 + 1] - f.v0) / (f.v1 - f.v0);
      assert.ok(Math.abs(lu - eu) <= 0.04 && Math.abs(lv - ev) <= 0.05,
        `${tier}: recess at face uv (${lu.toFixed(3)},${lv.toFixed(3)}) vs painted eye (${eu.toFixed(3)},${ev.toFixed(3)})`);
      const ang = (Math.atan2(eyed.asset.mesh.positions[at * 3] - eyed.cx, eyed.asset.mesh.positions[at * 3 + 2] - eyed.cz) * 180) / Math.PI;
      const expected = (faceUvToLoft(eu, ev).uFrac - 0.5) * 360; // 0.5 = front (+Z)
      assert.ok(Math.sign(ang) === side, `${tier}: orbit on the wrong side (${ang.toFixed(1)}deg)`);
      assert.ok(Math.abs(Math.abs(ang) - Math.abs(expected)) <= 12, `${tier}: orbit at ${ang.toFixed(1)}deg, painter says ${expected.toFixed(1)}deg`);
    }
  }
});

// ---------------------------------------------------------------------------------------------
// R16 Fase B: centauro — barril domina o orçamento, junção sem fresta, cauda com volume
// ---------------------------------------------------------------------------------------------
function buildR16Centaur(tier: string) {
  const def = getPresetById('centaur-ranger').create();
  def.visual.modelingTier = tier as R16Def['visual']['modelingTier'];
  const asset = buildCharacter(def);
  assert.equal(asset.validation.passed, true, `centaur/${tier}: validation`);
  const part = (id: string) => {
    const p = asset.mesh.parts.find((x) => x.id === id);
    assert.ok(p, `centaur/${tier}: missing part ${id}`);
    return p;
  };
  return { asset, part };
}

// Ray parity against one part's triangles; the ray is tilted to avoid grazing shared edges.
function insidePart(asset: ReturnType<typeof buildCharacter>, part: { indexStart: number; indexCount: number }, p: number[]) {
  const P = asset.mesh.positions;
  const I = asset.mesh.indices;
  const d = [1, 0.0123, 0.0071];
  let hits = 0;
  for (let t = part.indexStart; t < part.indexStart + part.indexCount; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-12) continue;
    const s = [p[0] - P[a], p[1] - P[a + 1], p[2] - P[a + 2]];
    const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (v < 0 || u + v > 1) continue;
    if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det > 0) hits++;
  }
  return hits % 2 === 1;
}

test('R16 B: centaur barrel (chassis + junction) outweighs the two largest legs at every tier', () => {
  for (const tier of R16_TIERS) {
    const { asset, part } = buildR16Centaur(tier);
    const tris = (id: string) => part(id).indexCount / 3;
    const barrel = tris('body_centaur_chassis') + tris('body_centaur_junction');
    const legs = asset.mesh.parts.filter((p) => p.id.startsWith('limb_leg_')).map((p) => p.indexCount / 3).sort((a, b) => b - a);
    assert.equal(legs.length, 4, `${tier}: four legs`);
    assert.ok(barrel >= legs[0] + legs[1], `${tier}: barrel ${barrel} tris < leg pair ${legs[0] + legs[1]}`);
  }
});

test('R16 B: centaur junction overlaps both the barrel (bottom) and the human torso (top), leaving no gap', () => {
  for (const tier of R16_TIERS) {
    const { asset, part } = buildR16Centaur(tier);
    const j = part('body_centaur_junction');
    const ys: number[] = [];
    for (let v = j.vertexStart; v < j.vertexStart + j.vertexCount; v++) ys.push(asset.mesh.positions[v * 3 + 1]);
    const sorted = [...ys].sort((a, b) => a - b);
    const lowCut = sorted[Math.floor(sorted.length * 0.2)];
    const highCut = sorted[Math.ceil(sorted.length * 0.8) - 1];
    const share = (pick: (y: number) => boolean, host: string) => {
      let n = 0, inside = 0;
      for (let v = j.vertexStart; v < j.vertexStart + j.vertexCount; v++) {
        if (!pick(asset.mesh.positions[v * 3 + 1])) continue;
        n++;
        if (insidePart(asset, part(host), [0, 1, 2].map((k) => asset.mesh.positions[v * 3 + k]))) inside++;
      }
      return inside / n;
    };
    const low = share((y) => y <= lowCut, 'body_centaur_chassis');
    const high = share((y) => y >= highCut, 'body_torso');
    assert.ok(low >= 0.9, `${tier}: only ${(low * 100).toFixed(0)}% of the junction base is buried in the barrel`);
    assert.ok(high >= 0.9, `${tier}: only ${(high * 100).toFixed(0)}% of the junction top is buried in the torso`);
  }
});

test('R16 B: centaur tail carries a hair fan (radius >= 18% of the bone chain), not a thin spike', () => {
  for (const tier of R16_TIERS) {
    const { asset, part } = buildR16Centaur(tier);
    const tail = part('tail_tail_main');
    const bone = (id: string) => asset.skeleton.bones[asset.skeleton.idToIndex[id]];
    const pts = [bone('tail_main/tail_base').head, bone('tail_main/tail_base').tail, bone('tail_main/tail_tip').tail];
    const chain = Math.hypot(...[0, 1, 2].map((k) => pts[1][k] - pts[0][k])) + Math.hypot(...[0, 1, 2].map((k) => pts[2][k] - pts[1][k]));
    const segDist = (p: number[], a: number[], b: number[]) => {
      const ab = [0, 1, 2].map((k) => b[k] - a[k]);
      const t = Math.max(0, Math.min(1, [0, 1, 2].reduce((s, k) => s + (p[k] - a[k]) * ab[k], 0) / [0, 1, 2].reduce((s, k) => s + ab[k] * ab[k], 0)));
      return Math.hypot(...[0, 1, 2].map((k) => p[k] - (a[k] + ab[k] * t)));
    };
    let maxR = 0;
    for (let v = tail.vertexStart; v < tail.vertexStart + tail.vertexCount; v++) {
      const p = [0, 1, 2].map((k) => asset.mesh.positions[v * 3 + k]);
      maxR = Math.max(maxR, Math.min(segDist(p, pts[0], pts[1]), segDist(p, pts[1], pts[2])));
    }
    assert.ok(maxR >= 0.18 * chain, `${tier}: tail radius ${(maxR / chain).toFixed(3)} of chain < 0.18`);
  }
});

function facetedShare(asset: ReturnType<typeof buildCharacter>, part: { indexStart: number; indexCount: number }) {
  const { positions: P, normals: N, indices } = asset.mesh;
  let flat = 0;
  const tris = part.indexCount / 3;
  for (let t = part.indexStart; t < part.indexStart + part.indexCount; t += 3) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    const e1 = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]);
    const e2 = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    if ([a, b, c].every((v) => (N[v * 3] * n[0] + N[v * 3 + 1] * n[1] + N[v * 3 + 2] * n[2]) / len > 0.999)) flat++;
  }
  return flat / tris;
}

test('R16 C: >=80% of mechanical head_cranium triangles are flat-shaded, with no skin tone in vertex colour', () => {
  for (const tier of R16_TIERS) {
    for (const earStyle of ['mechanical', 'human', 'pointed'] as const) {
      const { asset, part } = buildR16Head('mechanical', tier, (d) => {
        d.facial.earStyle = earStyle;
      });
      const share = facetedShare(asset, part);
      assert.ok(share >= 0.8, `${tier}/${earStyle}: faceted share ${(share * 100).toFixed(1)}% < 80%`);
      const C = asset.mesh.colors;
      for (let v = part.vertexStart; v < part.vertexStart + part.vertexCount; v++) {
        assert.ok(Math.abs(C[v * 3] - C[v * 3 + 1]) < 1e-6 && Math.abs(C[v * 3 + 1] - C[v * 3 + 2]) < 1e-6, `${tier}/${earStyle}: tinted vertex ${v}`);
      }
    }
    const automaton = buildCharacter(getPresetById('automaton-frame').create());
    const head = automaton.mesh.parts.find((p) => p.id === 'head_cranium');
    assert.ok(head && facetedShare(automaton, head) >= 0.8, `${tier}: automaton-frame head not faceted`);
  }
});

test('R16 C: mechanical and reptilian heads emit no hair and lock the hair slot with a reason', () => {
  for (const family of ['mechanical', 'reptilian'] as const) {
    for (const tier of R16_TIERS) {
      const { asset, def } = buildR16Head(family, tier, (d) => {
        d.facial.hairStyle = 'long_wavy';
        d.facial.bangsStyle = 'full';
        d.facial.facialHair = 'short_beard';
      });
      assert.equal(asset.mesh.parts.filter((p) => p.id.startsWith('hair')).length, 0, `${family}/${tier}: hair parts emitted`);
      assert.equal(asset.mesh.parts.filter((p) => p.id.startsWith('facial_hair')).length, 0, `${family}/${tier}: beard emitted`);
      const locks = getHeadSlotLocks(def.style, family);
      assert.equal(locks.hairLocked, true, `${family}: hair slot not locked`);
      assert.equal(locks.facialHairLocked, true, `${family}: beard slot not locked`);
      assert.ok(locks.hairReason, `${family}: locked without a reason`);
    }
  }
  assert.equal(isHairBlockedByHeadFamily('feline'), false);
  assert.equal(isHairBlockedByHeadFamily('orc'), false);
  // Positive control: the same beard recipe does build on an organic head.
  const human = buildR16Head('human', 'ps1-authentic', (d) => {
    d.facial.facialHair = 'short_beard';
  });
  assert.ok(human.asset.mesh.parts.some((p) => p.id.startsWith('facial_hair')), 'human: beard missing (control)');
});

// R16 Fase D: distinção de família pelo perfil sagital (brief §3) e política de pelos por família.
const R16_FAMILIES = ['human', 'elf', 'orc', 'bovine', 'feline', 'reptilian', 'skeletal', 'mechanical'] as const;

/** Max z/rz of the head surface on the midline (ray cast +Z) at 16 heights in [-1, 1]·ry; no hit = 0. */
function r16MidlineProfile(family: string, tier: string): number[] {
  const { asset, cx, cz, cy } = buildR16Head(family, tier);
  const { headRadiusY: ry, headRadiusZ: rz } = asset.morphology.metrics;
  const P = asset.mesh.positions;
  const I = asset.mesh.indices;
  const heads = asset.mesh.parts.filter((p) => p.id.startsWith('head_'));
  return Array.from({ length: 16 }, (_, k) => {
    const qy = cy + (-1 + (k + 0.5) / 8) * ry;
    let best = -Infinity;
    for (const part of heads) {
      for (let t = part.indexStart; t < part.indexStart + part.indexCount; t += 3) {
        const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
        const d = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]);
        if (Math.abs(d) < 1e-12) continue;
        const w0 = ((P[b + 1] - P[c + 1]) * (cx - P[c]) + (P[c] - P[b]) * (qy - P[c + 1])) / d;
        const w1 = ((P[c + 1] - P[a + 1]) * (cx - P[c]) + (P[a] - P[c]) * (qy - P[c + 1])) / d;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
        best = Math.max(best, w0 * P[a + 2] + w1 * P[b + 2] + w2 * P[c + 2]);
      }
    }
    return best === -Infinity ? 0 : (best - cz) / rz;
  });
}

test('R16 D: every pair of the 8 head families differs by L1 >= 0.6 in the 16-height midline profile', () => {
  // 0.6 = A3 rubric band edge; L2 baseline had human-elf at 0.28 (mutation: restore the old elf table).
  for (const tier of R16_TIERS) {
    const prof = new Map(R16_FAMILIES.map((f) => [f, r16MidlineProfile(f, tier)]));
    for (let i = 0; i < R16_FAMILIES.length; i++) {
      for (let j = i + 1; j < R16_FAMILIES.length; j++) {
        const a = prof.get(R16_FAMILIES[i])!;
        const b = prof.get(R16_FAMILIES[j])!;
        const l1 = a.reduce((sum, v, k) => sum + Math.abs(v - b[k]), 0);
        assert.ok(l1 >= 0.6, `${tier}: ${R16_FAMILIES[i]}-${R16_FAMILIES[j]} L1 ${l1.toFixed(3)} < 0.6`);
      }
    }
  }
});

test('R16 D: authoring clears hair and beard on mechanical/reptilian, recipe import keeps them untouched', () => {
  for (const family of ['mechanical', 'reptilian'] as const) {
    const def = CHARACTER_PRESETS[0].create();
    def.facial.headFamily = family;
    def.facial.hairStyle = 'long_wavy';
    def.facial.facialHair = 'short_beard';
    // R12: import validates, it does not silently rewrite explicit fields (geometry ignores them, UI locks them).
    const imported = parseAndValidateRecipeJson(JSON.stringify(def));
    assert.equal(imported.facial.hairStyle, 'long_wavy', `${family}: import rewrote hairStyle`);
    assert.equal(imported.facial.facialHair, 'short_beard', `${family}: import rewrote facialHair`);
    enforceHeadgearConstraints(def);
    assert.equal(def.facial.hairStyle, 'none', `${family}: authoring kept hair`);
    assert.equal(def.facial.facialHair, 'none', `${family}: authoring kept beard`);
    for (let seed = 1; seed <= 24; seed++) {
      const next = randomizeCharacter(def, seed, new Set(['facial.headFamily']));
      assert.equal(next.facial.hairStyle, 'none', `${family}/seed ${seed}: randomize drew hair`);
      assert.equal(next.facial.facialHair, 'none', `${family}/seed ${seed}: randomize drew a beard`);
    }
  }
  const feline = CHARACTER_PRESETS[0].create();
  feline.facial.headFamily = 'feline';
  feline.facial.facialHair = 'short_beard';
  enforceHeadgearConstraints(feline);
  assert.equal(feline.facial.facialHair, 'short_beard', 'feline keeps its facial hair option');
});

test('R16 C: the visor slot is carved >=12% of rz behind the face where the painter puts the eyes', () => {
  const loftOfLu = (lu: number) => (lu - 0.024) / 0.952;
  for (const [eyeCount, eyeHeight] of [[2, -0.08], [2, 0], [2, 0.08], [3, 0]] as const) {
    for (const tier of R16_TIERS) {
      const { asset, part, cx, cz, cy, def } = buildR16Head('mechanical', tier, (d) => {
        d.facial.eyeCount = eyeCount;
        d.facial.eyeHeight = eyeHeight;
      });
      const { headRadiusX: rx, headRadiusY: ry, headRadiusZ: rz } = asset.morphology.metrics;
      const [lv0, lv1] = computeMechanicalVisorBand(eyeCount, def.facial.eyeSpacing, eyeHeight, def.facial.eyeScale);
      const ys0 = Math.max(-0.25, yOfFaceV(loftOfLu(lv0)));
      const ys1 = Math.min(0.52, yOfFaceV(loftOfLu(lv1)));
      const yc = (ys0 + ys1) / 2;
      const half = 0.25 * (ys1 - ys0);
      const P = asset.mesh.positions;
      let faceZ = -Infinity;
      for (let v = part.vertexStart; v < part.vertexStart + part.vertexCount; v++) {
        if (Math.abs(P[v * 3] - cx) <= 0.1 * rx) faceZ = Math.max(faceZ, P[v * 3 + 2] - cz);
      }
      // Ray along +Z through the slot centre line (a few heights): front-most surface hit.
      let slotZ = -Infinity;
      const idx = asset.mesh.indices;
      for (const t of [-1, 0, 1]) {
        const qx = cx;
        const qy = cy + (yc + t * half) * ry;
        for (let i = part.indexStart; i < part.indexStart + part.indexCount; i += 3) {
          const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
          const d = (P[b * 3 + 1] - P[c * 3 + 1]) * (P[a * 3] - P[c * 3]) + (P[c * 3] - P[b * 3]) * (P[a * 3 + 1] - P[c * 3 + 1]);
          if (Math.abs(d) < 1e-12) continue;
          const w0 = ((P[b * 3 + 1] - P[c * 3 + 1]) * (qx - P[c * 3]) + (P[c * 3] - P[b * 3]) * (qy - P[c * 3 + 1])) / d;
          const w1 = ((P[c * 3 + 1] - P[a * 3 + 1]) * (qx - P[c * 3]) + (P[a * 3] - P[c * 3]) * (qy - P[c * 3 + 1])) / d;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
          slotZ = Math.max(slotZ, w0 * P[a * 3 + 2] + w1 * P[b * 3 + 2] + w2 * P[c * 3 + 2] - cz);
        }
      }
      assert.ok(Number.isFinite(slotZ), `${eyeCount}/${eyeHeight}/${tier}: ray missed the hull inside the visor band`);
      assert.ok((faceZ - slotZ) / rz >= 0.12, `${eyeCount}/${eyeHeight}/${tier}: slot depth ${((faceZ - slotZ) / rz).toFixed(3)} rz < 0.12`);
    }
  }
});

test('R16 C: a mechanical hull takes brightness, not hue, from the skin colour', () => {
  const { asset } = buildR16Head('mechanical', 'ps1-authentic', (d) => {
    d.visual.palette.skin = '#e0a080';
    d.visual.palette.metal = '#808080';
  });
  const { width: size, rgba } = asset.atlas;
  const r = ATLAS_REGIONS.face.rect;
  let warm = 0;
  let n = 0;
  for (let y = Math.floor(r.v0 * size); y < Math.floor(r.v1 * size); y++) {
    for (let x = Math.floor(r.u0 * size); x < Math.floor(r.u1 * size); x++) {
      const i = (y * size + x) * 4;
      if (rgba[i] - rgba[i + 2] > 30) warm++;
      n++;
    }
  }
  assert.ok(warm / n < 0.05, `${((warm / n) * 100).toFixed(1)}% of the face tile carries the skin hue`);
});
