import React, { useState } from 'react';
import { GitBranch, Minus, Plus } from 'lucide-react';
import type { BuiltCharacterAsset, CharacterDefinition, LegStyle } from '../../domain/types';
import { BODY_COMPOSITION_PRESETS } from '../../morphology/anatomicalSurface';
import {
  hasExtraArmPair,
  hasHornPair,
  hasTailNode,
  toggleExtraArmPair,
  toggleHornPair,
  toggleTailNode,
} from '../../morphology/graph';
import { SectionGroup, SelectControl, SliderControl } from '../components/StudioControls';

interface AnatomyTabProps {
  asset: BuiltCharacterAsset;
  lockedKeys: ReadonlySet<string>;
  onToggleLock: (key: string) => void;
  onUpdateDefinition: (updater: (draft: CharacterDefinition) => void, label: string) => void;
}

const LEG_STYLE_OPTIONS: Array<{ value: LegStyle; label: string }> = [
  { value: 'plantigrade', label: 'Plantígrada (Humana)' },
  { value: 'digitigrade', label: 'Digitígrada (Fera / Minotauro)' },
];

export const AnatomyTab: React.FC<AnatomyTabProps> = ({
  asset,
  lockedKeys,
  onToggleLock,
  onUpdateDefinition,
}) => {
  const def = asset.definition;
  const p = def.proportions;
  const [selectedNodeId, setSelectedNodeId] = useState<string>('torso_main');

  const extraArmsActive = hasExtraArmPair(def.nodes);
  const hornsActive = hasHornPair(def.nodes);
  const tailActive = hasTailNode(def.nodes);

  const selectedNode = def.nodes.find((n) => n.id === selectedNodeId) ?? def.nodes[0];

  const updateProp = (key: keyof CharacterDefinition['proportions'], val: number) => {
    onUpdateDefinition((draft) => {
      draft.proportions[key] = val;
    }, `Ajuste de ${key}`);
  };

  const updateSelectedNodeParam = (paramKey: string, val: number) => {
    if (!selectedNode) return;
    onUpdateDefinition((draft) => {
      const target = draft.nodes.find((n) => n.id === selectedNode.id);
      if (target) {
        target.parameters[paramKey] = val;
        if (target.mirrorPartnerId) {
          const mirror = draft.nodes.find((n) => n.id === target.mirrorPartnerId);
          if (mirror) mirror.parameters[paramKey] = val;
        }
      }
    }, `Ajuste no nó ${selectedNode.label}`);
  };

  return (
    <div className="space-y-1">
      {/* Interactive Typed Morphology Graph (ADR-01) */}
      <SectionGroup
        title="Grafo Morfológico (ADR-01)"
        subtitle={`${def.nodes.length} nós · ${asset.morphology.sockets.length} sockets · ${asset.skeleton.bones.length} ossos`}
        defaultOpen={true}
      >
        {/* Modular Limb / Appendage Toggles */}
        <div className="grid grid-cols-1 gap-1.5 mb-2.5 mt-1">
          <button
            type="button"
            onClick={() =>
              onUpdateDefinition((draft) => {
                draft.nodes = toggleExtraArmPair(draft.nodes, !extraArmsActive);
              }, extraArmsActive ? 'Remover par extra de braços' : 'Adicionar 4 braços')
            }
            aria-pressed={extraArmsActive}
            className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center justify-between transition-colors ${
              extraArmsActive
                ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf]'
                : 'border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#2c3b4a] dark:text-[#cbd5e1] hover:border-[#94a3b8]'
            }`}
          >
            <span>Par extra de braços (4 braços)</span>
            {extraArmsActive ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                onUpdateDefinition((draft) => {
                  draft.nodes = toggleHornPair(draft.nodes, !hornsActive);
                }, hornsActive ? 'Remover chifres' : 'Adicionar chifres')
              }
              aria-pressed={hornsActive}
              className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center justify-between transition-colors ${
                hornsActive
                  ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf]'
                  : 'border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#2c3b4a] dark:text-[#cbd5e1] hover:border-[#94a3b8]'
              }`}
            >
              <span>Chifres</span>
              {hornsActive ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateDefinition((draft) => {
                  draft.nodes = toggleTailNode(draft.nodes, !tailActive);
                }, tailActive ? 'Remover cauda' : 'Adicionar cauda')
              }
              aria-pressed={tailActive}
              className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center justify-between transition-colors ${
                tailActive
                  ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf]'
                  : 'border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#2c3b4a] dark:text-[#cbd5e1] hover:border-[#94a3b8]'
              }`}
            >
              <span>Cauda</span>
              {tailActive ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Node Tree List */}
        <div
          role="listbox"
          aria-label="Árvore de nós anatômicos"
          className="rounded-md border border-[#d4dde6] dark:border-[#2a3548] divide-y divide-[#e2e8f0] dark:divide-[#242e40] max-h-44 overflow-y-auto studio-scroll bg-[#f8fafc] dark:bg-[#121822]"
        >
          {def.nodes.map((node) => {
            const isSelected = selectedNode?.id === node.id;
            const boneCount = asset.skeleton.bones.filter((b) => b.nodeId === node.id).length;
            return (
              <button
                key={node.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => setSelectedNodeId(node.id)}
                className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                  isSelected
                    ? 'bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf] font-semibold'
                    : 'text-[#2c3b4a] dark:text-[#cbd5e1] hover:bg-[#eef2f6] dark:hover:bg-[#1d2534]'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <GitBranch className="w-3 h-3 shrink-0 opacity-70" />
                  <span className="truncate">{node.label}</span>
                </span>
                <span className="font-mono-tabular text-[10px] text-[#55687c] dark:text-[#8f9fb3] shrink-0">
                  {node.parentConnection ? node.parentConnection.socketId.split(':')[1] : 'raiz'} ·{' '}
                  {boneCount}b
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Node Local Parameters (espels mirror partner automatically) */}
        {selectedNode &&
          (selectedNode.family === 'arm' ||
            selectedNode.family === 'horn' ||
            selectedNode.family === 'tail') && (
            <div className="mt-2 p-2 rounded-md border border-[#dce4ec] dark:border-[#2a3548] bg-white dark:bg-[#1a2230]">
              <div className="text-[11px] font-semibold text-[#17212b] dark:text-[#e6edf5] mb-1">
                Nó selecionado: {selectedNode.label}
                {selectedNode.mirrorPartnerId ? ' (espelhado)' : ''}
              </div>
              <SliderControl
                label="Comprimento local"
                value={selectedNode.parameters.lengthScale ?? 1.0}
                min={0.65}
                max={1.45}
                step={0.02}
                unit="×"
                defaultValue={1.0}
                onChange={(v) => updateSelectedNodeParam('lengthScale', v)}
              />
              <SliderControl
                label="Espessura local"
                value={selectedNode.parameters.thicknessScale ?? 1.0}
                min={0.65}
                max={1.45}
                step={0.02}
                unit="×"
                defaultValue={1.0}
                onChange={(v) => updateSelectedNodeParam('thicknessScale', v)}
              />
            </div>
          )}
      </SectionGroup>

      {/* General Proportions & Independent Body Composition (R7) */}
      <SectionGroup title="Dimensões e Silhueta" defaultOpen={true}>
        <div className="mb-2.5">
          <div className="text-[11px] font-medium text-[#4f6275] dark:text-[#9aa9bc] mb-1.5">
            Composição corporal
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BODY_COMPOSITION_PRESETS.map((preset) => {
              const isMatch =
                Math.abs((p.adiposeVolume ?? 0.2) - (preset.patch.adiposeVolume ?? 0.2)) < 0.05 &&
                Math.abs((p.abdomenProjection ?? 0.15) - (preset.patch.abdomenProjection ?? 0.15)) < 0.06 &&
                Math.abs(p.musculature - (preset.patch.musculature ?? p.musculature)) < 0.08;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.shortDesc}
                  aria-pressed={isMatch}
                  onClick={() =>
                    onUpdateDefinition((draft) => {
                      Object.assign(draft.proportions, preset.patch);
                    }, `Composição: ${preset.label}`)
                  }
                  className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                    isMatch
                      ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf]'
                      : 'border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] text-[#2c3b4a] dark:text-[#cbd5e1] hover:border-[#94a3b8]'
                  }`}
                >
                  <span className="block text-[11px] font-semibold leading-tight">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <SliderControl
          label="Altura total"
          value={p.height}
          min={1.05}
          max={2.35}
          step={0.02}
          unit=" m"
          defaultValue={1.76}
          lockKey="proportions.height"
          locked={lockedKeys.has('proportions.height')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('height', v)}
        />
        <SliderControl
          label="Escala da cabeça (Chibi/Heroico)"
          value={p.headScale}
          min={0.75}
          max={1.95}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          lockKey="proportions.headScale"
          locked={lockedKeys.has('proportions.headScale')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('headScale', v)}
        />
        <SliderControl
          label="Musculatura"
          value={p.musculature}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.35}
          lockKey="proportions.musculature"
          locked={lockedKeys.has('proportions.musculature')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('musculature', v)}
        />
        <SliderControl
          label="Volume adiposo"
          value={p.adiposeVolume ?? 0.2}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.2}
          lockKey="proportions.adiposeVolume"
          locked={lockedKeys.has('proportions.adiposeVolume')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('adiposeVolume', v)}
        />
        <SliderControl
          label="Projeção abdominal"
          value={p.abdomenProjection ?? 0.15}
          min={0}
          max={1.5}
          step={0.05}
          defaultValue={0.15}
          lockKey="proportions.abdomenProjection"
          locked={lockedKeys.has('proportions.abdomenProjection')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('abdomenProjection', v)}
        />
        <SliderControl
          label="Inclinação postural"
          value={p.postureLean}
          min={-0.15}
          max={0.3}
          step={0.02}
          defaultValue={0.03}
          onChange={(v) => updateProp('postureLean', v)}
        />
      </SectionGroup>

      {/* Torso & Limb Proportions */}
      <SectionGroup title="Tronco e Membros" defaultOpen={true}>
        <SliderControl
          label="Comprimento do pescoço"
          value={p.neckLength}
          min={0.65}
          max={1.45}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => updateProp('neckLength', v)}
        />
        <SliderControl
          label="Espessura do pescoço"
          value={p.neckThickness}
          min={0.7}
          max={1.45}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => updateProp('neckThickness', v)}
        />
        <SliderControl
          label="Largura dos ombros"
          value={p.shoulderWidth}
          min={0.7}
          max={1.6}
          step={0.02}
          unit="×"
          defaultValue={1.04}
          lockKey="proportions.shoulderWidth"
          locked={lockedKeys.has('proportions.shoulderWidth')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('shoulderWidth', v)}
        />
        <SliderControl
          label="Profundidade do tórax"
          value={p.chestDepth}
          min={0.7}
          max={1.5}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          lockKey="proportions.chestDepth"
          locked={lockedKeys.has('proportions.chestDepth')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('chestDepth', v)}
        />
        <SliderControl
          label="Volume peitoral / busto"
          value={p.chestBust}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.2}
          onChange={(v) => updateProp('chestBust', v)}
        />
        <SliderControl
          label="Cintura"
          value={p.waistWidth}
          min={0.65}
          max={1.4}
          step={0.02}
          unit="×"
          defaultValue={0.92}
          lockKey="proportions.waistWidth"
          locked={lockedKeys.has('proportions.waistWidth')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('waistWidth', v)}
        />
        <SliderControl
          label="Largura do quadril"
          value={p.hipWidth}
          min={0.75}
          max={1.4}
          step={0.02}
          unit="×"
          defaultValue={0.98}
          lockKey="proportions.hipWidth"
          locked={lockedKeys.has('proportions.hipWidth')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('hipWidth', v)}
        />
        <SliderControl
          label="Comprimento dos braços"
          value={p.armLength}
          min={0.7}
          max={1.4}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          lockKey="proportions.armLength"
          locked={lockedKeys.has('proportions.armLength')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('armLength', v)}
        />
        <SliderControl
          label="Espessura dos braços"
          value={p.armThickness}
          min={0.7}
          max={1.55}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          lockKey="proportions.armThickness"
          locked={lockedKeys.has('proportions.armThickness')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('armThickness', v)}
        />
        <SliderControl
          label="Tamanho das mãos"
          value={p.handScale}
          min={0.75}
          max={1.4}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => updateProp('handScale', v)}
        />
        <SliderControl
          label="Comprimento das pernas"
          value={p.legLength}
          min={0.6}
          max={1.3}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          lockKey="proportions.legLength"
          locked={lockedKeys.has('proportions.legLength')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('legLength', v)}
        />
        <SliderControl
          label="Espessura das pernas"
          value={p.legThickness}
          min={0.7}
          max={1.5}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          lockKey="proportions.legThickness"
          locked={lockedKeys.has('proportions.legThickness')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('legThickness', v)}
        />
        <SliderControl
          label="Tamanho dos pés"
          value={p.footScale}
          min={0.75}
          max={1.4}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => updateProp('footScale', v)}
        />
        <SelectControl
          label="Postura das pernas"
          value={def.style.legStyle}
          options={LEG_STYLE_OPTIONS}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.legStyle = val;
            }, 'Alterar postura das pernas')
          }
        />
      </SectionGroup>
    </div>
  );
};
