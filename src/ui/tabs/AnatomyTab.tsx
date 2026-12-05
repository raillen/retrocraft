import React, { useState } from 'react';
import { Footprints, GitBranch, Info, Minus, Plus } from 'lucide-react';
import {
  enforceHeadgearConstraints,
  getFootwearRestrictionNote,
  resolveEffectiveFootType,
} from '../../domain/headgearRules';
import {
  WALK_CYCLE_24FPS,
  type BodyPlanId,
  type BuiltCharacterAsset,
  type CharacterDefinition,
  type FootType,
  type LegStyle,
  type WalkPaceId,
} from '../../domain/types';
import { BODY_COMPOSITION_PRESETS } from '../../morphology/anatomicalSurface';
import {
  DEFAULT_HEADS_TALL,
  HEAD_PROPORTION_ARCHETYPES,
  MAX_HEADS_TALL,
  MIN_HEADS_TALL,
} from '../../morphology/proportions';
import {
  applyBodyPlan,
  hasExtraArmPair,
  hasHornPair,
  hasTailNode,
  toggleExtraArmPair,
  toggleHornPair,
  toggleTailNode,
} from '../../morphology/graph';
import { SectionGroup, SelectControl, SliderControl } from '../components/StudioControls';

type NumericProportionKey = Exclude<
  keyof CharacterDefinition['proportions'],
  'bodyPlan' | 'footType' | 'walkPace'
>;

const FOOT_TYPE_OPTIONS: Array<{ id: FootType; label: string; desc: string }> = [
  { id: 'human', label: 'Humano', desc: 'Pé anatômico' },
  { id: 'cloven_hoof', label: 'Pata de Vaca', desc: 'Casco fendido' },
  { id: 'horse_hoof', label: 'Casco de Cavalo', desc: 'Casco sólido' },
  { id: 'avian', label: 'Pata de Ave', desc: '3 dedos + garras' },
  { id: 'webbed', label: 'Pata de Pato', desc: 'Membrana palmada' },
  { id: 'beast_paw', label: 'Pata de Fera', desc: '4 dedos + garras' },
];

const BODY_PLAN_OPTIONS: Array<{ id: BodyPlanId; label: string; desc: string }> = [
  { id: 'biped', label: 'Bípede', desc: '2 pernas' },
  { id: 'centaur', label: 'Centauro', desc: '4 patas equinas' },
  { id: 'arachnid', label: 'Aracnídeo', desc: '8 patas quitinosas' },
  { id: 'serpentine', label: 'Serpentino', desc: 'Cauda longa (Naga)' },
];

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

  const bodyPlan: BodyPlanId = p.bodyPlan ?? 'biped';
  const effectiveFootType = resolveEffectiveFootType(def);
  const footRestrictionNote = getFootwearRestrictionNote(effectiveFootType);
  const footLockedByPlan = bodyPlan !== 'biped';
  const selectedNode = def.nodes.find((n) => n.id === selectedNodeId) ?? def.nodes[0];

  const updateProp = (key: NumericProportionKey, val: number) => {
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
        {/* Body Plan Selector (R13: Biped / Centaur / Arachnid / Serpentine) */}
        <div className="mb-2.5 mt-1">
          <div className="text-[11px] font-medium text-[#4f6275] dark:text-[#9aa9bc] mb-1.5">
            Plano corporal (chassis e locomoção)
          </div>
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Plano corporal">
            {BODY_PLAN_OPTIONS.map((opt) => {
              const active = bodyPlan === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onUpdateDefinition((draft) => {
                      applyBodyPlan(draft, opt.id);
                    }, `Plano corporal: ${opt.label}`)
                  }
                  className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                    active
                      ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf]'
                      : 'border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#2c3b4a] dark:text-[#cbd5e1] hover:border-[#94a3b8]'
                  }`}
                >
                  <span className="block text-[11px] font-semibold leading-tight">{opt.label}</span>
                  <span className="block text-[10px] opacity-75 leading-tight mt-0.5">{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Modular Limb / Appendage Toggles */}
        <div className="grid grid-cols-1 gap-1.5 mb-2.5">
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
        {/* Head-to-Body Proportion Scale (Dossier §04/§14) */}
        <div className="mb-2.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#4f6275] dark:text-[#9aa9bc] mb-1.5">
            <span>Escala em cabeças</span>
            <span className="font-mono-tabular text-[10px] text-[#0f6858] dark:text-[#2dd4bf] font-semibold">
              {asset.morphology.metrics.effectiveHeadsTall.toFixed(1)} cab. reais
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Arquétipos de proporção em cabeças">
            {HEAD_PROPORTION_ARCHETYPES.map((arch) => {
              const currentHeads = p.headsTall ?? DEFAULT_HEADS_TALL;
              const isMatch = Math.abs(currentHeads - arch.headsTall) < 0.2 && Math.abs(p.headScale - 1.0) < 0.12;
              return (
                <button
                  key={arch.id}
                  type="button"
                  title={arch.description}
                  aria-pressed={isMatch}
                  onClick={() =>
                    onUpdateDefinition((draft) => {
                      Object.assign(draft.proportions, arch.patch);
                    }, `Proporção: ${arch.label}`)
                  }
                  className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                    isMatch
                      ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf]'
                      : 'border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] text-[#2c3b4a] dark:text-[#cbd5e1] hover:border-[#94a3b8]'
                  }`}
                >
                  <span className="block text-[11px] font-semibold leading-tight">{arch.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
        <SliderControl
          label="Proporção em cabeças"
          value={p.headsTall ?? DEFAULT_HEADS_TALL}
          min={MIN_HEADS_TALL}
          max={MAX_HEADS_TALL}
          step={0.1}
          unit=" cab."
          defaultValue={DEFAULT_HEADS_TALL}
          lockKey="proportions.headsTall"
          locked={lockedKeys.has('proportions.headsTall')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('headsTall', v)}
        />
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
          label="Ajuste fino da cabeça"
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
          label="Definição do peitoral"
          value={p.chestDefinition ?? 0.25}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.25}
          lockKey="proportions.chestDefinition"
          locked={lockedKeys.has('proportions.chestDefinition')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('chestDefinition', v)}
        />
        <SliderControl
          label="Definição abdominal (gomos)"
          value={p.abDefinition ?? 0.2}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.2}
          lockKey="proportions.abDefinition"
          locked={lockedKeys.has('proportions.abDefinition')}
          onToggleLock={onToggleLock}
          onChange={(v) => updateProp('abDefinition', v)}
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
        <SelectControl
          label="Postura das pernas"
          value={def.style.legStyle}
          options={LEG_STYLE_OPTIONS}
          disabled={bodyPlan === 'arachnid' || bodyPlan === 'serpentine'}
          disabledReason={
            bodyPlan === 'serpentine'
              ? 'Plano serpentino não possui pernas.'
              : bodyPlan === 'arachnid'
                ? 'Plano aracnídeo usa patas quitinosas articuladas.'
                : undefined
          }
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.legStyle = val;
            }, 'Alterar postura das pernas')
          }
        />
        <SelectControl
          label="Cadência de caminhada (24 fps)"
          value={p.walkPace ?? 'normal'}
          options={[
            { value: 'brisk', label: `Rápida (${WALK_CYCLE_24FPS.brisk.framesPerCycle}q · 8q/passo)` },
            { value: 'normal', label: `Normal (${WALK_CYCLE_24FPS.normal.framesPerCycle}q · 12q/passo)` },
            { value: 'slow', label: `Lenta (${WALK_CYCLE_24FPS.slow.framesPerCycle}q · 16q/passo)` },
            { value: 'tired', label: `Pesada / Cansada (${WALK_CYCLE_24FPS.tired.framesPerCycle}q · 20q/passo)` },
          ] as Array<{ value: WalkPaceId; label: string }>}
          lockKey="proportions.walkPace"
          locked={lockedKeys.has('proportions.walkPace')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.proportions.walkPace = val;
            }, `Cadência de caminhada: ${val}`)
          }
        />
      </SectionGroup>

      {/* Modular Animal Feet & Hooves (6 anatomies + per-foot edit controls) */}
      <SectionGroup
        title="Pés e Patas"
        subtitle="6 anatomias · limita calçados automaticamente"
        defaultOpen={true}
      >
        {footLockedByPlan ? (
          <div
            role="status"
            className="my-1.5 p-2 rounded-md border border-[#d4dde6] dark:border-[#2a3548] bg-[#f8fafc] dark:bg-[#141b26] text-[11px] text-[#4f6275] dark:text-[#9aa9bc] flex items-start gap-2"
          >
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              {bodyPlan === 'centaur'
                ? 'O plano Centauro usa cascos equinos nas 4 patas.'
                : bodyPlan === 'arachnid'
                  ? 'O plano Aracnídeo usa pontas quitinosas articuladas.'
                  : 'O plano Serpentino não possui pés.'}
            </span>
          </div>
        ) : (
          <>
            <div className="mb-2 mt-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#4f6275] dark:text-[#9aa9bc] mb-1.5">
                <Footprints className="w-3.5 h-3.5" />
                <span>Tipo de pé / pata</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Tipo de pé ou pata">
                {FOOT_TYPE_OPTIONS.map((opt) => {
                  const active = effectiveFootType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onUpdateDefinition((draft) => {
                          draft.proportions.footType = opt.id;
                          if (draft.style.footwear === 'hooves') {
                            draft.style.footwear = 'none';
                          }
                          enforceHeadgearConstraints(draft);
                        }, `Tipo de pé: ${opt.label}`)
                      }
                      className={`px-2 py-1.5 rounded-md border text-left transition-colors ${
                        active
                          ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf]'
                          : 'border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#2c3b4a] dark:text-[#cbd5e1] hover:border-[#94a3b8]'
                      }`}
                    >
                      <span className="block text-[11px] font-semibold leading-tight">
                        {opt.label}
                      </span>
                      <span className="block text-[10px] opacity-75 leading-tight mt-0.5">
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <SliderControl
              label="Tamanho dos pés / patas"
              value={p.footScale}
              min={0.75}
              max={1.45}
              step={0.03}
              unit="×"
              defaultValue={1.0}
              onChange={(v) => updateProp('footScale', v)}
            />

            {(effectiveFootType === 'cloven_hoof' || effectiveFootType === 'horse_hoof') && (
              <SliderControl
                label="Altura do casco"
                value={p.hoofHeight ?? 1.0}
                min={0.65}
                max={1.5}
                step={0.05}
                unit="×"
                defaultValue={1.0}
                onChange={(v) => updateProp('hoofHeight', v)}
              />
            )}

            {effectiveFootType === 'cloven_hoof' && (
              <SliderControl
                label="Abertura da fenda do casco"
                value={p.toeSpread ?? 1.0}
                min={0.6}
                max={1.5}
                step={0.05}
                unit="×"
                defaultValue={1.0}
                onChange={(v) => updateProp('toeSpread', v)}
              />
            )}

            {(effectiveFootType === 'avian' ||
              effectiveFootType === 'webbed' ||
              effectiveFootType === 'beast_paw') && (
              <SliderControl
                label="Abertura dos dedos"
                value={p.toeSpread ?? 1.0}
                min={0.6}
                max={1.5}
                step={0.05}
                unit="×"
                defaultValue={1.0}
                onChange={(v) => updateProp('toeSpread', v)}
              />
            )}

            {(effectiveFootType === 'avian' || effectiveFootType === 'beast_paw') && (
              <SliderControl
                label={effectiveFootType === 'avian' ? 'Tamanho das unhas / garras' : 'Tamanho das garras'}
                value={p.clawLength ?? 0.75}
                min={0.2}
                max={2.0}
                step={0.05}
                unit="×"
                defaultValue={0.75}
                onChange={(v) => updateProp('clawLength', v)}
              />
            )}

            {effectiveFootType === 'webbed' && (
              <SliderControl
                label="Membrana interdigital"
                value={p.webbingAmount ?? 0.9}
                min={0.2}
                max={1.2}
                step={0.05}
                unit="×"
                defaultValue={0.9}
                onChange={(v) => updateProp('webbingAmount', v)}
              />
            )}

            {footRestrictionNote && (
              <div
                role="status"
                className="mt-2 p-2 rounded-md border border-teal-300/70 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-[11px] leading-snug text-teal-900 dark:text-teal-200 flex items-start gap-2"
              >
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{footRestrictionNote}</span>
              </div>
            )}
          </>
        )}
      </SectionGroup>
    </div>
  );
};
