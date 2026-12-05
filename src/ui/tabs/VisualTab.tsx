import React from 'react';
import { Check, Lock, RotateCcw, Unlock } from 'lucide-react';
import { applyEraStyleToDraft, ERA_STYLE_PRESETS } from '../../domain/eraStyles';
import { MODELING_TIER_LIST } from '../../domain/profiles';
import type {
  AtlasResolution,
  BuiltCharacterAsset,
  CharacterDefinition,
  ColorPalette,
  ModelingTierId,
  RetroDitherMode,
} from '../../domain/types';
import { CLOTH_PATTERN_OPTIONS } from '../components/ItemStyleControls';
import {
  AtlasPreviewCanvas,
  SectionGroup,
  SelectControl,
  SliderControl,
  ToggleControl,
} from '../components/StudioControls';

interface VisualTabProps {
  asset: BuiltCharacterAsset;
  lockedKeys: ReadonlySet<string>;
  onToggleLock: (key: string) => void;
  onUpdateDefinition: (updater: (draft: CharacterDefinition) => void, label: string) => void;
  onSelectModelingTier?: (tierId: ModelingTierId) => void;
}

const ATLAS_SIZES: Array<{ value: '64' | '128' | '256' | '512' | '1024'; label: string }> = [
  { value: '64', label: '64 × 64 (PS1 Ultra Low)' },
  { value: '128', label: '128 × 128 (PS1 Horror)' },
  { value: '256', label: '256 × 256 (PS1 Autêntico)' },
  { value: '512', label: '512 × 512 (N64 / Dreamcast)' },
  { value: '1024', label: '1024 × 1024 (Retrô HD · Quake/HL1)' },
];

const DITHER_MODE_OPTIONS: Array<{ value: RetroDitherMode; label: string }> = [
  { value: 'bayer4x4', label: 'Bayer 4×4 (Ordenado clássico)' },
  { value: 'ps1_hw4x4', label: 'PS1 GPU 4×4 (Hardware -4..+3)' },
];

const PALETTE_FIELDS: Array<{ key: keyof ColorPalette; label: string }> = [
  { key: 'skin', label: 'Pele / Base' },
  { key: 'skinShadow', label: 'Sombra Pele' },
  { key: 'primaryCloth', label: 'Tecido Princ.' },
  { key: 'secondaryCloth', label: 'Tecido Sec.' },
  { key: 'clothTrim', label: 'Bordado / Trim' },
  { key: 'hair', label: 'Cabelo / Crina' },
  { key: 'eyebrow', label: 'Sobrancelha' },
  { key: 'eye', label: 'Íris Esq.' },
  { key: 'eyeSecondary', label: 'Íris Dir.' },
  { key: 'sclera', label: 'Esclera' },
  { key: 'lip', label: 'Lábios' },
  { key: 'makeup', label: 'Pintura / Runas' },
  { key: 'metal', label: 'Metal / Placa' },
  { key: 'accent', label: 'Couro / Chifre' },
];

const QUICK_PALETTES: Array<{ name: string; swatch: string; colors: Partial<ColorPalette> }> = [
  {
    name: 'JRPG Real',
    swatch: '#2a5a7c',
    colors: {
      primaryCloth: '#2a5a7c',
      secondaryCloth: '#2c3242',
      clothTrim: '#dfb868',
      metal: '#b4c4d4',
      accent: '#7c4c2e',
    },
  },
  {
    name: 'Floresta',
    swatch: '#3a6845',
    colors: {
      primaryCloth: '#3a6845',
      secondaryCloth: '#483b2c',
      clothTrim: '#c8a662',
      metal: '#96a298',
      accent: '#6b4226',
    },
  },
  {
    name: 'Carmesim',
    swatch: '#8c2834',
    colors: {
      primaryCloth: '#8c2834',
      secondaryCloth: '#26242c',
      clothTrim: '#e0b868',
      metal: '#aab0bc',
      accent: '#4a2824',
    },
  },
  {
    name: 'Arcano',
    swatch: '#383072',
    colors: {
      primaryCloth: '#383072',
      secondaryCloth: '#221e38',
      clothTrim: '#e2bc64',
      metal: '#b8aec8',
      accent: '#5c3c28',
    },
  },
  {
    name: 'Noir 90s',
    swatch: '#2d333c',
    colors: {
      primaryCloth: '#2d333c',
      secondaryCloth: '#1c2026',
      clothTrim: '#8b96a6',
      metal: '#8894a4',
      accent: '#543c2c',
    },
  },
  {
    name: 'Valquíria',
    swatch: '#d6d4de',
    colors: {
      primaryCloth: '#d6d4de',
      secondaryCloth: '#2a3454',
      clothTrim: '#e5be62',
      metal: '#cdd6e4',
      accent: '#6c4836',
    },
  },
];

export const VisualTab: React.FC<VisualTabProps> = ({
  asset,
  lockedKeys,
  onToggleLock,
  onUpdateDefinition,
  onSelectModelingTier,
}) => {
  const vis = asset.definition.visual;
  const shader = vis.shader;
  const paletteLocked = lockedKeys.has('visual.palette');
  const activeTierId = asset.modelingTier.id;
  const budgetPct = Math.min(
    100,
    Math.round((asset.mesh.triangleCount / asset.modelingTier.triangleBudgetMax) * 100),
  );

  return (
    <div className="space-y-1">
      {/* 0. Modeling Category / Triangle Budget Tier */}
      <SectionGroup
        title="Categoria de Modelagem"
        subtitle={`${asset.modelingTier.shortLabel} · ${asset.mesh.triangleCount} / ${asset.modelingTier.triangleBudgetMax} tris`}
        defaultOpen={true}
      >
        <div className="space-y-1.5 mt-1">
          {MODELING_TIER_LIST.map((tier) => {
            const active = tier.id === activeTierId;
            return (
              <button
                key={tier.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (onSelectModelingTier) {
                    onSelectModelingTier(tier.id);
                  } else {
                    onUpdateDefinition((draft) => {
                      draft.visual.modelingTier = tier.id;
                      draft.visual.topologyDetail = tier.topologyDetail;
                      draft.visual.atlasResolution = tier.defaultAtlasResolution;
                    }, `Categoria de modelagem: ${tier.shortLabel}`);
                  }
                }}
                className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                  active
                    ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/8 dark:bg-[#14967f]/16'
                    : 'border-[#dce4ec] dark:border-[#2a3548] bg-white dark:bg-[#18202c] hover:border-[#94a3b8] dark:hover:border-[#475569]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#17212b] dark:text-[#e6edf5]">
                    {tier.name}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] font-mono-tabular font-semibold text-[#0f6858] dark:text-[#2dd4bf]">
                    ≤ {tier.triangleBudgetMax.toLocaleString('pt-BR')} tris
                    {active && <Check className="w-3.5 h-3.5" />}
                  </span>
                </div>
                <p className="text-[11px] text-[#53667a] dark:text-[#94a3b8] mt-0.5 leading-snug">
                  {tier.description}
                </p>
              </button>
            );
          })}

          <div className="pt-1">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#475569] dark:text-[#94a3b8] mb-1">
              <span>Uso de triângulos ({asset.modelingTier.shortLabel})</span>
              <span
                className={
                  asset.mesh.triangleCount > asset.modelingTier.triangleBudgetMax
                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                    : 'text-[#0f6858] dark:text-[#2dd4bf] font-semibold'
                }
              >
                {asset.mesh.triangleCount.toLocaleString('pt-BR')} /{' '}
                {asset.modelingTier.triangleBudgetMax.toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[#e2e8f0] dark:bg-[#242e40] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  asset.mesh.triangleCount > asset.modelingTier.triangleBudgetMax
                    ? 'bg-amber-500'
                    : 'bg-[#0f6858] dark:bg-[#14967f]'
                }`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
          </div>
        </div>
      </SectionGroup>

      {/* 1. Live Texture Atlas, Pattern & Material Detail */}
      <SectionGroup title="Atlas Procedural e Materiais" defaultOpen={true}>
        <div className="mt-1 space-y-2">
          <AtlasPreviewCanvas atlas={asset.atlas} />

          <SelectControl
            label="Padrão global de tecido / armadura"
            value={vis.clothPattern}
            options={CLOTH_PATTERN_OPTIONS}
            lockKey="visual.clothPattern"
            locked={lockedKeys.has('visual.clothPattern')}
            onToggleLock={onToggleLock}
            onChange={(val) =>
              onUpdateDefinition((draft) => {
                draft.visual.clothPattern = val;
              }, 'Padrão global de tecido')
            }
          />

          {Object.keys(vis.materials ?? {}).length > 0 && (
            <div className="flex items-center justify-between gap-2 p-2 rounded-md border border-[#0f6858]/30 dark:border-[#14967f]/40 bg-[#f4faf8] dark:bg-[#132225] text-[11px]">
              <span className="text-[#1e2c3a] dark:text-[#d5e4e2]">
                {Object.keys(vis.materials ?? {}).length} peça(s) com estilo individual
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateDefinition((draft) => {
                    draft.visual.materials = {};
                  }, 'Sincronizar peças com paleta global')
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#0f6858]/40 dark:border-[#2dd4bf]/40 text-[#0f6858] dark:text-[#2dd4bf] font-semibold text-[10px] hover:bg-[#0f6858]/10 shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                Sincronizar
              </button>
            </div>
          )}

          <SliderControl
            label="Detalhe da trama / textura"
            value={vis.fabricDetail}
            min={0}
            max={1}
            step={0.05}
            defaultValue={0.65}
            onChange={(val) =>
              onUpdateDefinition((draft) => {
                draft.visual.fabricDetail = val;
              }, 'Detalhe da trama')
            }
          />

          <SliderControl
            label="Desgaste e sujeira (Weathering)"
            value={vis.weathering}
            min={0}
            max={1}
            step={0.05}
            defaultValue={0.18}
            onChange={(val) =>
              onUpdateDefinition((draft) => {
                draft.visual.weathering = val;
              }, 'Desgaste e sujeira')
            }
          />

          <SliderControl
            label="Grão e textura de pele"
            value={vis.skinDetail}
            min={0}
            max={1}
            step={0.05}
            defaultValue={0.45}
            onChange={(val) =>
              onUpdateDefinition((draft) => {
                draft.visual.skinDetail = val;
              }, 'Detalhe de pele')
            }
          />

          <SelectControl
            label="Resolução do atlas"
            value={String(vis.atlasResolution) as '64' | '128' | '256' | '512' | '1024'}
            options={ATLAS_SIZES}
            onChange={(val) =>
              onUpdateDefinition((draft) => {
                draft.visual.atlasResolution = Number(val) as AtlasResolution;
              }, 'Resolução do atlas')
            }
          />
        </div>
      </SectionGroup>

      {/* 2. Full 14-Color Semantic Palette + Quick Themes */}
      <SectionGroup title="Paleta Semântica (14 cores)" defaultOpen={true}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] text-[#53667a] dark:text-[#8f9fb3]">
            Pintura por região no atlas
          </span>
          <button
            type="button"
            onClick={() => onToggleLock('visual.palette')}
            aria-pressed={paletteLocked}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
              paletteLocked
                ? 'text-[#0f6858] dark:text-[#2dd4bf] bg-[#0f6858]/10 dark:bg-[#14967f]/20'
                : 'text-[#4f6275] dark:text-[#9aa9bc] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
            }`}
          >
            {paletteLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            {paletteLocked ? 'Paleta travada' : 'Travar paleta'}
          </button>
        </div>

        {/* Quick Cloth Theme Chips */}
        <div className="grid grid-cols-3 gap-1.5 mb-2.5">
          {QUICK_PALETTES.map((theme) => (
            <button
              key={theme.name}
              type="button"
              disabled={paletteLocked}
              onClick={() =>
                onUpdateDefinition((draft) => {
                  Object.assign(draft.visual.palette, theme.colors);
                }, `Tema de cor: ${theme.name}`)
              }
              className="h-7 px-1.5 rounded border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1b2230] text-[10px] font-medium text-[#2c3b4a] dark:text-[#cbd5e1] flex items-center gap-1.5 hover:border-[#0f6858] dark:hover:border-[#14967f] disabled:opacity-45 transition-colors"
            >
              <span
                className="w-3 h-3 rounded-sm shrink-0 border border-black/20"
                style={{ backgroundColor: theme.swatch }}
              />
              <span className="truncate">{theme.name}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {PALETTE_FIELDS.map((field) => (
            <label
              key={field.key}
              className={`flex items-center gap-2 p-1.5 rounded-md border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] ${
                paletteLocked ? 'opacity-55' : ''
              }`}
            >
              <input
                type="color"
                value={vis.palette[field.key]}
                disabled={paletteLocked}
                onChange={(e) => {
                  const nextColor = e.target.value;
                  onUpdateDefinition((draft) => {
                    draft.visual.palette[field.key] = nextColor;
                  }, `Cor de ${field.label}`);
                }}
                className="w-5 h-5 rounded border-0 bg-transparent shrink-0"
              />
              <span className="min-w-0">
                <span className="block text-[11px] font-medium text-[#17212b] dark:text-[#e6edf5] truncate">
                  {field.label}
                </span>
                <span className="block font-mono-tabular text-[10px] text-[#55687c] dark:text-[#8f9fb3] uppercase">
                  {vis.palette[field.key]}
                </span>
              </span>
            </label>
          ))}
        </div>
      </SectionGroup>

      {/* 2B. Curated Era Styles from Dossier §21 */}
      <SectionGroup
        title="Estilos por Época (§21)"
        subtitle="17 linguagens retrô (paleta, shader e mipmaps)"
        defaultOpen={false}
      >
        <div className="grid grid-cols-2 gap-1.5 mt-1" role="group" aria-label="Estilos por época retrô">
          {ERA_STYLE_PRESETS.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() =>
                onUpdateDefinition((draft) => {
                  applyEraStyleToDraft(draft, style.id, {
                    applyPalette: !paletteLocked,
                    applyHeadsTall: false,
                  });
                }, `Estilo de época: ${style.name}`)
              }
              className="text-left p-2 rounded-md border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] hover:border-[#0f6858] dark:hover:border-[#14967f] transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/20"
                  style={{ backgroundColor: style.swatch }}
                />
                <span className="text-[11px] font-semibold text-[#17212b] dark:text-[#e6edf5] truncate">
                  {style.name}
                </span>
              </div>
              <span className="block text-[9.5px] text-[#55687c] dark:text-[#8f9fb3] truncate mt-0.5">
                {style.eraLabel}
              </span>
            </button>
          ))}
        </div>
      </SectionGroup>

      {/* 3. Independent Retro Pipeline (ADR-03) */}
      <SectionGroup
        title="Pipeline Retrô (ADR-03)"
        subtitle={shader.enabled ? 'Camadas independentes ativas' : 'Desativado — modo Gate limpo'}
        defaultOpen={false}
      >
        <ToggleControl
          label="Ativar efeitos de hardware retrô"
          description="Desligue para verificar a silhueta e pintura pura (Gate crítico ADR-03)."
          checked={shader.enabled}
          onChange={(checked) =>
            onUpdateDefinition((draft) => {
              draft.visual.shader.enabled = checked;
            }, checked ? 'Ativar pipeline retrô' : 'Desativar efeitos retrô (Gate)')
          }
        />

        <div className="pl-2 border-l-2 border-[#dce4ec] dark:border-[#2a3548] space-y-0.5 mt-1">
          <ToggleControl
            label="Cel-Shading + Contorno Invertido (§21.7)"
            description="Sombra toon em 3 degraus e casca de contorno back-face."
            checked={Boolean(shader.celShading)}
            disabled={!shader.enabled}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.celShading = checked;
                if (checked && draft.visual.shader.celOutlineWidth === undefined) {
                  draft.visual.shader.celOutlineWidth = 0.0085;
                }
              }, 'Alternar Cel-Shading')
            }
          />

          <ToggleControl
            label="Vertex Snap (grade PS1)"
            description="Quantização de vértices em espaço de tela."
            checked={shader.vertexSnap}
            disabled={!shader.enabled}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.vertexSnap = checked;
              }, 'Alternar Vertex Snap')
            }
          />

          {shader.enabled && shader.vertexSnap && (
            <SliderControl
              label="Grade virtual horizontal"
              value={shader.snapGridX}
              min={160}
              max={640}
              step={40}
              unit=" px"
              defaultValue={320}
              onChange={(val) =>
                onUpdateDefinition((draft) => {
                  draft.visual.shader.snapGridX = val;
                  draft.visual.shader.snapGridY = Math.round(val * 0.75);
                }, 'Resolução da grade Vertex Snap')
              }
            />
          )}

          <ToggleControl
            label="Mapeamento UV afim"
            description="Distorção sutil sem correção de perspectiva."
            checked={shader.affineUv}
            disabled={!shader.enabled}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.affineUv = checked;
                if (checked && draft.visual.shader.affineStrength < 0.1) {
                  draft.visual.shader.affineStrength = 0.45;
                }
              }, 'Alternar UV afim')
            }
          />

          {shader.enabled && shader.affineUv && (
            <SliderControl
              label="Intensidade UV afim"
              value={shader.affineStrength}
              min={0.1}
              max={1.0}
              step={0.05}
              defaultValue={0.45}
              onChange={(val) =>
                onUpdateDefinition((draft) => {
                  draft.visual.shader.affineStrength = val;
                }, 'Intensidade UV afim')
              }
            />
          )}

          <ToggleControl
            label="Quantização 15-bit (RGB555)"
            description="Redução para 32 níveis por canal de cor."
            checked={shader.colorQuantize15Bit}
            disabled={!shader.enabled}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.colorQuantize15Bit = checked;
              }, 'Alternar 15-bit')
            }
          />

          <ToggleControl
            label="Dithering 4×4 (RGB555)"
            description="Atenua bandas de cor na quantização 15-bit."
            checked={shader.bayerDither}
            disabled={!shader.enabled || !shader.colorQuantize15Bit}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.bayerDither = checked;
              }, 'Alternar dithering 4×4')
            }
          />

          {shader.enabled && shader.colorQuantize15Bit && shader.bayerDither && (
            <SelectControl
              label="Matriz de dithering"
              value={shader.ditherMode ?? 'bayer4x4'}
              options={DITHER_MODE_OPTIONS}
              onChange={(val) =>
                onUpdateDefinition((draft) => {
                  draft.visual.shader.ditherMode = val;
                }, 'Matriz de dithering')
              }
            />
          )}

          <ToggleControl
            label="Filtro Nearest (texel nítido)"
            checked={shader.nearestFilter}
            disabled={!shader.enabled}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.nearestFilter = checked;
              }, 'Alternar filtro nearest')
            }
          />

          <ToggleControl
            label="Mipmaps de textura (§23.1)"
            description={
              asset.atlas.hasAlphaCutout
                ? 'Forçado OFF em malhas com alpha-cutout 1-bit.'
                : 'OFF no PS1/Saturn; ON no N64/Dreamcast para reduzir shimmer.'
            }
            checked={asset.atlas.hasAlphaCutout ? false : (shader.mipmaps ?? !shader.nearestFilter)}
            disabled={!shader.enabled || asset.atlas.hasAlphaCutout}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.mipmaps = checked;
              }, 'Alternar mipmaps')
            }
          />

          <ToggleControl
            label="Sombreamento facetado (Flat)"
            checked={shader.flatShading}
            disabled={!shader.enabled}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.flatShading = checked;
              }, 'Alternar sombreamento facetado')
            }
          />

          <ToggleControl
            label="Neblina de distância (Horror)"
            checked={shader.distanceFog}
            disabled={!shader.enabled}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.distanceFog = checked;
              }, 'Alternar neblina')
            }
          />

          {shader.enabled && shader.distanceFog && (
            <>
              <SliderControl
                label="Densidade da neblina"
                value={shader.fogDensity}
                min={0.02}
                max={0.25}
                step={0.01}
                defaultValue={0.14}
                onChange={(val) =>
                  onUpdateDefinition((draft) => {
                    draft.visual.shader.fogDensity = val;
                  }, 'Densidade da neblina')
                }
              />
              <SliderControl
                label="Início da neblina"
                value={shader.fogNear ?? 2.6}
                min={0.8}
                max={6.0}
                step={0.2}
                unit=" m"
                defaultValue={2.6}
                onChange={(val) =>
                  onUpdateDefinition((draft) => {
                    draft.visual.shader.fogNear = val;
                  }, 'Início da neblina')
                }
              />
            </>
          )}
        </div>
      </SectionGroup>
    </div>
  );
};
