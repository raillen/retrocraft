import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Blend,
  BookmarkPlus,
  Bone,
  Boxes,
  Camera,
  Crosshair,
  Download,
  Grid3X3,
  HelpCircle,
  Layers,
  Maximize2,
  Moon,
  Network,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Redo2,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Shirt,
  Shuffle,
  SlidersHorizontal,
  Smile,
  Sun,
  SunMedium,
  Undo2,
  UserRound,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  StudioViewport,
  type CameraPresetId,
  type LodPreviewLevel,
  type ViewportViewMode,
} from '../adapters/three/StudioViewport';
import {
  applyEraStyleToDraft,
  ERA_STYLE_PRESETS,
} from '../domain/eraStyles';
import {
  CHARACTER_PRESETS,
  cloneCharacterDefinition,
  findPresetById,
  getPresetById,
} from '../domain/presets';
import {
  MODELING_TIER_LIST,
  MODELING_TIERS,
  RENDER_PROFILE_LIST,
  RENDER_PROFILES,
} from '../domain/profiles';
import { randomizeCharacter } from '../domain/randomize';
import {
  encodeOotFaceExpression,
  type AnimationClipId,
  type BuiltCharacterAsset,
  type CharacterDefinition,
  type LightingPresetId,
  type ModelingTierId,
  type RenderProfileId,
} from '../domain/types';
import { downloadDataUrlPng } from '../export/exporters';
import { buildCharacter } from '../pipeline/buildCharacter';
import { AboutDialog } from './dialogs/AboutDialog';
import { ExportDialog } from './dialogs/ExportDialog';
import { AnatomyTab } from './tabs/AnatomyTab';
import { FaceTab } from './tabs/FaceTab';
import { ModelsTab } from './tabs/ModelsTab';
import { StyleTab } from './tabs/StyleTab';
import { VisualTab } from './tabs/VisualTab';

type InspectorTabId = 'models' | 'anatomy' | 'face' | 'style' | 'visual';

const TABS: Array<{ id: InspectorTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'models', label: 'Modelos', icon: Layers },
  { id: 'anatomy', label: 'Corpo', icon: UserRound },
  { id: 'face', label: 'Rosto', icon: Smile },
  { id: 'style', label: 'Roupas', icon: Shirt },
  { id: 'visual', label: 'Visual', icon: Palette },
];

const LIGHTING_OPTIONS: Array<{ id: LightingPresetId; label: string }> = [
  { id: 'studio', label: 'Luz Estúdio' },
  { id: 'warm', label: 'Luz Quente' },
  { id: 'cool', label: 'Luz Fria' },
  { id: 'dramatic', label: 'Dramática' },
  { id: 'neutral', label: 'Neutra' },
];

const CLIPS: Array<{ id: AnimationClipId; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'jump', label: 'Jump' },
  { id: 'rest', label: 'Rest' },
];

const FPS_OPTIONS: Array<12 | 15 | 30 | 60> = [12, 15, 30, 60];

const VIEW_MODE_OPTIONS: Array<{ id: ViewportViewMode; key: string; label: string; title: string }> = [
  { id: 'textured', key: '1', label: '1·Tex', title: '1: Texturizado / Iluminado' },
  { id: 'solid', key: '2', label: '2·Sol', title: '2: Sólido (Sem Textura)' },
  { id: 'wireframe', key: '3', label: '3·Wire', title: '3: Apenas Wireframe' },
  { id: 'wireframe_shaded', key: '4', label: '4·W+S', title: '4: Wireframe sobre Sólido' },
  { id: 'unlit', key: '5', label: '5·Flat', title: '5: Unlit / Sem Luz' },
];

interface ComparisonSnapshot {
  id: string;
  slotLabel: string;
  definition: CharacterDefinition;
}

declare global {
  interface Window {
    __RETROCRAFT__?: {
      presetId: string;
      seed: string;
      profileId: string;
      modelingTierId: string;
      triangleCount: number;
      triangleBudgetMax: number;
      boneCount: number;
      socketCount: number;
      nodeCount: number;
      armChainCount: number;
      validationPassed: boolean;
      geometryHash: string;
      atlasHash: string;
      helmet: string;
      eyewear: string;
      faceMask: string;
      earrings: string;
      customMaterialSlots: string[];
      viewMode?: ViewportViewMode;
      lodPreview?: LodPreviewLevel;
      ootFaceCodeHex?: string;
      setBlinkOverride?: (amount: number | null) => void;
    };
  }
}

export const StudioApp: React.FC = () => {
  // History stack for reliable Undo / Redo (Ctrl+Z / Ctrl+Y)
  const [history, setHistory] = useState<CharacterDefinition[]>(() => [
    getPresetById('humanoid-ps1').create(),
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const definition = history[historyIndex];

  const [activeTab, setActiveTab] = useState<InspectorTabId>('models');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [lockedKeys, setLockedKeys] = useState<Set<string>>(() => new Set());
  const [recentSeeds, setRecentSeeds] = useState<string[]>(() => ['RC-A7K4M2']);
  const [randCounter, setRandCounter] = useState(1);

  // Viewport display & playback states
  const [showGrid, setShowGrid] = useState(true);
  const [showWireframe, setShowWireframe] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [showSockets, setShowSockets] = useState(false);
  const [showColliders, setShowColliders] = useState(false);
  const [viewMode, setViewMode] = useState<ViewportViewMode>('textured');
  const [lodPreview, setLodPreview] = useState<LodPreviewLevel>('auto');
  const [autoRotate, setAutoRotate] = useState(false);
  const [lightingPreset, setLightingPreset] = useState<LightingPresetId>('studio');
  const [transparentBg, setTransparentBg] = useState(false);
  const [clipId, setClipId] = useState<AnimationClipId>('idle');
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackFps, setPlaybackFps] = useState<12 | 15 | 30 | 60>(30);

  // A/B Comparison Snapshots & Quick Search (§25.2 / §25.4)
  const [snapshots, setSnapshots] = useState<ComparisonSnapshot[]>([]);
  const [quickSearch, setQuickSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Dialogs & responsive inspector drawer
  const [exportOpen, setExportOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<StudioViewport | null>(null);
  const lastPresetRef = useRef<string>(definition.presetId);

  // Deterministic character build
  const asset: BuiltCharacterAsset = useMemo(() => buildCharacter(definition), [definition]);
  const ootFaceSpec = useMemo(
    () => encodeOotFaceExpression(asset.definition.facial),
    [asset.definition.facial],
  );

  // Sync read-only runtime summary for QA inspection
  useEffect(() => {
    window.__RETROCRAFT__ = {
      presetId: asset.definition.presetId,
      seed: asset.definition.seed,
      profileId: asset.definition.profileId,
      modelingTierId: asset.modelingTier.id,
      triangleCount: asset.mesh.triangleCount,
      triangleBudgetMax: asset.modelingTier.triangleBudgetMax,
      boneCount: asset.skeleton.bones.length,
      socketCount: asset.morphology.sockets.length,
      nodeCount: asset.definition.nodes.length,
      armChainCount: asset.morphology.capabilities.armChainCount,
      validationPassed: asset.validation.passed,
      geometryHash: asset.geometryHash,
      atlasHash: asset.atlas.hash,
      helmet: asset.definition.style.helmet,
      eyewear: asset.definition.style.eyewear,
      faceMask: asset.definition.style.faceMask ?? 'none',
      earrings: asset.definition.style.earrings ?? 'none',
      customMaterialSlots: Object.keys(asset.definition.visual.materials ?? {}),
      viewMode,
      lodPreview,
      ootFaceCodeHex: ootFaceSpec.hex,
      setBlinkOverride: (amount: number | null) => viewportRef.current?.setBlinkOverride(amount),
    };
  }, [asset, viewMode, lodPreview, ootFaceSpec.hex]);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Respect prefers-reduced-motion on mount
  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
    }
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const commitDefinition = useCallback((nextDef: CharacterDefinition) => {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      const nextStack = [...sliced, nextDef];
      return nextStack.length > 40 ? nextStack.slice(nextStack.length - 40) : nextStack;
    });
    setHistoryIndex((idx) => Math.min(idx + 1, 39));
    setRecentSeeds((prev) =>
      prev[0] === nextDef.seed ? prev : [nextDef.seed, ...prev.filter((s) => s !== nextDef.seed)].slice(0, 8),
    );
  }, [historyIndex]);

  const handleUpdateDefinition = useCallback(
    (updater: (draft: CharacterDefinition) => void) => {
      const draft = cloneCharacterDefinition(definition);
      updater(draft);
      commitDefinition(draft);
    },
    [definition, commitDefinition],
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = getPresetById(presetId);
      const fresh = preset.create();
      commitDefinition(fresh);
      notify(`Modelo carregado: ${preset.name}`);
    },
    [commitDefinition, notify],
  );

  const handleSelectProfile = useCallback(
    (profileId: RenderProfileId) => {
      const prof = RENDER_PROFILES[profileId];
      if (!prof) return;
      handleUpdateDefinition((draft) => {
        draft.profileId = profileId;
        draft.visual.modelingTier = prof.defaultModelingTier;
        draft.visual.atlasResolution = prof.defaultAtlasResolution;
        draft.visual.topologyDetail = prof.defaultTopologyDetail;
        draft.visual.shader = { ...prof.shader };
      });
      notify(`Perfil aplicado: ${prof.shortLabel}`);
    },
    [handleUpdateDefinition, notify],
  );

  const handleSelectModelingTier = useCallback(
    (tierId: ModelingTierId) => {
      const tier = MODELING_TIERS[tierId];
      if (!tier) return;
      handleUpdateDefinition((draft) => {
        draft.visual.modelingTier = tierId;
        draft.visual.topologyDetail = tier.topologyDetail;
        draft.visual.atlasResolution = tier.defaultAtlasResolution;
      });
      notify(`Modelagem: ${tier.shortLabel} (≤ ${tier.triangleBudgetMax.toLocaleString('pt-BR')} tris)`);
    },
    [handleUpdateDefinition, notify],
  );

  const handleResetPreset = useCallback(() => {
    const fresh = (findPresetById(definition.presetId) ?? CHARACTER_PRESETS[0]).create();
    commitDefinition(fresh);
    viewportRef.current?.setCameraPreset('three_quarter');
    notify('Parâmetros restaurados para o padrão do modelo.');
  }, [definition.presetId, commitDefinition, notify]);

  const handleRandomize = useCallback(() => {
    const nextCounter = randCounter + 1;
    setRandCounter(nextCounter);
    const nextDef = randomizeCharacter(definition, nextCounter, lockedKeys);
    commitDefinition(nextDef);
    notify(`Semente ${nextDef.seed} gerada${lockedKeys.size > 0 ? ` (${lockedKeys.size} trava(s))` : ''}.`);
  }, [definition, randCounter, lockedKeys, commitDefinition, notify]);

  const handleCaptureSnapshot = useCallback(() => {
    const slotLetters = ['A', 'B', 'C', 'D'];
    setSnapshots((prev) => {
      const nextIdx = prev.length < 4 ? prev.length : 3;
      const slotLabel = slotLetters[nextIdx] ?? 'A';
      const entry: ComparisonSnapshot = {
        id: `${definition.seed}-${Date.now()}`,
        slotLabel,
        definition: cloneCharacterDefinition(definition),
      };
      const updated = prev.length < 4 ? [...prev, entry] : [...prev.slice(1), entry].map((s, i) => ({
        ...s,
        slotLabel: slotLetters[i] ?? 'A',
      }));
      return updated;
    });
    notify(`Snapshot salvo (${definition.seed}) para comparação A/B.`);
  }, [definition, notify]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    setHistoryIndex((i) => Math.max(0, i - 1));
    notify('Alteração desfeita.');
  }, [canUndo, notify]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    setHistoryIndex((i) => Math.min(history.length - 1, i + 1));
    notify('Alteração refeita.');
  }, [canRedo, history.length, notify]);

  const handleToggleLock = useCallback((key: string) => {
    setLockedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // Mount Three.js StudioViewport once
  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;
    const vp = new StudioViewport(host, {
      theme,
      showGrid,
      showWireframe,
      showSkeleton,
      showSockets,
      showColliders,
      viewMode,
      lodPreview,
      autoRotate,
      clipId,
      isPlaying,
      playbackFps,
      lightingPreset,
      transparentBg,
    });
    viewportRef.current = vp;
    return () => {
      vp.dispose();
      viewportRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push rebuilt asset to viewport
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const presetChanged = lastPresetRef.current !== asset.definition.presetId;
    lastPresetRef.current = asset.definition.presetId;
    vp.setCharacter(asset, presetChanged);
  }, [asset]);

  // Sync viewport display options
  useEffect(() => {
    viewportRef.current?.updateOptions({
      theme,
      showGrid,
      showWireframe,
      showSkeleton,
      showSockets,
      showColliders,
      viewMode,
      lodPreview,
      autoRotate,
      clipId,
      isPlaying,
      playbackFps,
      lightingPreset,
      transparentBg,
    });
  }, [
    theme,
    showGrid,
    showWireframe,
    showSkeleton,
    showSockets,
    showColliders,
    viewMode,
    lodPreview,
    autoRotate,
    clipId,
    isPlaying,
    playbackFps,
    lightingPreset,
    transparentBg,
  ]);

  // Global keyboard shortcuts & accessible viewport camera controls (Dossier §25.4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleRandomize();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (inInput || exportOpen || aboutOpen) return;

      const vp = viewportRef.current;
      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '1') {
        setViewMode('textured');
        setShowWireframe(false);
      } else if (e.key === '2') {
        setViewMode('solid');
        setShowWireframe(false);
      } else if (e.key === '3') {
        setViewMode('wireframe');
        setShowWireframe(true);
      } else if (e.key === '4') {
        setViewMode('wireframe_shaded');
        setShowWireframe(true);
      } else if (e.key === '5') {
        setViewMode('unlit');
        setShowWireframe(false);
      } else if (e.key === 'f' || e.key === 'F' || e.key === 'Home' || e.key === '0') {
        vp?.setCameraPreset('three_quarter');
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGrid((g) => !g);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === '+' || e.key === '=') {
        vp?.zoomBy(0.86);
      } else if (e.key === '-' || e.key === '_') {
        vp?.zoomBy(1.16);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) vp?.nudgePan(-0.12, 0);
        else vp?.nudgeOrbit(-0.18, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) vp?.nudgePan(0.12, 0);
        else vp?.nudgeOrbit(0.18, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.shiftKey) vp?.nudgePan(0, 0.1);
        else vp?.nudgeOrbit(0, -0.14);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.shiftKey) vp?.nudgePan(0, -0.1);
        else vp?.nudgeOrbit(0, 0.14);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleRandomize, exportOpen, aboutOpen]);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  };

  const handleScreenshot = (opts?: { width?: number; height?: number; suffix?: string }) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const dataUrl = vp.capturePngDataUrl({ width: opts?.width, height: opts?.height });
    const filename = downloadDataUrlPng(dataUrl, asset, opts?.suffix ?? 'studio');
    notify(`Captura PNG salva: ${filename}`);
  };

  const handleCameraPreset = (preset: CameraPresetId) => {
    viewportRef.current?.setCameraPreset(preset);
  };

  const meshKb = (asset.validation.estimatedMeshBytes / 1024).toFixed(1);

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[#e8edf2] dark:bg-[#11161f] text-[#17212b] dark:text-[#e6edf5]">
      {/* Skip Link for Keyboard Accessibility */}
      <a
        href="#retrocraft-inspector"
        className="sr-only-focusable fixed top-2 left-2 z-50 px-3 py-2 rounded-md bg-[#0f6858] text-white text-xs font-semibold"
      >
        Ir para o painel de personalização
      </a>

      {/* LEFT / MAIN 3D STUDIO VIEWPORT */}
      <main
        className={`relative flex-1 min-w-0 h-full overflow-hidden ${
          transparentBg ? 'alpha-checkerboard' : ''
        }`}
      >
        {/* WebGL Canvas Container */}
        <div ref={viewportHostRef} data-testid="studio-viewport" className="w-full h-full" />

        {/* Live status feedback toast (ARIA polite) */}
        <div aria-live="polite" aria-atomic="true" className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40">
          {toast && (
            <div className="px-3.5 py-2 rounded-lg border border-[#0f6858]/30 dark:border-[#14967f]/40 bg-white dark:bg-[#171d28] text-xs font-medium text-[#17212b] dark:text-[#e6edf5] shadow-md whitespace-nowrap">
              {toast}
            </div>
          )}
        </div>

        {/* UNIFIED TOP FLOATING BAR: Zero-overlap justify-between layout across desktop & mobile */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2">
          {/* Left: Brand + Compact Tabular Telemetry */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="pointer-events-auto flex items-center gap-2 h-10 px-2.5 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs shrink-0">
              <div className="w-6 h-6 rounded-md bg-[#0f6858] dark:bg-[#14967f] text-white flex items-center justify-center shrink-0">
                <Boxes className="w-3.5 h-3.5" />
              </div>
              <h1 className="text-xs font-bold tracking-tight text-[#17212b] dark:text-[#e6edf5] whitespace-nowrap">
                RetroCraft Studio
              </h1>
              <button
                type="button"
                onClick={() => setAboutOpen(true)}
                aria-label="Sobre o RetroCraft Studio e atalhos de teclado"
                title="Sobre e atalhos"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#53667a] hover:text-[#17212b] dark:text-[#8f9fb3] dark:hover:text-[#e6edf5] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Inline Tabular Stats (no pills, crisp dividers, responsive so it never collides) */}
            <div
              aria-label="Métricas do modelo atual"
              className="pointer-events-auto hidden sm:flex items-center h-10 px-2.5 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs text-[11px] font-mono-tabular text-[#334155] dark:text-[#cbd5e1] divide-x divide-[#dce4ec] dark:divide-[#2a3548] shrink-0"
            >
              <span className="pr-2 whitespace-nowrap">
                <strong
                  className={
                    asset.mesh.triangleCount > asset.modelingTier.triangleBudgetMax
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[#17212b] dark:text-white'
                  }
                >
                  {lodPreview === 1
                    ? (asset.geometryLods?.lod1.triangleCount ?? asset.mesh.triangleCount)
                    : lodPreview === 2
                      ? (asset.geometryLods?.lod2.triangleCount ?? asset.mesh.triangleCount)
                      : asset.mesh.triangleCount}
                </strong>
                <span className="text-[#64748b] dark:text-[#94a3b8]">
                  /{asset.modelingTier.triangleBudgetMax}
                </span>{' '}
                tris
              </span>
              <span className="hidden 2xl:inline px-2 whitespace-nowrap">
                <strong className="text-[#17212b] dark:text-white">
                  {asset.skeleton.bones.length}
                </strong>{' '}
                ossos
              </span>
              <span className="hidden xl:inline px-2 whitespace-nowrap" title="Código facial 1-byte OoT (olho<<4 | boca)">
                Face <strong className="text-[#0f6858] dark:text-[#2dd4bf]">{ootFaceSpec.hex}</strong>
              </span>
              <span className="hidden 2xl:inline pl-2 whitespace-nowrap">
                <strong className="text-[#17212b] dark:text-white">{meshKb}</strong> KB
              </span>
            </div>

            {/* LOD Preview Selector (§23.2 / §25.1 / R15) */}
            <div className="pointer-events-auto hidden xl:flex items-center h-10 px-2 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs gap-1 shrink-0">
              <label htmlFor="viewport-lod-select" className="text-[10px] font-bold uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                LOD
              </label>
              <select
                id="viewport-lod-select"
                value={String(lodPreview)}
                onChange={(e) => {
                  const val = e.target.value;
                  const nextLod: LodPreviewLevel =
                    val === '0' ? 0 : val === '1' ? 1 : val === '2' ? 2 : 'auto';
                  setLodPreview(nextLod);
                }}
                title="Previsualização da cadeia de LOD geométrico compartilhando esqueleto e UV (R15 / §23.2)"
                className="h-8 bg-transparent font-mono-tabular text-[11px] font-semibold text-[#334155] dark:text-[#cbd5e1] focus:outline-none"
              >
                <option value="auto" className="bg-white dark:bg-[#171d28]">
                  Auto ({asset.mesh.triangleCount}t)
                </option>
                <option value="0" className="bg-white dark:bg-[#171d28]">
                  LOD 0 ({asset.geometryLods?.lod0.triangleCount ?? asset.mesh.triangleCount}t)
                </option>
                <option value="1" className="bg-white dark:bg-[#171d28]">
                  LOD 1 ({asset.geometryLods?.lod1.triangleCount ?? asset.mesh.triangleCount}t)
                </option>
                <option value="2" className="bg-white dark:bg-[#171d28]">
                  LOD 2 ({asset.geometryLods?.lod2.triangleCount ?? asset.mesh.triangleCount}t)
                </option>
              </select>
            </div>

            {/* Lighting Preset Selector (CharsCraft Studio Style) */}
            <div className="pointer-events-auto hidden 2xl:flex items-center h-10 px-2 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs gap-1 shrink-0">
              <SunMedium className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf] shrink-0" />
              <label htmlFor="viewport-lighting-select" className="sr-only">
                Iluminação do estúdio
              </label>
              <select
                id="viewport-lighting-select"
                value={lightingPreset}
                onChange={(e) => setLightingPreset(e.target.value as LightingPresetId)}
                title="Iluminação do estúdio"
                className="h-8 bg-transparent text-[11px] font-semibold text-[#334155] dark:text-[#cbd5e1] focus:outline-none"
              >
                {LIGHTING_OPTIONS.map((opt) => (
                  <option
                    key={opt.id}
                    value={opt.id}
                    className="bg-white dark:bg-[#171d28] text-[#17212b] dark:text-[#e6edf5]"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right: Undo/Redo, Modeling Tier, Render Profile, Screenshot, Theme, Mobile Drawer */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="pointer-events-auto hidden sm:flex items-center h-10 p-1 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                title="Desfazer (Ctrl+Z)"
                aria-label="Desfazer"
                className="w-8 h-8 rounded-md flex items-center justify-center text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b] disabled:opacity-35"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={!canRedo}
                title="Refazer (Ctrl+Y)"
                aria-label="Refazer"
                className="w-8 h-8 rounded-md flex items-center justify-center text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b] disabled:opacity-35"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pointer-events-auto hidden lg:flex items-center h-10 px-2 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs">
              <label htmlFor="viewport-tier-select" className="sr-only">
                Categoria de modelagem e limite de triângulos
              </label>
              <select
                id="viewport-tier-select"
                value={asset.modelingTier.id}
                onChange={(e) => handleSelectModelingTier(e.target.value as ModelingTierId)}
                className="h-8 max-w-[172px] bg-transparent text-xs font-semibold text-[#0f6858] dark:text-[#2dd4bf] pr-1 focus:outline-none truncate"
              >
                {MODELING_TIER_LIST.map((tier) => (
                  <option
                    key={tier.id}
                    value={tier.id}
                    className="bg-white dark:bg-[#171d28] text-[#17212b] dark:text-[#e6edf5]"
                  >
                    {tier.shortLabel} (≤ {(tier.triangleBudgetMax / 1000).toFixed(1).replace('.0', '')}k)
                  </option>
                ))}
              </select>
            </div>

            <div className="pointer-events-auto hidden md:flex items-center h-10 px-2 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs">
              <label htmlFor="viewport-profile-select" className="sr-only">
                Perfil de renderização retrô
              </label>
              <select
                id="viewport-profile-select"
                value={definition.profileId}
                onChange={(e) => handleSelectProfile(e.target.value as RenderProfileId)}
                className="h-8 max-w-[144px] bg-transparent text-xs font-semibold text-[#17212b] dark:text-[#e6edf5] pr-1 focus:outline-none truncate"
              >
                {RENDER_PROFILE_LIST.map((prof) => (
                  <option
                    key={prof.id}
                    value={prof.id}
                    className="bg-white dark:bg-[#171d28] text-[#17212b] dark:text-[#e6edf5]"
                  >
                    {prof.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="pointer-events-auto flex items-center h-10 p-1 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs gap-0.5">
              <button
                type="button"
                onClick={() => setTransparentBg((v) => !v)}
                aria-pressed={transparentBg}
                title={transparentBg ? 'Desativar fundo transparente (Alpha)' : 'Ativar fundo transparente (Alpha PNG)'}
                aria-label="Alternar fundo transparente Alpha"
                className={`h-8 px-2 rounded-md flex items-center gap-1 text-[11px] font-semibold transition-colors ${
                  transparentBg
                    ? 'bg-[#0f6858]/15 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                }`}
              >
                <Blend className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Alpha</span>
              </button>
              <button
                type="button"
                onClick={() => handleScreenshot()}
                title="Salvar captura PNG do estúdio"
                aria-label="Salvar captura PNG"
                className="w-8 h-8 rounded-md flex items-center justify-center text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                title={theme === 'light' ? 'Alternar para tema escuro' : 'Alternar para tema claro'}
                aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'}
                className="w-8 h-8 rounded-md flex items-center justify-center text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setMobileInspectorOpen((v) => !v)}
                aria-label={mobileInspectorOpen ? 'Fechar painel lateral' : 'Abrir painel de personalização'}
                className="lg:hidden w-8 h-8 rounded-md flex items-center justify-center text-[#0f6858] dark:text-[#2dd4bf] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                {mobileInspectorOpen ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* UNIFIED BOTTOM FLOATING BAR: Zero-overlap justify-between layout across desktop & mobile */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-center justify-between gap-2">
          {/* Left: Camera & Diagnostic Overlays */}
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="pointer-events-auto flex items-center h-10 p-1 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs gap-0.5">
              <button
                type="button"
                onClick={() => viewportRef.current?.zoomBy(0.84)}
                title="Aproximar (+)"
                aria-label="Aproximar câmera"
                className="w-8 h-8 rounded-md flex items-center justify-center text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => viewportRef.current?.zoomBy(1.18)}
                title="Afastar (-)"
                aria-label="Afastar câmera"
                className="w-8 h-8 rounded-md flex items-center justify-center text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleCameraPreset('three_quarter')}
                title="Enquadrar personagem (F / Home / 0)"
                aria-label="Enquadrar personagem"
                className="w-8 h-8 rounded-md flex items-center justify-center text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <div className="hidden sm:block w-px h-5 bg-[#dce4ec] dark:bg-[#2a3548] mx-0.5" />
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                aria-pressed={autoRotate}
                title="Rotação automática"
                aria-label="Alternar rotação automática"
                className={`hidden sm:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
                  autoRotate
                    ? 'bg-[#0f6858]/12 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                aria-pressed={showGrid}
                title="Grade do chão (G)"
                aria-label="Alternar grade do chão"
                className={`hidden sm:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
                  showGrid
                    ? 'bg-[#0f6858]/12 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowWireframe((v) => !v)}
                aria-pressed={showWireframe}
                title="Malha aramada (Wireframe)"
                aria-label="Alternar malha aramada"
                className={`hidden sm:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
                  showWireframe
                    ? 'bg-[#0f6858]/12 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                }`}
              >
                <Network className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowSkeleton((v) => !v)}
                aria-pressed={showSkeleton}
                title="Exibir ossos do esqueleto"
                aria-label="Alternar visualização de ossos"
                className={`hidden sm:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
                  showSkeleton
                    ? 'bg-[#0f6858]/12 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                }`}
              >
                <Bone className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowSockets((v) => !v)}
                aria-pressed={showSockets}
                title="Exibir sockets morfológicos"
                aria-label="Alternar visualização de sockets"
                className={`hidden sm:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
                  showSockets
                    ? 'bg-[#0f6858]/12 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowColliders((v) => !v)}
                aria-pressed={showColliders}
                title="Exibir cápsulas de colisão anatômicas"
                aria-label="Alternar visualização de cápsulas de colisão"
                className={`hidden sm:flex w-8 h-8 rounded-md items-center justify-center transition-colors ${
                  showColliders
                    ? 'bg-[#0f6858]/12 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Segmented View Modes 1-5 (§25.1 / §25.4) */}
            <div
              role="group"
              aria-label="Modos de visualização 1 a 5"
              className="pointer-events-auto hidden 2xl:flex items-center h-10 p-1 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs gap-0.5"
            >
              {VIEW_MODE_OPTIONS.map((vm) => {
                const active = viewMode === vm.id;
                return (
                  <button
                    key={vm.id}
                    type="button"
                    aria-pressed={active}
                    title={vm.title}
                    onClick={() => {
                      setViewMode(vm.id);
                      setShowWireframe(vm.id === 'wireframe' || vm.id === 'wireframe_shaded');
                    }}
                    className={`h-8 px-2 rounded-md font-mono-tabular text-[10px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#0f6858] dark:bg-[#14967f] text-white'
                        : 'text-[#4f6275] dark:text-[#9aa9bc] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                    }`}
                  >
                    {vm.label}
                  </button>
                );
              })}
            </div>

            <div className="pointer-events-auto hidden xl:flex items-center h-10 px-2 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs">
              <label htmlFor="camera-preset-select" className="sr-only">
                Ângulo de câmera
              </label>
              <select
                id="camera-preset-select"
                defaultValue="three_quarter"
                onChange={(e) => handleCameraPreset(e.target.value as CameraPresetId)}
                title="Ângulo de câmera"
                className="h-8 bg-transparent text-[11px] font-semibold text-[#334155] dark:text-[#cbd5e1] focus:outline-none"
              >
                <option value="three_quarter" className="bg-white dark:bg-[#171d28]">
                  Vista 3/4
                </option>
                <option value="front" className="bg-white dark:bg-[#171d28]">
                  Frente
                </option>
                <option value="side" className="bg-white dark:bg-[#171d28]">
                  Perfil
                </option>
                <option value="back" className="bg-white dark:bg-[#171d28]">
                  Costas
                </option>
                <option value="face" className="bg-white dark:bg-[#171d28]">
                  Close Rosto
                </option>
              </select>
            </div>
          </div>

          {/* Center: Procedural Animation Transport Bar */}
          <div
            role="group"
            aria-label="Controles de animação procedural"
            className="pointer-events-auto hidden md:flex items-center h-10 p-1 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xs gap-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pausar animação' : 'Reproduzir animação'}
              title={isPlaying ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}
              className="w-8 h-8 rounded-md flex items-center justify-center text-[#0f6858] dark:text-[#2dd4bf] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <div className="w-px h-5 bg-[#dce4ec] dark:bg-[#2a3548] mx-0.5" />
            {CLIPS.map((c) => {
              const active = clipId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setClipId(c.id);
                    if (c.id !== 'rest') setIsPlaying(true);
                  }}
                  aria-pressed={active}
                  className={`h-8 px-2 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0f6858] dark:bg-[#14967f] text-white'
                      : 'text-[#4f6275] dark:text-[#9aa9bc] hover:text-[#17212b] dark:hover:text-white hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
            <div className="w-px h-5 bg-[#dce4ec] dark:bg-[#2a3548] mx-0.5" />
            <label htmlFor="anim-fps-select" className="sr-only">
              Taxa de quadros da animação retrô
            </label>
            <select
              id="anim-fps-select"
              value={playbackFps}
              onChange={(e) => setPlaybackFps(Number(e.target.value) as 12 | 15 | 30 | 60)}
              title="Cadência retrô (FPS)"
              className="h-8 px-1 bg-transparent font-mono-tabular text-[11px] font-semibold text-[#4f6275] dark:text-[#9aa9bc] focus:outline-none"
            >
              {FPS_OPTIONS.map((fps) => (
                <option
                  key={fps}
                  value={fps}
                  className="bg-white dark:bg-[#171d28] text-[#17212b] dark:text-[#e6edf5]"
                >
                  {fps}fps
                </option>
              ))}
            </select>
          </div>

          {/* Right: Randomize & Primary Export Action */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRandomize}
              title="Gerar variação determinística (Ctrl+Shift+R)"
              className="pointer-events-auto inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] hover:bg-[#f1f5f9] dark:hover:bg-[#222b3a] text-xs font-semibold text-[#17212b] dark:text-[#e6edf5] shadow-xs transition-colors whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
              Aleatório
            </button>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="pointer-events-auto inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg bg-[#0f6858] hover:bg-[#0b5245] dark:bg-[#14967f] dark:hover:bg-[#1bb196] text-xs font-semibold text-white shadow-xs transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar
            </button>
          </div>
        </div>
      </main>

      {/* RIGHT STUDIO INSPECTOR SIDEBAR (PropCraft / PolyCraft Layout) */}
      <aside
        id="retrocraft-inspector"
        aria-label="Painel de personalização do personagem"
        className={`${
          mobileInspectorOpen ? 'fixed inset-y-0 right-0 z-30 flex' : 'hidden lg:flex'
        } w-[350px] xl:w-[376px] shrink-0 h-full flex-col border-l border-[#d4dde6] dark:border-[#242e40] bg-white dark:bg-[#171d28]`}
      >
        {/* Sticky Inspector Header */}
        <header className="px-4 py-2.5 border-b border-[#e2e8f0] dark:border-[#242e40] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf] flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#17212b] dark:text-[#e6edf5] leading-tight">
                  Personalização
                </h2>
                <p className="text-[11px] text-[#53667a] dark:text-[#8f9fb3] truncate">
                  {definition.name} · {asset.profile.shortLabel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleCaptureSnapshot}
                title="Salvar snapshot para comparação A/B"
                className="inline-flex items-center gap-1 h-8 px-2 rounded-md border border-[#d4dde6] dark:border-[#2a3548] text-[11px] font-semibold text-[#0f6858] dark:text-[#2dd4bf] hover:bg-[#f1f5f9] dark:hover:bg-[#232c3b] whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                A/B
              </button>
              <button
                type="button"
                onClick={handleResetPreset}
                title="Restaurar valores padrão deste modelo"
                className="inline-flex items-center gap-1 h-8 px-2 rounded-md border border-[#d4dde6] dark:border-[#2a3548] text-[11px] font-semibold text-[#334155] dark:text-[#cbd5e1] hover:bg-[#f1f5f9] dark:hover:bg-[#232c3b] whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Restaurar
              </button>
              <button
                type="button"
                onClick={() => setMobileInspectorOpen(false)}
                aria-label="Fechar painel lateral"
                className="lg:hidden w-8 h-8 rounded-md flex items-center justify-center text-[#53667a] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Search / Filter Bar (Ctrl+K or /) & A/B Comparison Strip (§25.2 / §25.4) */}
          <div className="relative">
            <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-[#d4dde6] dark:border-[#2a3548] bg-[#f8fafc] dark:bg-[#121721]">
              <Search className="w-3.5 h-3.5 text-[#64748b] dark:text-[#94a3b8] shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Buscar preset, era ou aba (Ctrl+K)..."
                aria-label="Buscar modelo, preset de época ou aba do inspetor"
                className="w-full bg-transparent text-xs text-[#17212b] dark:text-[#e6edf5] placeholder:text-[#64748b] dark:placeholder:text-[#8f9fb3] focus:outline-none"
              />
            </div>

            {quickSearch.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-9 z-30 max-h-56 overflow-y-auto rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-lg p-1.5 space-y-1">
                {CHARACTER_PRESETS.filter(
                  (p) =>
                    p.name.toLowerCase().includes(quickSearch.toLowerCase()) ||
                    p.id.toLowerCase().includes(quickSearch.toLowerCase()),
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      handleSelectPreset(preset.id);
                      setQuickSearch('');
                    }}
                    className="w-full px-2.5 py-1.5 rounded text-left text-xs hover:bg-[#edf2f7] dark:hover:bg-[#232c3b] flex items-center justify-between"
                  >
                    <span className="font-semibold text-[#17212b] dark:text-[#e6edf5]">{preset.name}</span>
                    <span className="text-[10px] font-mono-tabular text-[#0f6858] dark:text-[#2dd4bf]">Modelo</span>
                  </button>
                ))}
                {ERA_STYLE_PRESETS.filter(
                  (e) =>
                    e.name.toLowerCase().includes(quickSearch.toLowerCase()) ||
                    e.eraLabel.toLowerCase().includes(quickSearch.toLowerCase()),
                ).map((era) => (
                  <button
                    key={era.id}
                    type="button"
                    onClick={() => {
                      handleUpdateDefinition((draft) => applyEraStyleToDraft(draft, era.id));
                      notify(`Estilo de época aplicado: ${era.name}`);
                      setQuickSearch('');
                    }}
                    className="w-full px-2.5 py-1.5 rounded text-left text-xs hover:bg-[#edf2f7] dark:hover:bg-[#232c3b] flex items-center justify-between"
                  >
                    <span className="font-semibold text-[#17212b] dark:text-[#e6edf5]">{era.name}</span>
                    <span className="text-[10px] font-mono-tabular text-[#64748b] dark:text-[#94a3b8]">{era.eraLabel}</span>
                  </button>
                ))}
                {TABS.filter((t) => t.label.toLowerCase().includes(quickSearch.toLowerCase())).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setQuickSearch('');
                    }}
                    className="w-full px-2.5 py-1.5 rounded text-left text-xs hover:bg-[#edf2f7] dark:hover:bg-[#232c3b] flex items-center justify-between"
                  >
                    <span className="font-semibold text-[#17212b] dark:text-[#e6edf5]">Aba: {tab.label}</span>
                    <span className="text-[10px] text-[#0f6858] dark:text-[#2dd4bf]">Ir</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {snapshots.length > 0 && (
            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                Comparar A/B:
              </span>
              <div className="flex items-center gap-1">
                {snapshots.map((snap) => {
                  const isCurrent = snap.definition.seed === definition.seed && snap.definition.presetId === definition.presetId;
                  return (
                    <button
                      key={snap.id}
                      type="button"
                      onClick={() => {
                        commitDefinition(cloneCharacterDefinition(snap.definition));
                        notify(`Alternado para Snapshot ${snap.slotLabel} (${snap.definition.seed}).`);
                      }}
                      title={`Carregar Snapshot ${snap.slotLabel}: ${snap.definition.name} (${snap.definition.seed})`}
                      className={`h-6 px-2 rounded text-[11px] font-mono-tabular font-bold transition-colors ${
                        isCurrent
                          ? 'bg-[#0f6858] dark:bg-[#14967f] text-white'
                          : 'border border-[#cbd5e1] dark:border-[#334155] text-[#334155] dark:text-[#cbd5e1] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
                      }`}
                    >
                      {snap.slotLabel}·{snap.definition.seed.slice(-4)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </header>

        {/* Accessible Tablist (5 CharsCraft-Style Icon + Label Studio Tabs) */}
        <div
          role="tablist"
          aria-label="Seções de personalização"
          className="grid grid-cols-5 border-b border-[#e2e8f0] dark:border-[#242e40] px-1 shrink-0 bg-[#fafcfe] dark:bg-[#141a24]"
        >
          {TABS.map((tab, idx) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                id={`tab-${tab.id}`}
                aria-selected={active}
                aria-controls={`panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative py-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-[#53667a] dark:text-[#8f9fb3] hover:text-[#17212b] dark:hover:text-[#e6edf5]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 inset-x-2 h-0.5 bg-[#0f6858] dark:bg-[#14967f] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Inspector Body */}
        <div
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="flex-1 overflow-y-auto studio-scroll px-4 py-3"
        >
          {activeTab === 'models' && (
            <ModelsTab
              asset={asset}
              recentSeeds={recentSeeds}
              onSelectPreset={handleSelectPreset}
              onApplySeed={(seed) => {
                handleUpdateDefinition((draft) => {
                  draft.seed = seed;
                });
                notify(`Semente ${seed} aplicada.`);
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'anatomy' && (
            <AnatomyTab
              asset={asset}
              lockedKeys={lockedKeys}
              onToggleLock={handleToggleLock}
              onUpdateDefinition={(updater) => handleUpdateDefinition(updater)}
            />
          )}

          {activeTab === 'face' && (
            <FaceTab
              asset={asset}
              lockedKeys={lockedKeys}
              onToggleLock={handleToggleLock}
              onUpdateDefinition={(updater) => handleUpdateDefinition(updater)}
              onCameraPreset={handleCameraPreset}
              onTriggerBlink={() => viewportRef.current?.triggerBlink()}
            />
          )}

          {activeTab === 'style' && (
            <StyleTab
              asset={asset}
              lockedKeys={lockedKeys}
              onToggleLock={handleToggleLock}
              onUpdateDefinition={(updater) => handleUpdateDefinition(updater)}
            />
          )}

          {activeTab === 'visual' && (
            <VisualTab
              asset={asset}
              lockedKeys={lockedKeys}
              onToggleLock={handleToggleLock}
              onUpdateDefinition={(updater) => handleUpdateDefinition(updater)}
              onSelectModelingTier={handleSelectModelingTier}
            />
          )}
        </div>

        {/* Compact Mobile Animation Strip inside Drawer */}
        <div className="md:hidden px-4 py-2.5 border-t border-[#e2e8f0] dark:border-[#242e40] flex items-center justify-between gap-1 bg-[#fafcfe] dark:bg-[#141a24]">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pausar animação' : 'Reproduzir animação'}
            className="w-8 h-8 rounded-md flex items-center justify-center bg-[#0f6858]/10 text-[#0f6858] dark:text-[#2dd4bf]"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <div className="flex items-center gap-1 overflow-x-auto">
            {CLIPS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setClipId(c.id)}
                className={`h-8 px-2 rounded text-[11px] font-semibold ${
                  clipId === c.id
                    ? 'bg-[#0f6858] text-white'
                    : 'text-[#4f6275] dark:text-[#9aa9bc]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Dialogs */}
      <ExportDialog
        open={exportOpen}
        asset={asset}
        onClose={() => setExportOpen(false)}
        onImportRecipe={(def) => commitDefinition(def)}
        onNotify={notify}
        onCaptureScreenshot={(opts) => handleScreenshot(opts)}
      />

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
};
