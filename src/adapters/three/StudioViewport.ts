import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { evaluateBlinkWeight, SINGLE_BLINK_DURATION_SEC } from '../../animation/blink';
import { fnv1a32 } from '../../domain/prng';
import type {
  AnimationClipId,
  BuiltCharacterAsset,
  LightingPresetId,
  RetroShaderSettings,
} from '../../domain/types';
import {
  buildThreeCharacter,
  type BuiltThreeCharacter,
} from './characterSceneBuilder';

export type CameraPresetId = 'three_quarter' | 'front' | 'side' | 'back' | 'face';
export type ViewportViewMode = 'textured' | 'solid' | 'wireframe' | 'wireframe_shaded' | 'unlit';
export type LodPreviewLevel = 'auto' | 0 | 1 | 2;

export interface ViewportOptions {
  theme: 'light' | 'dark';
  showGrid: boolean;
  showWireframe: boolean;
  showSkeleton: boolean;
  showSockets: boolean;
  showColliders?: boolean;
  viewMode?: ViewportViewMode;
  lodPreview?: LodPreviewLevel;
  autoRotate: boolean;
  clipId: AnimationClipId;
  isPlaying: boolean;
  playbackFps: 12 | 15 | 30 | 60;
  lightingPreset?: LightingPresetId;
  transparentBg?: boolean;
}

const THEME_BG = {
  light: '#eef2f6',
  dark: '#0f141c',
} as const;

const LIGHTING_PRESETS: Record<
  LightingPresetId,
  {
    keyColor: number;
    keyInt: number;
    keyPos: [number, number, number];
    rimColor: number;
    rimInt: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
  }
> = {
  studio: {
    keyColor: 0xfff6ea,
    keyInt: 1.38,
    keyPos: [2.8, 4.2, 3.2],
    rimColor: 0xcde2f7,
    rimInt: 0.65,
    hemiSky: 0xf6f9fc,
    hemiGround: 0x7b8899,
    hemiInt: 0.86,
  },
  warm: {
    keyColor: 0xffd7a8,
    keyInt: 1.56,
    keyPos: [3.2, 3.6, 2.8],
    rimColor: 0xffb380,
    rimInt: 0.72,
    hemiSky: 0xfff0db,
    hemiGround: 0x6b5647,
    hemiInt: 0.78,
  },
  cool: {
    keyColor: 0xd9ecff,
    keyInt: 1.35,
    keyPos: [2.4, 4.4, 3.0],
    rimColor: 0x8cc8ff,
    rimInt: 0.85,
    hemiSky: 0xdbeeff,
    hemiGround: 0x526278,
    hemiInt: 0.88,
  },
  dramatic: {
    keyColor: 0xfff2de,
    keyInt: 1.85,
    keyPos: [3.8, 3.2, 1.8],
    rimColor: 0x7cc4ff,
    rimInt: 1.05,
    hemiSky: 0x9fb0c7,
    hemiGround: 0x262e3a,
    hemiInt: 0.42,
  },
  neutral: {
    keyColor: 0xffffff,
    keyInt: 1.22,
    keyPos: [2.2, 4.0, 3.6],
    rimColor: 0xffffff,
    rimInt: 0.48,
    hemiSky: 0xffffff,
    hemiGround: 0x88909c,
    hemiInt: 0.96,
  },
};

/**
 * WebGL2 Studio Viewport following threejs skill guidelines:
 * - isSoftwareGl guard (pixelRatio=1, antialias=false, shadowMap=false on software WebGL)
 * - RoomEnvironment PMREM + warm key / cool hemisphere / rim studio rig
 * - On-demand rendering when idle + afterDraw() pacing on software WebGL
 * - Full keyboard navigation & camera presets
 */
export class StudioViewport {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private gridHelper: THREE.GridHelper;
  private contactShadow: THREE.Mesh;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  private isSoftwareGl: boolean;
  private character: BuiltThreeCharacter | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private activeAction: THREE.AnimationAction | null = null;
  private currentAsset: BuiltCharacterAsset | null = null;

  private options: ViewportOptions;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTimeMs = 0;
  private animTimeAcc = 0;
  private blinkClockSec = 0;
  private blinkSeedOffset = 0;
  private forcedBlinkElapsed: number | null = null;
  private blinkOverride: number | null = null;
  private renderScheduled = false;

  constructor(container: HTMLElement, initialOptions: ViewportOptions) {
    this.container = container;
    this.options = { ...initialOptions };

    // Probe renderer string for software WebGL guard
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    let rendererStr = '';
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      rendererStr = dbg
        ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : String(probeGl.getParameter(probeGl.RENDERER));
      probeGl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa/i.test(rendererStr);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 320);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.setAttribute('role', 'img');
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Visualizador 3D interativo do personagem procedural RetroCraft. Use as setas para orbitar, Shift mais setas para mover, mais e menos para zoom e F para enquadrar.',
    );
    container.appendChild(this.renderer.domElement);

    // Scene & Studio Environment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(THEME_BG[initialOptions.theme]);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.08, 60);
    this.camera.position.set(1.65, 1.38, 3.05);

    // Studio Lighting (balanced warm key + cool sky/ground fill + crisp silhouette rim)
    this.hemiLight = new THREE.HemisphereLight(0xf6f9fc, 0x7b8899, 0.86);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff6ea, 1.38);
    this.keyLight.position.set(2.8, 4.2, 3.2);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 0.5;
      this.keyLight.shadow.camera.far = 14;
      this.keyLight.shadow.camera.left = -2.2;
      this.keyLight.shadow.camera.right = 2.2;
      this.keyLight.shadow.camera.top = 2.8;
      this.keyLight.shadow.camera.bottom = -0.6;
      this.keyLight.shadow.bias = -0.0005;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xcde2f7, 0.65);
    this.rimLight.position.set(-2.6, 2.4, -2.8);
    this.scene.add(this.rimLight);

    // Floor Grid & Ground Contact Shadow Disc
    this.gridHelper = this.createThemedGrid(initialOptions.theme);
    this.gridHelper.visible = initialOptions.showGrid;
    this.scene.add(this.gridHelper);

    this.contactShadow = this.createContactShadow();
    this.scene.add(this.contactShadow);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.55;
    this.controls.maxDistance = 9.0;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.set(0, 0.94, 0);
    this.controls.autoRotate = initialOptions.autoRotate;
    this.controls.autoRotateSpeed = 1.6;
    this.controls.update();

    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    // ResizeObserver
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.applyTheme(initialOptions.theme);
    this.requestRender();
  }

  private createThemedGrid(theme: 'light' | 'dark'): THREE.GridHelper {
    const major = theme === 'light' ? 0xb4c0cd : 0x2b3647;
    const minor = theme === 'light' ? 0xd0dae3 : 0x1d2532;
    const grid = new THREE.GridHelper(6, 12, major, minor);
    grid.position.y = 0.0005;
    return grid;
  }

  private createContactShadow(): THREE.Mesh {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const geo = new THREE.PlaneGeometry(1.5, 1.5);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.0012;
    return mesh;
  }

  public setCharacter(asset: BuiltCharacterAsset, reframe = false): void {
    if (this.disposed) return;

    const fogHex = THEME_BG[this.options.theme];
    const prevAsset = this.currentAsset;

    // R9 Incremental GPU Fast-Path: when geometryHash & alpha-cutout mode are unchanged,
    // keep the live SkinnedMesh, Skeleton, AnimationMixer, and current animation phase intact!
    if (
      this.character &&
      prevAsset &&
      prevAsset.geometryHash === asset.geometryHash &&
      prevAsset.atlas.hasAlphaCutout === asset.atlas.hasAlphaCutout
    ) {
      this.currentAsset = asset;
      this.blinkSeedOffset = fnv1a32(asset.definition.seed) & 0xffff;
      if (prevAsset.atlas.hash !== asset.atlas.hash) {
        this.character.updateAtlasTextures(asset.atlas, asset.definition.visual.shader);
      }
      this.character.materialBundle.updateSettings(asset.definition.visual.shader, fogHex);
      this.character.setCelOutlineVisible(
        Boolean(asset.definition.visual.shader.enabled && asset.definition.visual.shader.celShading),
      );
      this.character.setGeometryLod(this.getActiveLodLevel());
      if (this.blinkOverride !== null) {
        this.character.materialBundle.setBlinkAmount(this.blinkOverride);
      }
      if (reframe) {
        this.setCameraPreset('three_quarter');
      } else {
        this.requestRender();
      }
      this.syncLoopState();
      return;
    }

    const prevTime = this.activeAction ? this.activeAction.time : 0;

    if (this.character) {
      this.scene.remove(this.character.rootGroup);
      this.character.dispose();
      this.character = null;
    }
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
      this.activeAction = null;
    }

    this.currentAsset = asset;
    this.blinkSeedOffset = fnv1a32(asset.definition.seed) & 0xffff;
    const built = buildThreeCharacter(asset, fogHex, false);
    built.skeletonHelper.visible = this.options.showSkeleton;
    built.setSocketsVisible(this.options.showSockets);
    built.setCollidersVisible(Boolean(this.options.showColliders));
    built.setGeometryLod(this.getActiveLodLevel());
    if (this.blinkOverride !== null) {
      built.materialBundle.setBlinkAmount(this.blinkOverride);
    }

    this.character = built;
    this.applyViewMode(this.options.viewMode ?? (this.options.showWireframe ? 'wireframe_shaded' : 'textured'));
    this.scene.add(built.rootGroup);

    // Scale contact shadow gently to character footprint (wider for quadruped/arachnid/serpentine)
    const bodyPlan = asset.morphology.capabilities.bodyPlan ?? 'biped';
    const footScale = Math.max(0.75, Math.min(1.5, asset.morphology.metrics.totalHeight / 1.75));
    const shadowX = bodyPlan === 'arachnid' ? footScale * 1.65 : bodyPlan === 'centaur' ? footScale * 1.15 : footScale;
    const shadowY = bodyPlan === 'biped' ? footScale : footScale * 1.75;
    this.contactShadow.scale.set(shadowX, shadowY, 1);
    this.contactShadow.position.z = bodyPlan === 'biped' ? 0 : -0.25 * footScale;

    // Setup AnimationMixer
    this.mixer = new THREE.AnimationMixer(built.rootGroup);
    this.applyClip(this.options.clipId, prevTime);

    if (reframe) {
      this.setCameraPreset('three_quarter');
    } else {
      this.requestRender();
    }
    this.syncLoopState();
  }

  /** Triggers an immediate organic eye-blink preview (works even while paused). */
  public triggerBlink(): void {
    if (this.disposed || !this.character) return;
    this.blinkOverride = null;
    this.forcedBlinkElapsed = 0;
    this.syncLoopState();
    this.requestRender();
  }

  /** Optionally holds eyelid blink closure at [0..1] (or null to resume normal animation). */
  public setBlinkOverride(amount: number | null): void {
    if (this.disposed) return;
    this.blinkOverride = amount === null ? null : Math.max(0, Math.min(1, amount));
    if (this.character) {
      this.character.materialBundle.setBlinkAmount(this.blinkOverride ?? 0);
    }
    this.requestRender();
  }

  public updateShaderSettings(settings: RetroShaderSettings): void {
    if (!this.character) return;
    this.character.materialBundle.updateSettings(settings, THEME_BG[this.options.theme]);
    this.character.setCelOutlineVisible(Boolean(settings.enabled && settings.celShading));
    this.requestRender();
  }

  public updateOptions(patch: Partial<ViewportOptions>): void {
    const prevTheme = this.options.theme;
    const prevClip = this.options.clipId;
    const prevLighting = this.options.lightingPreset ?? 'studio';
    const prevAlpha = Boolean(this.options.transparentBg);
    this.options = { ...this.options, ...patch };

    if (patch.theme && patch.theme !== prevTheme) {
      this.applyTheme(patch.theme);
    }
    if (patch.lightingPreset && patch.lightingPreset !== prevLighting) {
      this.applyLighting(patch.lightingPreset);
    }
    if (patch.transparentBg !== undefined && Boolean(patch.transparentBg) !== prevAlpha) {
      this.applyBackground();
    }
    if (patch.showGrid !== undefined) {
      this.gridHelper.visible = patch.showGrid;
    }
    if (this.character) {
      if (patch.lodPreview !== undefined) {
        this.character.setGeometryLod(this.getActiveLodLevel());
      }
      if (patch.viewMode !== undefined || patch.showWireframe !== undefined) {
        const effectiveMode =
          this.options.viewMode ?? (this.options.showWireframe ? 'wireframe_shaded' : 'textured');
        this.applyViewMode(effectiveMode);
      }
      if (patch.showSkeleton !== undefined) {
        this.character.skeletonHelper.visible = patch.showSkeleton;
      }
      if (patch.showSockets !== undefined) {
        this.character.setSocketsVisible(patch.showSockets);
      }
      if (patch.showColliders !== undefined) {
        this.character.setCollidersVisible(patch.showColliders);
      }
    }
    if (patch.autoRotate !== undefined) {
      this.controls.autoRotate = patch.autoRotate;
    }
    if (patch.clipId !== undefined && patch.clipId !== prevClip) {
      this.applyClip(patch.clipId, 0);
    }

    this.syncLoopState();
    this.requestRender();
  }

  private applyViewMode(mode: ViewportViewMode): void {
    if (!this.character) return;
    const wireOverlay = Boolean(this.options.showWireframe);
    const shader = this.currentAsset?.definition.visual.shader;
    const showOutline =
      mode === 'textured' && Boolean(shader?.enabled && shader?.celShading);
    this.character.setCelOutlineVisible(showOutline);
    switch (mode) {
      case 'solid':
        this.character.skinnedMesh.visible = true;
        this.character.wireframeMesh.visible = wireOverlay;
        this.character.materialBundle.setShadingMode('solid');
        break;
      case 'wireframe':
        this.character.skinnedMesh.visible = false;
        this.character.wireframeMesh.visible = true;
        this.character.materialBundle.setShadingMode('textured');
        break;
      case 'wireframe_shaded':
        this.character.skinnedMesh.visible = true;
        this.character.wireframeMesh.visible = true;
        this.character.materialBundle.setShadingMode('textured');
        break;
      case 'unlit':
        this.character.skinnedMesh.visible = true;
        this.character.wireframeMesh.visible = wireOverlay;
        this.character.materialBundle.setShadingMode('unlit');
        break;
      case 'textured':
      default:
        this.character.skinnedMesh.visible = true;
        this.character.wireframeMesh.visible = wireOverlay;
        this.character.materialBundle.setShadingMode('textured');
        break;
    }
  }

  /**
   * Resolves the currently active LOD index (0, 1, or 2) from either manual override or camera distance (§23.2).
   */
  public getActiveLodLevel(): 0 | 1 | 2 {
    if (this.options.lodPreview === 0 || this.options.lodPreview === 1 || this.options.lodPreview === 2) {
      return this.options.lodPreview;
    }
    const dist = this.camera.position.distanceTo(this.controls.target);
    if (dist < 2.6) return 0;
    if (dist < 5.2) return 1;
    return 2;
  }

  private applyClip(clipId: AnimationClipId, startTime: number): void {
    if (!this.character || !this.mixer) return;
    const clip = this.character.clips[clipId] ?? this.character.clips.idle;
    this.mixer.stopAllAction();
    const action = this.mixer.clipAction(clip);
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    action.time = clip.duration > 0 ? startTime % clip.duration : 0;
    this.activeAction = action;
    this.mixer.update(0);
    this.requestRender();
  }

  private applyBackground(): void {
    if (this.options.transparentBg) {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
    } else {
      const bgHex = THEME_BG[this.options.theme];
      this.scene.background = new THREE.Color(bgHex);
      this.renderer.setClearColor(new THREE.Color(bgHex), 1);
    }
    this.requestRender();
  }

  private applyLighting(presetId: LightingPresetId): void {
    const p = LIGHTING_PRESETS[presetId] ?? LIGHTING_PRESETS.studio;
    const darkScale = this.options.theme === 'dark' ? 0.92 : 1.0;
    this.keyLight.color.setHex(p.keyColor);
    this.keyLight.intensity = p.keyInt * darkScale;
    this.keyLight.position.set(p.keyPos[0], p.keyPos[1], p.keyPos[2]);
    this.rimLight.color.setHex(p.rimColor);
    this.rimLight.intensity = p.rimInt;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiInt * darkScale;
    this.requestRender();
  }

  private applyTheme(theme: 'light' | 'dark'): void {
    const bgHex = THEME_BG[theme];
    this.applyBackground();
    this.applyLighting(this.options.lightingPreset ?? 'studio');

    const wasVisible = this.gridHelper.visible;
    this.scene.remove(this.gridHelper);
    this.gridHelper.geometry.dispose();
    if (Array.isArray(this.gridHelper.material)) {
      this.gridHelper.material.forEach((m) => m.dispose());
    } else {
      this.gridHelper.material.dispose();
    }
    this.gridHelper = this.createThemedGrid(theme);
    this.gridHelper.visible = wasVisible;
    this.scene.add(this.gridHelper);

    if (this.character && this.currentAsset) {
      this.character.materialBundle.updateSettings(
        this.currentAsset.definition.visual.shader,
        bgHex,
      );
    }
    this.requestRender();
  }

  public setCameraPreset(preset: CameraPresetId): void {
    const hasHorns = this.currentAsset?.morphology.capabilities.hasHorns ?? false;
    const isBovine = this.currentAsset?.definition.facial.headFamily === 'bovine';
    const bodyPlan = this.currentAsset?.morphology.capabilities.bodyPlan ?? 'biped';
    const isNonBiped = bodyPlan !== 'biped';
    const baseH = this.currentAsset?.morphology.metrics.totalHeight ?? 1.8;
    const totalH = hasHorns ? baseH * (isBovine ? 1.24 : 1.16) : baseH;
    const midY = bodyPlan === 'arachnid' ? totalH * 0.45 : totalH * 0.52;
    const targetZ = bodyPlan === 'arachnid' ? -0.18 : isNonBiped ? -0.26 : 0;
    const aspect = Math.max(0.4, this.camera.aspect || 1.4);
    const portraitBoost = aspect < 0.85 ? 0.95 / aspect : 1.0;
    const planZoom = bodyPlan === 'arachnid' ? 1.44 : isNonBiped ? 1.24 : 1.0;
    const dist = Math.max(2.3, totalH * 1.98 * portraitBoost * planZoom);

    switch (preset) {
      case 'front':
        this.controls.target.set(0, midY, targetZ);
        this.camera.position.set(0, midY + 0.14, targetZ + dist);
        break;
      case 'side':
        this.controls.target.set(0, midY, targetZ);
        this.camera.position.set(dist, midY + 0.12, targetZ);
        break;
      case 'back':
        this.controls.target.set(0, midY, targetZ);
        this.camera.position.set(0, midY + 0.14, targetZ - dist);
        break;
      case 'face': {
        const headY = this.currentAsset?.morphology.metrics.headCenterY ?? totalH * 0.84;
        const headR = this.currentAsset?.morphology.metrics.headRadiusY ?? 0.18;
        const faceLift = hasHorns && isBovine ? headR * 0.44 : headR * 0.04;
        const faceDist = hasHorns && isBovine ? Math.max(1.48, headR * 8.2) : Math.max(0.68, headR * 4.2);
        this.controls.target.set(0, headY + faceLift, 0.04);
        this.camera.position.set(headR * (isBovine ? 2.1 : 0.72), headY + faceLift + headR * 0.14, faceDist);
        break;
      }
      case 'three_quarter':
      default:
        this.controls.target.set(0, midY, targetZ);
        this.camera.position.set(dist * 0.52, midY + totalH * 0.16, targetZ + dist * 0.86);
        break;
    }
    this.controls.update();
    this.requestRender();
  }

  public zoomBy(factor: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const len = offset.length();
    const nextLen = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, len * factor));
    offset.setLength(nextLen);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.requestRender();
  }

  public nudgeOrbit(dAzimuth: number, dPolar: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += dAzimuth;
    spherical.phi = Math.max(0.18, Math.min(Math.PI * 0.49, spherical.phi + dPolar));
    offset.setFromSpherical(spherical);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.requestRender();
  }

  public nudgePan(dx: number, dy: number): void {
    this.controls.target.x += dx;
    this.controls.target.y = Math.max(0.1, this.controls.target.y + dy);
    this.camera.position.x += dx;
    this.camera.position.y += dy;
    this.controls.update();
    this.requestRender();
  }

  public capturePngDataUrl(opts?: { width?: number; height?: number; transparentBg?: boolean }): string {
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevAspect = this.camera.aspect;
    const prevBg = this.scene.background;
    const hasCustomSize =
      opts?.width !== undefined && opts?.height !== undefined && opts.width > 0 && opts.height > 0;
    const forceAlpha = opts?.transparentBg !== undefined ? opts.transparentBg : Boolean(this.options.transparentBg);

    try {
      if (forceAlpha) {
        this.scene.background = null;
        this.renderer.setClearColor(0x000000, 0);
      }
      if (hasCustomSize) {
        this.renderer.setPixelRatio(1);
        this.renderer.setSize(opts!.width!, opts!.height!, false);
        this.camera.aspect = opts!.width! / opts!.height!;
        this.camera.updateProjectionMatrix();
      }
      this.renderFrame();
      return this.renderer.domElement.toDataURL('image/png');
    } finally {
      if (hasCustomSize) {
        this.renderer.setPixelRatio(prevPixelRatio);
        this.renderer.setSize(prevSize.x, prevSize.y, false);
        this.camera.aspect = prevAspect;
        this.camera.updateProjectionMatrix();
      }
      this.scene.background = prevBg;
      this.applyBackground();
      this.renderFrame();
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.requestRender();
  }

  private needsContinuousLoop(): boolean {
    const canBlink =
      this.options.isPlaying &&
      Boolean(this.currentAsset?.definition.facial.blinkEnabled) &&
      (this.currentAsset?.definition.facial.eyeCount ?? 0) > 0;
    return (
      this.options.autoRotate ||
      (this.options.isPlaying && this.options.clipId !== 'rest') ||
      canBlink ||
      this.forcedBlinkElapsed !== null
    );
  }

  private syncLoopState(): void {
    if (this.disposed) return;
    if (this.needsContinuousLoop()) {
      if (this.rafId === null && this.timerId === null) {
        this.lastTimeMs = performance.now();
        this.scheduleNextTick();
      }
    } else {
      this.stopLoop();
      if (this.character && this.blinkOverride === null) {
        this.character.materialBundle.setBlinkAmount(0);
      }
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed || !this.needsContinuousLoop()) return;
    if (this.isSoftwareGl) {
      // Pace software WebGL cleanly so main thread & screenshots stay instantaneous
      this.timerId = window.setTimeout(() => {
        this.timerId = null;
        this.tick();
      }, this.forcedBlinkElapsed !== null ? 45 : 150);
    } else {
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        this.tick();
      });
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;

    if (this.options.isPlaying && this.options.clipId !== 'rest' && this.mixer && this.activeAction) {
      this.animTimeAcc += dt;
      const step = 1 / this.options.playbackFps;
      if (this.options.playbackFps >= 60) {
        this.mixer.update(dt);
      } else if (this.animTimeAcc >= step) {
        const quantizedDt = Math.floor(this.animTimeAcc / step) * step;
        this.animTimeAcc -= quantizedDt;
        this.mixer.update(quantizedDt);
      }
    }

    // Advance organic blinking animation
    if (this.character && this.currentAsset) {
      if (this.blinkOverride !== null) {
        this.character.materialBundle.setBlinkAmount(this.blinkOverride);
      } else {
        if (this.options.isPlaying) {
          this.blinkClockSec += dt;
        }
        if (this.forcedBlinkElapsed !== null) {
          this.forcedBlinkElapsed += dt;
          if (this.forcedBlinkElapsed >= SINGLE_BLINK_DURATION_SEC) {
            this.forcedBlinkElapsed = null;
          }
        }
        const f = this.currentAsset.definition.facial;
        const autoTime = this.options.isPlaying && f.blinkEnabled && f.eyeCount > 0 ? this.blinkClockSec : -1;
        const blinkWeight = evaluateBlinkWeight(
          autoTime,
          f.blinkRate ?? 'natural',
          this.blinkSeedOffset,
          this.forcedBlinkElapsed,
        );
        this.character.materialBundle.setBlinkAmount(blinkWeight);
      }
    }

    if (this.options.autoRotate) {
      this.controls.update();
    }

    this.renderFrame();
    if (this.needsContinuousLoop()) {
      this.scheduleNextTick();
    } else {
      this.stopLoop();
    }
  }

  public requestRender(): void {
    if (this.disposed || this.renderScheduled) return;
    this.renderScheduled = true;
    requestAnimationFrame(() => {
      this.renderScheduled = false;
      if (!this.disposed) this.renderFrame();
    });
  }

  private renderFrame(): void {
    if (this.disposed) return;
    if (this.controls.enableDamping) {
      this.controls.update();
    }
    if (this.character && (this.options.lodPreview === 'auto' || this.options.lodPreview === undefined)) {
      const targetLod = this.getActiveLodLevel();
      if (this.character.activeGeometryLod !== targetLod) {
        this.character.setGeometryLod(targetLod);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    this.controls.dispose();

    if (this.character) {
      this.scene.remove(this.character.rootGroup);
      this.character.dispose();
      this.character = null;
    }

    this.contactShadow.geometry.dispose();
    const shadowMat = this.contactShadow.material as THREE.MeshBasicMaterial;
    shadowMat.map?.dispose();
    shadowMat.dispose();

    this.gridHelper.geometry.dispose();
    if (Array.isArray(this.gridHelper.material)) {
      this.gridHelper.material.forEach((m) => m.dispose());
    } else {
      this.gridHelper.material.dispose();
    }

    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
