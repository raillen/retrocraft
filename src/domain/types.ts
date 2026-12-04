/**
 * Core renderer-independent domain types for RetroCraft Studio.
 * Governs ADR-01 (Typed Morphology Graph), ADR-02 (Parametric Topology),
 * ADR-03 (Independent Retro Pipeline), ADR-04 (LBS), ADR-05 (Garments), and ADR-07 (Export).
 */

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

export type NodeFamily = 'torso' | 'head' | 'arm' | 'leg' | 'horn' | 'tail' | 'ear';

export type NodeSide = 'center' | 'left' | 'right';

export type SocketRole =
  | 'neck'
  | 'shoulder'
  | 'shoulder_aux'
  | 'hip'
  | 'hind_hip'
  | 'arachnid_hip'
  | 'serpent_mount'
  | 'hand'
  | 'horn_mount'
  | 'tail_mount'
  | 'ear_mount'
  | 'eye_mount'
  | 'back_mount'
  | 'helmet_mount'
  | 'pauldron_mount';

export type ConnectionMode = 'continuous_bridge' | 'rigid_attach' | 'conform_wrap';

export interface NodeConnection {
  nodeId: string;
  socketId: string;
}

export interface AnatomyNode {
  id: string;
  family: NodeFamily;
  label: string;
  side: NodeSide;
  parentConnection: NodeConnection | null;
  mirrorPartnerId?: string;
  seedNamespace: string;
  parameters: Record<string, number>;
}

export interface SocketDefinition {
  id: string;
  ownerNodeId: string;
  boneId: string;
  role: SocketRole;
  side: NodeSide;
  position: Vec3;
  outward: Vec3;
  tangent: Vec3;
  normal: Vec3;
  handedness: 1 | -1;
  allowedFamilies: string[];
  capacity: number;
  connectionMode: ConnectionMode;
  radius: number;
  occupants: string[];
}

export type HeadFamily =
  | 'human'
  | 'elf'
  | 'orc'
  | 'bovine'
  | 'feline'
  | 'reptilian'
  | 'skeletal'
  | 'mechanical';

export type LegStyle = 'plantigrade' | 'digitigrade';

export type BodyPlanId = 'biped' | 'centaur' | 'arachnid' | 'serpentine';

export type EyeShape =
  | 'almond'
  | 'round'
  | 'sharp'
  | 'anime_ps1'
  | 'heroic'
  | 'fox'
  | 'sleepy'
  | 'doll'
  | 'droopy'
  | 'wide'
  | 'narrow'
  | 'cat';

export type PupilStyle =
  | 'round'
  | 'slit'
  | 'ring'
  | 'cross'
  | 'star'
  | 'heart'
  | 'diamond'
  | 'goat'
  | 'void'
  | 'cyber';

export type EyeHighlightStyle = 'dual' | 'anime_sparkle' | 'soft' | 'ring' | 'none';

export type BlinkRate = 'calm' | 'natural' | 'alert';

export type BrowStyle =
  | 'natural'
  | 'arched'
  | 'thick'
  | 'thin'
  | 'stern'
  | 'bushy'
  | 'scarred'
  | 'none';

export type NoseStyle =
  | 'straight'
  | 'button'
  | 'aquiline'
  | 'broad'
  | 'snub'
  | 'long'
  | 'flat'
  | 'snout';

export type MouthStyle =
  | 'neutral'
  | 'smile'
  | 'smirk'
  | 'serious'
  | 'frown'
  | 'grin'
  | 'fangs'
  | 'stitched'
  | 'none';

export type EarStyle =
  | 'human'
  | 'pointed'
  | 'long_elf'
  | 'goblin'
  | 'bovine'
  | 'feline'
  | 'fin'
  | 'mechanical'
  | 'none';

export type HairStyle =
  | 'none'
  | 'buzz_cut'
  | 'short_crop'
  | 'messy_shag'
  | 'spiky_jrpg'
  | 'anime_swept'
  | 'curtain_part'
  | 'slick_back'
  | 'pompadour'
  | 'bob_cut'
  | 'layered_shoulder'
  | 'long_straight'
  | 'long_wavy'
  | 'ponytail_high'
  | 'ponytail_low'
  | 'twin_tails'
  | 'top_bun'
  | 'double_buns'
  | 'braid_back'
  | 'mohawk'
  | 'afro_puff'
  | 'dreadlocks'
  | 'long_mane';

export type BangsStyle =
  | 'auto'
  | 'none'
  | 'full'
  | 'side_left'
  | 'side_right'
  | 'curtain'
  | 'wispy'
  | 'spiky';

export type FacialHairStyle =
  | 'none'
  | 'stubble'
  | 'mustache'
  | 'goatee'
  | 'short_beard'
  | 'full_beard'
  | 'wizard_beard'
  | 'sideburns'
  | 'braided_beard';

export type ScarStyle =
  | 'none'
  | 'eye_slash'
  | 'cheek_cross'
  | 'bridge_scar'
  | 'lip_scar';

export type FacePaintStyle =
  | 'none'
  | 'tribal_brow'
  | 'war_stripes'
  | 'rune_cheek'
  | 'jester_diamond'
  | 'cyber_circuit'
  | 'under_eye_goth';

export type TopGarment =
  | 'none'
  | 'tshirt'
  | 'tunic'
  | 'shirt_collar'
  | 'vest'
  | 'jacket'
  | 'hoodie'
  | 'sweater'
  | 'tank_top'
  | 'trench_coat'
  | 'armor_cuirass'
  | 'chainmail'
  | 'robe'
  | 'crop_top'
  | 'dress_casual'
  | 'dress_long';

export type SleeveStyle = 'auto' | 'sleeveless' | 'short' | 'three_quarter' | 'long' | 'flared';

export type BottomGarment =
  | 'none'
  | 'pants'
  | 'cargo_pants'
  | 'baggy_pants'
  | 'shorts'
  | 'skirt_short'
  | 'skirt_long'
  | 'kilt'
  | 'armor_greaves'
  | 'loincloth';

export type FootwearStyle =
  | 'none'
  | 'boots'
  | 'tall_boots'
  | 'sneakers'
  | 'shoes'
  | 'sandals'
  | 'armored_boots'
  | 'hooves';

export type FootType =
  | 'human'
  | 'cloven_hoof'
  | 'horse_hoof'
  | 'avian'
  | 'webbed'
  | 'beast_paw';

export type GloveStyle = 'none' | 'fingerless' | 'leather_gloves' | 'bracers' | 'gauntlets';

export type BeltStyle = 'none' | 'leather_belt' | 'utility_belt' | 'sash' | 'armor_tassets';

export type CapeStyle =
  | 'none'
  | 'short_cape'
  | 'long_cape'
  | 'shoulder_mantle'
  | 'tattered_cape';

export type NeckwearStyle = 'none' | 'scarf' | 'necklace' | 'choker' | 'collar_fur';

export type HelmetStyle =
  | 'none'
  | 'knight_helm'
  | 'helmet_sci_fi'
  | 'open_helm'
  | 'hood'
  | 'wizard_hat'
  | 'beanie'
  | 'beret'
  | 'tophat'
  | 'bandana'
  | 'headband'
  | 'cap'
  | 'crown';

export type EyewearStyle =
  | 'none'
  | 'glasses_round'
  | 'glasses_rect'
  | 'sunglasses'
  | 'aviator'
  | 'visor'
  | 'eyepatch'
  | 'monocle';

export type FaceMaskStyle = 'none' | 'urban_mask' | 'bandana_mask' | 'tech_mask';

export type EarringStyle = 'none' | 'studs' | 'hoops' | 'drops';

export type PauldronStyle = 'none' | 'leather' | 'plate' | 'spiked' | 'asymmetric';

export type BackpackStyle =
  | 'none'
  | 'adventurer_pack'
  | 'quiver'
  | 'shield_back'
  | 'sword_back'
  | 'jetpack'
  | 'wings_bat'
  | 'wings_angel';

export type ClothPattern =
  | 'solid_shaded'
  | 'woven_linen'
  | 'quilted'
  | 'striped'
  | 'vertical_stripes'
  | 'plaid'
  | 'polka'
  | 'denim'
  | 'knit'
  | 'worn_leather'
  | 'camo'
  | 'center_emblem'
  | 'ornate_trim'
  | 'herringbone'
  | 'houndstooth'
  | 'gingham'
  | 'chevron'
  | 'argyle'
  | 'floral'
  | 'stars'
  | 'marble'
  | 'tie_dye'
  | 'circuit'
  | 'pinstripe'
  | 'terrazzo'
  | 'chainmail'
  | 'scales';

export type HairColorMode = 'solid' | 'ombre' | 'split' | 'streaks' | 'tips';

export interface HairColorConfig {
  mode: HairColorMode;
  secondary: string;
  root: string;
  tip: string;
  highlightStrength: number; // 0..1
}

export type MaterialSlotId =
  | 'top'
  | 'bottom'
  | 'footwear'
  | 'gloves'
  | 'belt'
  | 'cape'
  | 'neckwear'
  | 'helmet'
  | 'eyewear'
  | 'faceMask'
  | 'earrings'
  | 'pauldrons'
  | 'backpack';

export interface ItemMaterialConfig {
  color: string;
  secondaryColor?: string;
  trimColor?: string;
  pattern?: ClothPattern;
  patternScale?: number; // 0.5..2.0
  metallic?: number; // 0..1
  roughness?: number; // 0..1
}

export type LightingPresetId = 'studio' | 'warm' | 'cool' | 'dramatic' | 'neutral';

export type RenderProfileId =
  | 'ps1-authentic'
  | 'ps1-stylized'
  | 'ps1-horror'
  | 'pc-1995'
  | 'retro-enhanced'
  | 'clean-gate';

export type ModelingTierId = 'ps1-authentic' | 'n64-dreamcast' | 'retro-hd';

export type AnimationClipId = 'idle' | 'walk' | 'run' | 'jump' | 'rest';

export type TopologyDetailLevel = 'low' | 'medium' | 'high';

export type AtlasResolution = 64 | 128 | 256 | 512 | 1024;

export interface RetroShaderSettings {
  enabled: boolean;
  vertexSnap: boolean;
  snapGridX: number;
  snapGridY: number;
  affineUv: boolean;
  affineStrength: number;
  colorQuantize15Bit: boolean;
  bayerDither: boolean;
  nearestFilter: boolean;
  flatShading: boolean;
  distanceFog: boolean;
  fogDensity: number;
}

export interface ColorPalette {
  skin: string;
  skinShadow: string;
  primaryCloth: string;
  secondaryCloth: string;
  clothTrim: string;
  hair: string;
  eyebrow: string;
  eye: string;
  eyeSecondary: string;
  sclera: string;
  lip: string;
  makeup: string;
  metal: string;
  accent: string;
}

export interface ProportionsConfig {
  height: number; // meters, 1.05..2.35
  headScale: number; // 0.7..2.0
  neckLength: number; // 0.65..1.45
  neckThickness: number; // 0.7..1.45
  shoulderWidth: number; // 0.65..1.65
  chestDepth: number; // 0.7..1.55
  chestBust: number; // 0..1 (sculpted pectoral/bust volume)
  waistWidth: number; // 0.6..1.5
  hipWidth: number; // 0.7..1.45
  armLength: number; // 0.65..1.45
  armThickness: number; // 0.65..1.65
  handScale: number; // 0.75..1.4
  legLength: number; // 0.55..1.35
  legThickness: number; // 0.65..1.6
  footScale: number; // 0.75..1.4
  footType?: FootType; // 'human' | 'cloven_hoof' | 'horse_hoof' | 'avian' | 'webbed' | 'beast_paw'
  clawLength?: number; // 0..2.0 (avian & beast paw nail/talon length)
  toeSpread?: number; // 0.6..1.5 (toe splay angle or cloven hoof cleft width)
  hoofHeight?: number; // 0.7..1.5 (cloven/equine keratin hoof height)
  webbingAmount?: number; // 0.3..1.2 (duck/webbed membrane depth)
  musculature: number; // 0..1
  chestDefinition?: number; // 0..1 (sculpted pectoral cleavage & under-pec shadow)
  abDefinition?: number; // 0..1 (sculpted 6-pack abdominal blocks / "gomos")
  adiposeVolume?: number; // 0..1 (independent body fat volume)
  abdomenProjection?: number; // 0..1.5 (independent anterior belly projection)
  bodyPlan?: BodyPlanId; // 'biped' | 'centaur' | 'arachnid' | 'serpentine' (R13)
  postureLean: number; // -0.25..0.35
}

export interface FacialConfig {
  // Cranium & head shape
  headFamily: HeadFamily;
  headWidth: number; // 0.75..1.3
  headLength: number; // 0.8..1.25
  jawWidth: number; // 0.6..1.45
  chinLength: number; // 0.65..1.4
  cheekboneProminence: number; // 0..1
  browRidge: number; // 0..1
  snoutLength: number; // 0..1.4

  // Eyes & Blinking
  eyeCount: number; // 0..6
  eyeShape: EyeShape;
  pupilStyle: PupilStyle;
  eyeHighlight: EyeHighlightStyle;
  eyeScale: number; // 0.65..1.6
  irisSize: number; // 0.7..1.35
  eyeSpacing: number; // 0.7..1.35
  eyeHeight: number; // -0.08..0.08
  eyeTilt: number; // -0.4..0.4 (canthal tilt)
  eyelidOpenness: number; // 0.25..1.15
  eyeshadow: number; // 0..1
  eyeBags: number; // 0..1
  eyeGlow: number; // 0..1
  blinkEnabled: boolean;
  blinkRate: BlinkRate;

  // Eyebrows
  browStyle: BrowStyle;
  browThickness: number; // 0.5..1.6
  browHeight: number; // -0.05..0.06
  browAngle: number; // -0.4..0.4

  // Nose (3D sculpted + painted)
  noseStyle: NoseStyle;
  noseWidth: number; // 0.6..1.5
  noseLength: number; // 0.65..1.45
  noseProjection: number; // 0.5..1.6

  // Mouth & lips
  mouthStyle: MouthStyle;
  mouthWidth: number; // 0.65..1.45
  lipThickness: number; // 0.5..1.6
  mouthHeight: number; // -0.05..0.05

  // Ears
  earStyle: EarStyle;
  earScale: number; // 0.6..1.5

  // Hair & facial hair
  hairStyle: HairStyle;
  bangsStyle: BangsStyle;
  hairLength: number; // 0.6..1.5
  hairVolume: number; // 0.7..1.45
  hairColor?: HairColorConfig;
  facialHair: FacialHairStyle;

  // Skin markings & makeup
  scar: ScarStyle;
  facePaint: FacePaintStyle;
  blush: number; // 0..1
  freckles: number; // 0..1
  eyeliner: number; // 0..1
  wrinkles: number; // 0..1
}

export interface StyleConfig {
  legStyle: LegStyle;
  top: TopGarment;
  sleeveStyle: SleeveStyle;
  topTucked?: boolean;
  topPocket?: boolean;
  bottom: BottomGarment;
  footwear: FootwearStyle;
  gloves: GloveStyle;
  belt: BeltStyle;
  cape: CapeStyle;
  neckwear: NeckwearStyle;
  helmet: HelmetStyle;
  eyewear: EyewearStyle;
  faceMask?: FaceMaskStyle;
  earrings?: EarringStyle;
  pauldrons: PauldronStyle;
  backpack: BackpackStyle;
}

export interface VisualConfig {
  modelingTier: ModelingTierId;
  atlasResolution: AtlasResolution;
  topologyDetail: TopologyDetailLevel;
  clothPattern: ClothPattern;
  fabricDetail: number; // 0..1
  weathering: number; // 0..1
  skinDetail: number; // 0..1
  palette: ColorPalette;
  materials?: Partial<Record<MaterialSlotId, Partial<ItemMaterialConfig>>>;
  shader: RetroShaderSettings;
}

export interface CharacterDefinition {
  schemaVersion: '1.0.0';
  generatorVersion: string;
  presetId: string;
  name: string;
  seed: string;
  profileId: RenderProfileId;
  nodes: AnatomyNode[];
  proportions: ProportionsConfig;
  facial: FacialConfig;
  style: StyleConfig;
  visual: VisualConfig;
}

export interface ModelingTierDefinition {
  id: ModelingTierId;
  name: string;
  shortLabel: string;
  eraTag: string;
  description: string;
  triangleBudgetMax: number;
  triangleTargetRange: [number, number];
  topologyDetail: TopologyDetailLevel;
  defaultAtlasResolution: AtlasResolution;
}

export interface RenderProfileDefinition {
  id: RenderProfileId;
  name: string;
  shortLabel: string;
  description: string;
  defaultModelingTier: ModelingTierId;
  triangleBudgetMax: number;
  triangleTargetRange: [number, number];
  defaultAtlasResolution: AtlasResolution;
  defaultTopologyDetail: TopologyDetailLevel;
  shader: RetroShaderSettings;
}

export type BoneRole =
  | 'root'
  | 'pelvis'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'jaw'
  | 'shoulder'
  | 'upper_arm'
  | 'forearm'
  | 'hand'
  | 'thigh'
  | 'shin'
  | 'foot'
  | 'horn_base'
  | 'horn_tip'
  | 'tail_base'
  | 'tail_mid'
  | 'tail_tip'
  | 'cape_top'
  | 'cape_mid'
  | 'cape_hem'
  | 'skirt_front'
  | 'skirt_back'
  | 'skirt_left'
  | 'skirt_right'
  | 'wing_l'
  | 'wing_r'
  | 'hind_pelvis'
  | 'serpent_seg';

export interface BoneSpec {
  id: string;
  parentId: string | null;
  nodeId: string;
  role: BoneRole;
  side: NodeSide;
  head: Vec3;
  tail: Vec3;
  chainIndex: number;
}

export interface CompiledBone extends BoneSpec {
  index: number;
  parentIndex: number;
  localPosition: Vec3;
  length: number;
}

export interface CompiledSkeleton {
  bones: CompiledBone[];
  idToIndex: Record<string, number>;
}

export interface CapsuleCollider {
  id: string;
  nodeId: string;
  a: Vec3;
  b: Vec3;
  radius: number;
}

export interface LocomotionCapabilities {
  bodyPlan: BodyPlanId;
  bipedal: boolean;
  legChainCount: number;
  armChainCount: number;
  legLength: number;
  totalHeight: number;
  massIndex: number;
  headMassRatio: number;
  hasTail: boolean;
  hasSerpentTail: boolean;
  hasCape: boolean;
  hasSkirtDrape: boolean;
  hasWings: boolean;
  hasHorns: boolean;
  digitigrade: boolean;
  armNodeIds: string[];
  legNodeIds: string[];
  tailNodeIds: string[];
  serpentBoneIds: string[];
}

export interface OccupancyDiagnostic {
  id: string;
  severity: 'info' | 'warning' | 'error';
  socketId: string;
  code: string;
  message: string;
  resolution: string;
}

export interface ResolvedMorphology {
  nodes: AnatomyNode[];
  sockets: SocketDefinition[];
  socketMap: Record<string, SocketDefinition>;
  bones: BoneSpec[];
  capsules: CapsuleCollider[];
  capabilities: LocomotionCapabilities;
  occupancyDiagnostics: OccupancyDiagnostic[];
  metrics: {
    pelvisY: number;
    torsoTopY: number;
    headCenterY: number;
    headRadiusY: number;
    headRadiusX: number;
    headRadiusZ: number;
    totalHeight: number;
    groundY: number;
  };
}

export interface SubmeshPart {
  id: string;
  label: string;
  nodeId: string;
  category: 'body' | 'head' | 'limb' | 'hair' | 'garment' | 'accessory';
  vertexStart: number;
  vertexCount: number;
  indexStart: number;
  indexCount: number;
  positionHash: string;
}

export interface ProceduralMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  skinIndices: Uint16Array;
  skinWeights: Float32Array;
  parts: SubmeshPart[];
  vertexCount: number;
  triangleCount: number;
  boundsMin: Vec3;
  boundsMax: Vec3;
}

export interface ProceduralBlinkFaceData {
  width: number;
  height: number;
  /** RGB = closed eyelid & resting lash appearance; A = per-pixel vertical blink threshold (0 = non-eye, 1..255 = top-to-bottom lid sweep) */
  rgba: Uint8ClampedArray;
}

export interface ProceduralAtlasData {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  hasAlphaCutout: boolean;
  blinkFace: ProceduralBlinkFaceData;
  hash: string;
  regions: Array<{
    id: string;
    label: string;
    u0: number;
    v0: number;
    u1: number;
    v1: number;
  }>;
}

export interface KeyframeTrackData {
  boneId: string;
  type: 'quaternion' | 'position';
  times: Float32Array;
  values: Float32Array;
}

export interface BakedAnimationClip {
  id: AnimationClipId;
  name: string;
  duration: number;
  fps: number;
  loop: boolean;
  tracks: KeyframeTrackData[];
}

export interface ValidationIssue {
  id: string;
  severity: 'pass' | 'info' | 'warning' | 'error';
  category: 'geometry' | 'rig' | 'skinning' | 'budget' | 'occupancy' | 'collision' | 'determinism' | 'recipe';
  message: string;
}

export interface PoseCollisionWitness {
  clipId: AnimationClipId;
  phase01: number;
  partId: string;
  colliderId: string;
  penetrationMeters: number;
  vertexIndex: number;
}

export interface PoseCollisionReport {
  evaluatedClips: AnimationClipId[];
  sampledFrames: number;
  maxPenetrationMeters: number;
  severeConflictCount: number;
  warningConflictCount: number;
  passed: boolean;
  witnesses: PoseCollisionWitness[];
}

export interface ValidationReport {
  passed: boolean;
  errorCount: number;
  warningCount: number;
  triangleCount: number;
  triangleBudgetMax: number;
  /**
   * Justification recorded when the mesh exceeds the tier triangle budget
   * (P0-3, docs/12-quality.md: "respeitar perfil ou justificar excesso").
   * Undefined when the budget is respected or no justification was supplied.
   */
  budgetJustification?: string;
  modelingTierId: ModelingTierId;
  modelingTierLabel: string;
  vertexCount: number;
  boneCount: number;
  socketCount: number;
  estimatedMeshBytes: number;
  maxSkinWeightError: number;
  maxBoneInfluences: number;
  degenerateTriangles: number;
  nonFiniteValues: number;
  poseCollision?: PoseCollisionReport;
  issues: ValidationIssue[];
}

export interface BuiltCharacterAsset {
  definition: CharacterDefinition;
  profile: RenderProfileDefinition;
  modelingTier: ModelingTierDefinition;
  morphology: ResolvedMorphology;
  skeleton: CompiledSkeleton;
  mesh: ProceduralMeshData;
  atlas: ProceduralAtlasData;
  clips: Record<AnimationClipId, BakedAnimationClip>;
  validation: ValidationReport;
  buildTimeMs: number;
  geometryHash: string;
  partHashes: Record<string, string>;
}
