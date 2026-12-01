import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateProceduralPose } from './animation/locomotion';
import { CHARACTER_PRESETS, cloneCharacterDefinition, getPresetById } from './domain/presets';
import { createSeededStream } from './domain/prng';
import { randomizeCharacter } from './domain/randomize';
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

test('All curated presets build cleanly with zero errors, valid normals, acyclic rig, and normalized LBS weights', () => {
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
    assert.ok(asset.mesh.triangleCount > 150, `${preset.id}: mesh should have meaningful geometry`);
    assert.ok(asset.skeleton.bones.length >= 12, `${preset.id}: skeleton should have full bone hierarchy`);

    // Verify canonical PS1 Authentic preset respects <= 950 triangle ceiling
    if (preset.id === 'humanoid-ps1') {
      assert.ok(
        asset.mesh.triangleCount <= 950,
        `humanoid-ps1 exceeded PS1 authentic 950 tri budget: got ${asset.mesh.triangleCount}`,
      );
    }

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

test('Determinism & subgraph stability: identical builds match hashes, palette/accessory edits keep body hashes unchanged', () => {
  const baseDef = getPresetById('humanoid-ps1').create();
  const buildA = buildCharacter(baseDef);
  const buildB = buildCharacter(cloneCharacterDefinition(baseDef));

  assert.equal(buildA.geometryHash, buildB.geometryHash, 'Identical definitions must hash identically');
  assert.equal(buildA.atlas.hash, buildB.atlas.hash, 'Identical definitions must yield identical atlas');

  // Mutate eye color and backpack: body torso & arm limb geometry hashes must remain untouched
  const edited = cloneCharacterDefinition(baseDef);
  edited.visual.palette.eye = '#ff2244';
  edited.style.backpack = 'adventurer_pack';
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

  // Verify 4 distinct arm bone chains exist
  for (const armId of ['arm_upper_l', 'arm_upper_r', 'arm_lower_l', 'arm_lower_r']) {
    assert.ok(`${armId}/upper_arm` in asset.skeleton.idToIndex, `Missing ${armId}/upper_arm bone`);
    assert.ok(`${armId}/forearm` in asset.skeleton.idToIndex, `Missing ${armId}/forearm bone`);
    assert.ok(`${armId}/hand` in asset.skeleton.idToIndex, `Missing ${armId}/hand bone`);
  }

  // Verify zero cross-arm weight bleed: vertices of arm_lower_l only reference arm_lower_l bones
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

  // Verify garment auto-branching diagnostic fired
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

  // Toggle extra arm pair off and on dynamically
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
