import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateBlinkWeight, evaluateSingleBlinkCurve, SINGLE_BLINK_DURATION_SEC } from './animation/blink';
import { evaluateProceduralPose } from './animation/locomotion';
import { CHARACTER_PRESETS, cloneCharacterDefinition, getPresetById } from './domain/presets';
import { createSeededStream } from './domain/prng';
import { MODELING_TIERS } from './domain/profiles';
import { randomizeCharacter } from './domain/randomize';
import type {
  BackpackStyle,
  BottomGarment,
  ClothPattern,
  EyeHighlightStyle,
  EyeShape,
  EyewearStyle,
  HairStyle,
  HeadFamily,
  HelmetStyle,
  ModelingTierId,
  PupilStyle,
  TopGarment,
} from './domain/types';
import { hasExtraArmPair, toggleExtraArmPair, toggleHornPair } from './morphology/graph';
import { buildCharacter } from './pipeline/buildCharacter';

test('PRNG streams are strictly deterministic and namespace-isolated', () => {
  const a1 = createSeededStream('RC-A7K4M2', 'geometry', 'arm_upper_l', 'profile');
  const a2 = createSeededStream('RC-A7K4M2', 'geometry', 'arm_upper_l', 'profile');
  const b = createSeededStream('RC-A7K4M2', 'geometry', 'arm_lower_l', 'profile');

  for (let i = 0; i < 16; i++) {
    assert.equal(a1.next(), a2.next(), 'Same key must yield identical stream');
  }
  assert.notEqual(a1.seedInt, b.seedInt, 'Different stableNodeId must yield distinct stream');
});

test('All 10 curated presets build cleanly with zero errors, valid normals, acyclic rig, and normalized LBS weights', () => {
  assert.ok(CHARACTER_PRESETS.length >= 10, 'Expected at least 10 curated presets');
  for (const preset of CHARACTER_PRESETS) {
    const def = preset.create();
    const asset = buildCharacter(def);
    const v = asset.validation;

    assert.equal(v.nonFiniteValues, 0, `${preset.id}: non-finite values found`);
    assert.equal(v.degenerateTriangles, 0, `${preset.id}: degenerate triangles found`);
    assert.equal(v.errorCount, 0, `${preset.id}: validation errors: ${JSON.stringify(v.issues)}`);
    assert.ok(v.passed, `${preset.id}: validation must pass`);
    assert.ok(v.maxSkinWeightError < 1e-4, `${preset.id}: skin weights must sum to 1 ± 1e-4`);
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

test('All 23 sculpted hairstyles build cleanly with zero errors and distinct geometry', () => {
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
    'hoodie', 'trench_coat', 'armor_cuirass', 'chainmail', 'robe', 'crop_top',
  ];
  const bottoms: BottomGarment[] = [
    'none', 'pants', 'cargo_pants', 'baggy_pants', 'shorts',
    'skirt_short', 'skirt_long', 'kilt', 'armor_greaves', 'loincloth',
  ];
  const helmets: HelmetStyle[] = [
    'none', 'knight_helm', 'open_helm', 'hood', 'wizard_hat',
    'beanie', 'bandana', 'cap', 'crown', 'visor',
  ];
  const eyewear: EyewearStyle[] = [
    'none', 'glasses_round', 'glasses_rect', 'sunglasses', 'eyepatch', 'monocle', 'face_mask',
  ];
  const backs: BackpackStyle[] = [
    'none', 'adventurer_pack', 'quiver', 'shield_back', 'sword_back', 'wings_bat', 'wings_angel',
  ];
  const patterns: ClothPattern[] = [
    'solid_shaded', 'woven_linen', 'quilted', 'striped', 'plaid',
    'ornate_trim', 'camo', 'chainmail', 'worn_leather', 'scales',
  ];

  const maxLen = Math.max(tops.length, bottoms.length, helmets.length, eyewear.length, backs.length, patterns.length);
  for (let i = 0; i < maxLen; i++) {
    const def = cloneCharacterDefinition(base);
    def.style.top = tops[i % tops.length];
    def.style.bottom = bottoms[i % bottoms.length];
    def.style.helmet = helmets[i % helmets.length];
    def.style.eyewear = eyewear[i % eyewear.length];
    def.style.backpack = backs[i % backs.length];
    def.visual.clothPattern = patterns[i % patterns.length];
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
    'almond', 'round', 'sharp', 'heroic', 'fox', 'anime_large',
    'narrow', 'sleepy', 'doll', 'cat', 'button', 'visor_glow',
  ];
  const pupils: PupilStyle[] = [
    'round', 'slit', 'wide', 'star', 'heart', 'diamond', 'cross', 'goat', 'glow_ring', 'void',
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

