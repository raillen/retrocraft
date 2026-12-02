import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Palette, RotateCcw } from 'lucide-react';
import { resolveItemMaterial } from '../../domain/headgearRules';
import type {
  CharacterDefinition,
  ClothPattern,
  ItemMaterialConfig,
  MaterialSlotId,
} from '../../domain/types';

export const CLOTH_PATTERN_OPTIONS: ReadonlyArray<{ value: ClothPattern; label: string }> = [
  { value: 'solid_shaded', label: 'Liso com dobras pintadas' },
  { value: 'woven_linen', label: 'Linho trançado artesanal' },
  { value: 'denim', label: 'Jeans / Sarja (Denim)' },
  { value: 'knit', label: 'Tricô / Malha canelada' },
  { value: 'quilted', label: 'Acolchoado losangos (Gambeson)' },
  { value: 'striped', label: 'Listras horizontais' },
  { value: 'vertical_stripes', label: 'Listras verticais' },
  { value: 'pinstripe', label: 'Risca de giz (Pinstripe)' },
  { value: 'plaid', label: 'Xadrez escocês (Tartan)' },
  { value: 'gingham', label: 'Xadrez Vichy (Gingham)' },
  { value: 'argyle', label: 'Losangos Argyle' },
  { value: 'houndstooth', label: 'Pé-de-galinha (Houndstooth)' },
  { value: 'herringbone', label: 'Espinha de peixe (Herringbone)' },
  { value: 'chevron', label: 'Zigue-zague (Chevron)' },
  { value: 'polka', label: 'Bolinhas (Poá)' },
  { value: 'stars', label: 'Estrelas retrô' },
  { value: 'floral', label: 'Floral estilizado' },
  { value: 'center_emblem', label: 'Emblema / Brasão central' },
  { value: 'ornate_trim', label: 'Brocado com bordado dourado' },
  { value: 'camo', label: 'Camuflagem tática' },
  { value: 'tie_dye', label: 'Tie-Dye psicodélico' },
  { value: 'marble', label: 'Marmorizado' },
  { value: 'terrazzo', label: 'Granilite (Terrazzo)' },
  { value: 'circuit', label: 'Circuito cyberpunk' },
  { value: 'worn_leather', label: 'Couro curtido granulado' },
  { value: 'chainmail', label: 'Cota de malha metálica' },
  { value: 'scales', label: 'Escamas dracônicas' },
];

export const ITEM_COLOR_SWATCHES: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#2a5a7c', name: 'Azul Estúdio' },
  { hex: '#1e293b', name: 'Ardósia Escura' },
  { hex: '#8c2834', name: 'Carmesim' },
  { hex: '#3a6845', name: 'Verde Floresta' },
  { hex: '#c89b3c', name: 'Ouro Velho' },
  { hex: '#5b3a78', name: 'Roxo Arcano' },
  { hex: '#7c4c2e', name: 'Couro Marrom' },
  { hex: '#cbd5e1', name: 'Prata Claro' },
  { hex: '#d97706', name: 'Âmbar' },
  { hex: '#0d9488', name: 'Turquesa' },
  { hex: '#e11d48', name: 'Rosa Rubi' },
  { hex: '#f8fafc', name: 'Branco Marfim' },
];

export const HAIR_COLOR_SWATCHES: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#231b16', name: 'Preto Café' },
  { hex: '#5c3a24', name: 'Castanho' },
  { hex: '#9c6234', name: 'Mel / Caramelo' },
  { hex: '#dfb96a', name: 'Loiro Dourado' },
  { hex: '#a83c28', name: 'Ruivo Cobre' },
  { hex: '#cfd6e0', name: 'Prata / Branco' },
  { hex: '#2b5f8f', name: 'Azul Anime' },
  { hex: '#7c3aed', name: 'Violeta' },
  { hex: '#d9467a', name: 'Rosa Sakura' },
  { hex: '#16a37a', name: 'Verde Menta' },
];

const PATTERN_LABELS: Readonly<Record<ClothPattern, string>> = Object.fromEntries(
  CLOTH_PATTERN_OPTIONS.map((o) => [o.value, o.label]),
) as Readonly<Record<ClothPattern, string>>;

interface ItemMaterialInlineProps {
  definition: CharacterDefinition;
  slot: MaterialSlotId;
  itemLabel: string;
  showPattern?: boolean;
  showSecondary?: boolean;
  showTrim?: boolean;
  disabled?: boolean;
  onUpdateDefinition: (updater: (draft: CharacterDefinition) => void, label: string) => void;
}

/**
 * CharsCraft-inspired inline material, color & pattern customizer rendered directly
 * underneath each equipped garment or accessory. Edits write to `visual.materials[slot]`
 * and immediately repaint that item's dedicated UV atlas tile.
 */
export const ItemMaterialInline: React.FC<ItemMaterialInlineProps> = ({
  definition,
  slot,
  itemLabel,
  showPattern = true,
  showSecondary = true,
  showTrim = false,
  disabled = false,
  onUpdateDefinition,
}) => {
  const [expanded, setExpanded] = useState(false);
  const resolved = resolveItemMaterial(definition, slot);
  const hasOverride = Boolean(definition.visual.materials?.[slot]);

  const patchMaterial = (patch: Partial<ItemMaterialConfig>, actionLabel: string) => {
    onUpdateDefinition((draft) => {
      if (!draft.visual.materials) {
        draft.visual.materials = {};
      }
      const current = resolveItemMaterial(draft, slot);
      draft.visual.materials[slot] = {
        ...current,
        ...draft.visual.materials[slot],
        ...patch,
      };
    }, actionLabel);
  };

  const resetMaterial = () => {
    onUpdateDefinition((draft) => {
      if (draft.visual.materials) {
        delete draft.visual.materials[slot];
      }
    }, `Restaurar material padrão (${itemLabel})`);
  };

  return (
    <div
      className={`mt-1 mb-2 rounded-md border transition-colors ${
        hasOverride
          ? 'border-[#0f6858]/35 dark:border-[#14967f]/45 bg-[#f4faf8] dark:bg-[#132225]'
          : 'border-[#dce4ec] dark:border-[#263143] bg-[#f8fafc] dark:bg-[#141b26]'
      } ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
    >
      {/* Compact always-visible bar: instant primary color picker + pattern preview + expand toggle */}
      <div className="flex items-center justify-between gap-1.5 px-2 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <label
            title={`Cor principal de ${itemLabel}`}
            className="relative flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <input
              type="color"
              aria-label={`Cor principal de ${itemLabel}`}
              value={resolved.color}
              disabled={disabled}
              onChange={(e) => patchMaterial({ color: e.target.value }, `Cor de ${itemLabel}`)}
              className="w-5 h-5 rounded border border-black/15 bg-transparent cursor-pointer shrink-0"
            />
          </label>

          {showSecondary && (
            <label
              title={`Cor secundária / estampa de ${itemLabel}`}
              className="relative flex items-center cursor-pointer shrink-0"
            >
              <input
                type="color"
                aria-label={`Cor secundária de ${itemLabel}`}
                value={resolved.secondaryColor}
                disabled={disabled}
                onChange={(e) =>
                  patchMaterial({ secondaryColor: e.target.value }, `Cor secundária de ${itemLabel}`)
                }
                className="w-4 h-4 rounded border border-black/15 bg-transparent cursor-pointer shrink-0"
              />
            </label>
          )}

          <button
            type="button"
            disabled={disabled}
            aria-expanded={expanded}
            aria-label={`Personalizar cores e estampa de ${itemLabel}`}
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 min-w-0 text-[11px] font-medium text-[#334155] dark:text-[#cbd5e1] hover:text-[#0f6858] dark:hover:text-[#2dd4bf] truncate"
          >
            <Palette className="w-3 h-3 shrink-0 text-[#0f6858] dark:text-[#2dd4bf]" />
            <span className="truncate">
              {showPattern ? PATTERN_LABELS[resolved.pattern] ?? resolved.pattern : 'Cor personalizada'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {hasOverride && (
            <button
              type="button"
              disabled={disabled}
              onClick={resetMaterial}
              title={`Voltar ${itemLabel} para paleta global`}
              aria-label={`Restaurar cor padrão de ${itemLabel}`}
              className="w-6 h-6 rounded flex items-center justify-center text-[#53667a] hover:text-[#17212b] dark:text-[#8f9fb3] dark:hover:text-white hover:bg-[#e2e8f0] dark:hover:bg-[#232c3b]"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            aria-expanded={expanded}
            aria-label={expanded ? `Recolher opções de ${itemLabel}` : `Expandir opções de ${itemLabel}`}
            onClick={() => setExpanded((v) => !v)}
            className="w-6 h-6 rounded flex items-center justify-center text-[#53667a] hover:text-[#17212b] dark:text-[#8f9fb3] dark:hover:text-white hover:bg-[#e2e8f0] dark:hover:bg-[#232c3b]"
          >
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expanded inline customization drawer */}
      {expanded && (
        <div className="px-2 pb-2 pt-1.5 border-t border-[#e2e8f0] dark:border-[#242e40] space-y-2">
          {/* Quick color swatches */}
          <div>
            <div className="flex items-center justify-between text-[10px] font-medium text-[#53667a] dark:text-[#8f9fb3] mb-1">
              <span>Cores rápidas</span>
              <span className="font-mono-tabular uppercase">{resolved.color}</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {ITEM_COLOR_SWATCHES.map((sw) => {
                const active = resolved.color.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.name}
                    aria-label={`${itemLabel}: cor ${sw.name}`}
                    onClick={() => patchMaterial({ color: sw.hex }, `Cor ${sw.name} em ${itemLabel}`)}
                    className={`h-5 rounded border transition-transform hover:scale-105 ${
                      active
                        ? 'ring-2 ring-[#0f6858] dark:ring-[#2dd4bf] border-white dark:border-[#0f172a]'
                        : 'border-black/15 dark:border-white/15'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Secondary & Trim color pickers */}
          {(showSecondary || showTrim) && (
            <div className={`grid gap-1.5 ${showSecondary && showTrim ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {showSecondary && (
                <label className="flex items-center justify-between gap-1.5 px-2 py-1 rounded border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1a2230] cursor-pointer">
                  <span className="text-[10px] font-medium text-[#334155] dark:text-[#cbd5e1] truncate">
                    Cor secundária
                  </span>
                  <input
                    type="color"
                    aria-label={`Cor secundária detalhada de ${itemLabel}`}
                    value={resolved.secondaryColor}
                    onChange={(e) =>
                      patchMaterial(
                        { secondaryColor: e.target.value },
                        `Cor secundária de ${itemLabel}`,
                      )
                    }
                    className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer shrink-0"
                  />
                </label>
              )}
              {showTrim && (
                <label className="flex items-center justify-between gap-1.5 px-2 py-1 rounded border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1a2230] cursor-pointer">
                  <span className="text-[10px] font-medium text-[#334155] dark:text-[#cbd5e1] truncate">
                    Borda / Detalhe
                  </span>
                  <input
                    type="color"
                    aria-label={`Cor de detalhe de ${itemLabel}`}
                    value={resolved.trimColor}
                    onChange={(e) =>
                      patchMaterial({ trimColor: e.target.value }, `Detalhe de ${itemLabel}`)
                    }
                    className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer shrink-0"
                  />
                </label>
              )}
            </div>
          )}

          {/* Pattern selector + scale slider */}
          {showPattern && (
            <div className="space-y-1.5">
              <div>
                <label className="block text-[10px] font-medium text-[#53667a] dark:text-[#8f9fb3] mb-0.5">
                  Estampa / Textura
                </label>
                <select
                  aria-label={`Estampa de ${itemLabel}`}
                  value={resolved.pattern}
                  onChange={(e) =>
                    patchMaterial(
                      { pattern: e.target.value as ClothPattern },
                      `Estampa de ${itemLabel}`,
                    )
                  }
                  className="w-full h-8 px-2 text-[11px] font-medium rounded border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#17212b] dark:text-[#e6edf5]"
                >
                  {CLOTH_PATTERN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {resolved.pattern !== 'solid_shaded' && (
                <div>
                  <div className="flex items-center justify-between text-[10px] text-[#53667a] dark:text-[#8f9fb3]">
                    <span>Escala da estampa</span>
                    <span className="font-mono-tabular">{resolved.patternScale.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    aria-label={`Escala da estampa de ${itemLabel}`}
                    className="studio-range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={resolved.patternScale}
                    onChange={(e) =>
                      patchMaterial(
                        { patternScale: parseFloat(e.target.value) },
                        `Escala da estampa de ${itemLabel}`,
                      )
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
