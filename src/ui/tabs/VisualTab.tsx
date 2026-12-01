import React from 'react';
import { Lock, Unlock } from 'lucide-react';
import type {
  BuiltCharacterAsset,
  CharacterDefinition,
  ColorPalette,
  TopologyDetailLevel,
} from '../../domain/types';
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
}

const ATLAS_SIZES: Array<{ value: '64' | '128' | '256' | '512'; label: string }> = [
  { value: '64', label: '64 × 64 (PS1 Ultra Low)' },
  { value: '128', label: '128 × 128 (PS1 Autêntico)' },
  { value: '256', label: '256 × 256 (PS1 Estilizado / PC)' },
  { value: '512', label: '512 × 512 (Retrô HD)' },
];

const TOPOLOGY_LEVELS: Array<{ value: TopologyDetailLevel; label: string }> = [
  { value: 'low', label: 'Baixa — PS1 Autêntico (≤950 tris)' },
  { value: 'medium', label: 'Média — Estilizado / PC 1995' },
  { value: 'high', label: 'Alta — Retrô Aprimorado' },
];

const PALETTE_FIELDS: Array<{ key: keyof ColorPalette; label: string }> = [
  { key: 'skin', label: 'Pele / Base' },
  { key: 'skinShadow', label: 'Sombra Pele' },
  { key: 'primaryCloth', label: 'Tecido Princ.' },
  { key: 'secondaryCloth', label: 'Tecido Sec.' },
  { key: 'hair', label: 'Cabelo / Crina' },
  { key: 'eye', label: 'Olhos / Sensor' },
  { key: 'metal', label: 'Metal / Placa' },
  { key: 'accent', label: 'Couro / Chifre' },
];

export const VisualTab: React.FC<VisualTabProps> = ({
  asset,
  lockedKeys,
  onToggleLock,
  onUpdateDefinition,
}) => {
  const vis = asset.definition.visual;
  const shader = vis.shader;
  const paletteLocked = lockedKeys.has('visual.palette');

  return (
    <div className="space-y-1">
      {/* Live Texture Atlas & Resolution */}
      <SectionGroup title="Atlas Procedural e Topologia" defaultOpen={true}>
        <div className="mt-1 space-y-2">
          <AtlasPreviewCanvas atlas={asset.atlas} />

          <SelectControl
            label="Resolução do atlas"
            value={String(vis.atlasResolution) as '64' | '128' | '256' | '512'}
            options={ATLAS_SIZES}
            onChange={(val) =>
              onUpdateDefinition((draft) => {
                draft.visual.atlasResolution = Number(val) as 64 | 128 | 256 | 512;
              }, 'Resolução do atlas')
            }
          />

          <SelectControl
            label="Densidade da malha"
            value={vis.topologyDetail}
            options={TOPOLOGY_LEVELS}
            onChange={(val) =>
              onUpdateDefinition((draft) => {
                draft.visual.topologyDetail = val;
              }, 'Densidade da malha')
            }
          />
        </div>
      </SectionGroup>

      {/* Palette Pickers */}
      <SectionGroup title="Paleta de Cores" defaultOpen={true}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] text-[#53667a] dark:text-[#8f9fb3]">
            Pintura semântica no atlas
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

        <div className="grid grid-cols-2 gap-2">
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
                className="w-6 h-6 rounded border-0 bg-transparent shrink-0"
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

      {/* Independent Retro Pipeline (ADR-03) */}
      <SectionGroup
        title="Pipeline Retrô (ADR-03)"
        subtitle={shader.enabled ? 'Camadas independentes ativas' : 'Desativado — modo Gate limpo'}
        defaultOpen={true}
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
            label="Dithering Bayer 4×4"
            description="Matriz ordenada clássica de PS1."
            checked={shader.bayerDither}
            disabled={!shader.enabled || !shader.colorQuantize15Bit}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.visual.shader.bayerDither = checked;
              }, 'Alternar dithering Bayer')
            }
          />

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
          )}
        </div>
      </SectionGroup>
    </div>
  );
};
