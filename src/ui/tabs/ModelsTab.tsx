import React, { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, Info, Sparkles } from 'lucide-react';
import { CHARACTER_PRESETS, type CharacterPresetMeta } from '../../domain/presets';
import type { BuiltCharacterAsset } from '../../domain/types';
import { SectionGroup } from '../components/StudioControls';

interface ModelsTabProps {
  asset: BuiltCharacterAsset;
  recentSeeds: string[];
  onSelectPreset: (presetId: string) => void;
  onApplySeed: (seed: string) => void;
  onNotify: (msg: string) => void;
}

type CategoryFilter = 'todos' | CharacterPresetMeta['category'];

const CATEGORIES: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'humanoides', label: 'Humanoides' },
  { id: 'estilizados', label: 'Estilizados' },
  { id: 'criaturas', label: 'Criaturas' },
];

export const ModelsTab: React.FC<ModelsTabProps> = ({
  asset,
  recentSeeds,
  onSelectPreset,
  onApplySeed,
  onNotify,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('todos');
  const [seedDraft, setSeedDraft] = useState(asset.definition.seed);

  const visiblePresets =
    category === 'todos'
      ? CHARACTER_PRESETS
      : CHARACTER_PRESETS.filter((p) => p.category === category);

  const v = asset.validation;
  const budgetPct = Math.min(100, Math.round((v.triangleCount / v.triangleBudgetMax) * 100));

  const handleCopySeed = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(asset.definition.seed).catch(() => {});
    }
    onNotify(`Semente ${asset.definition.seed} copiada.`);
  };

  const handleSeedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = seedDraft.trim().toUpperCase();
    if (!cleaned) return;
    onApplySeed(cleaned);
  };

  return (
    <div className="space-y-2">
      {/* Category Filter */}
      <div
        role="group"
        aria-label="Filtrar arquétipos por categoria"
        className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#eef2f6] dark:bg-[#1e2636] border border-[#dce4ec] dark:border-[#2a3548]"
      >
        {CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              aria-pressed={active}
              className={`h-8 px-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-[#0f172a] text-[#0f6858] dark:text-[#2dd4bf] shadow-xs'
                  : 'text-[#4f6275] dark:text-[#9aa9bc] hover:text-[#17212b] dark:hover:text-[#e6edf5]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* 2-Column Preset Grid (PropCraft / PolyCraft card language) */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        {visiblePresets.map((preset) => {
          const active = asset.definition.presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onSelectPreset(preset.id);
                setSeedDraft(preset.create().seed);
              }}
              aria-pressed={active}
              className={`relative text-left p-2.5 rounded-lg border transition-colors min-h-[78px] flex flex-col justify-between ${
                active
                  ? 'border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/[0.06] dark:bg-[#14967f]/15'
                  : 'border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] hover:border-[#94a3b8] dark:hover:border-[#475569]'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <span className="text-xs font-semibold text-[#17212b] dark:text-[#e6edf5] leading-tight">
                  {preset.name}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="w-4 h-4 rounded-full bg-[#0f6858] dark:bg-[#14967f] text-white flex items-center justify-center shrink-0"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-snug text-[#53667a] dark:text-[#94a3b8] mt-1">
                {preset.subtitle}
              </span>
            </button>
          );
        })}
      </div>

      {/* Deterministic Seed Accordion */}
      <SectionGroup
        title="Semente determinística"
        subtitle={`Atual: ${asset.definition.seed} · Hash ${asset.geometryHash.slice(0, 8)}`}
        defaultOpen={true}
      >
        <form onSubmit={handleSeedSubmit} className="flex items-center gap-1.5 mt-1">
          <label htmlFor="retrocraft-seed-input" className="sr-only">
            Código da semente determinística
          </label>
          <input
            id="retrocraft-seed-input"
            type="text"
            value={seedDraft}
            onChange={(e) => setSeedDraft(e.target.value)}
            placeholder="RC-XXXXXX"
            className="flex-1 h-9 px-2.5 font-mono-tabular text-xs rounded-md border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#17212b] dark:text-[#e6edf5]"
          />
          <button
            type="submit"
            className="h-9 px-3 text-xs font-semibold rounded-md bg-[#0f6858] hover:bg-[#0b5245] dark:bg-[#14967f] dark:hover:bg-[#1bb196] text-white transition-colors"
          >
            Aplicar
          </button>
          <button
            type="button"
            onClick={handleCopySeed}
            title="Copiar semente atual"
            aria-label="Copiar semente atual"
            className="h-9 w-9 flex items-center justify-center rounded-md border border-[#cbd5e1] dark:border-[#334155] text-[#4f6275] dark:text-[#9aa9bc] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </form>

        {recentSeeds.length > 1 && (
          <div className="mt-2">
            <span className="block text-[11px] text-[#53667a] dark:text-[#8f9fb3] mb-1">
              Sementes recentes
            </span>
            <div className="flex flex-wrap gap-1">
              {recentSeeds.slice(0, 6).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSeedDraft(s);
                    onApplySeed(s);
                  }}
                  className={`px-2 py-1 text-[11px] font-mono-tabular rounded border transition-colors ${
                    s === asset.definition.seed
                      ? 'border-[#0f6858] dark:border-[#14967f] text-[#0f6858] dark:text-[#2dd4bf] bg-[#0f6858]/10'
                      : 'border-[#d4dde6] dark:border-[#2a3548] text-[#4f6275] dark:text-[#9aa9bc] hover:border-[#94a3b8]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </SectionGroup>

      {/* Automated QA Validation Report */}
      <SectionGroup
        title="Diagnóstico de Qualidade (QA)"
        subtitle={
          v.passed
            ? `Aprovado · ${v.warningCount} aviso(s) · ${asset.buildTimeMs} ms`
            : `${v.errorCount} erro(s) encontrado(s)`
        }
        defaultOpen={false}
      >
        <div className="space-y-2 mt-1">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-[#4f6275] dark:text-[#9aa9bc]">
                Orçamento ({asset.profile.shortLabel})
              </span>
              <span className="font-mono-tabular font-medium text-[#17212b] dark:text-[#e6edf5]">
                {v.triangleCount} / {v.triangleBudgetMax} tris
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[#e2e8f0] dark:bg-[#242e40] overflow-hidden">
              <div
                className={`h-full transition-all ${
                  v.triangleCount > v.triangleBudgetMax
                    ? 'bg-amber-600'
                    : 'bg-[#0f6858] dark:bg-[#14967f]'
                }`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
          </div>

          {v.poseCollision && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border border-[#dce4ec] dark:border-[#2a3548] bg-[#f8fafc] dark:bg-[#121822] text-[11px]">
              <span className="text-[#4f6275] dark:text-[#9aa9bc]">
                Colisão em pose ({v.poseCollision.evaluatedClips.length} clipes)
              </span>
              <span
                className={`font-mono-tabular font-semibold ${
                  v.poseCollision.passed
                    ? 'text-[#0f6858] dark:text-[#2dd4bf]'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {(v.poseCollision.maxPenetrationMeters * 1000).toFixed(1)} mm ·{' '}
                {v.poseCollision.passed ? 'OK' : `${v.poseCollision.severeConflictCount} conflito(s)`}
              </span>
            </div>
          )}

          <ul className="space-y-1.5 pt-1">
            {v.issues.map((issue) => (
              <li
                key={issue.id}
                className="flex items-start gap-2 text-[11px] leading-snug text-[#334155] dark:text-[#cbd5e1]"
              >
                {issue.severity === 'pass' && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf] shrink-0 mt-0.5" />
                )}
                {issue.severity === 'warning' && (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                {issue.severity === 'info' && (
                  <Info className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                )}
                {issue.severity === 'error' && (
                  <Sparkles className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <span>{issue.message}</span>
              </li>
            ))}
          </ul>
        </div>
      </SectionGroup>
    </div>
  );
};
