import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type {
  BackpackStyle,
  BottomGarment,
  BuiltCharacterAsset,
  CapeStyle,
  CharacterDefinition,
  FacialConfig,
  FootwearStyle,
  HairStyle,
  HeadFamily,
  HelmetStyle,
  PauldronStyle,
  TopGarment,
} from '../../domain/types';
import {
  SectionGroup,
  SelectControl,
  SliderControl,
  ToggleControl,
} from '../components/StudioControls';

interface StyleTabProps {
  asset: BuiltCharacterAsset;
  lockedKeys: ReadonlySet<string>;
  onToggleLock: (key: string) => void;
  onUpdateDefinition: (updater: (draft: CharacterDefinition) => void, label: string) => void;
}

const HEAD_FAMILIES: Array<{ value: HeadFamily; label: string }> = [
  { value: 'human', label: 'Humana' },
  { value: 'bovine', label: 'Bovina / Minotauro' },
  { value: 'elf_orc', label: 'Élfica / Orc' },
  { value: 'skeletal', label: 'Esquelética' },
  { value: 'mechanical', label: 'Mecânica / Autômato' },
];

const EAR_STYLES: Array<{ value: FacialConfig['earStyle']; label: string }> = [
  { value: 'human', label: 'Humanas' },
  { value: 'pointed', label: 'Pontudas (Elfo/Orc)' },
  { value: 'bovine', label: 'Bovinas' },
  { value: 'mechanical', label: 'Sensores Mecânicos' },
  { value: 'none', label: 'Sem orelhas' },
];

const HAIR_STYLES: Array<{ value: HairStyle; label: string }> = [
  { value: 'none', label: 'Careca / Nenhum' },
  { value: 'short_crop', label: 'Curto Clássico' },
  { value: 'spiky', label: 'Espetado (JRPG PS1)' },
  { value: 'bob', label: 'Channel / Bob' },
  { value: 'mohawk', label: 'Moicano' },
  { value: 'long_mane', label: 'Crina Longa' },
  { value: 'ponytail', label: 'Rabo de Cavalo' },
];

const TOP_OPTIONS: Array<{ value: TopGarment; label: string }> = [
  { value: 'none', label: 'Sem peça superior' },
  { value: 'tunic', label: 'Túnica (mangas por braço)' },
  { value: 'vest', label: 'Colete sem mangas' },
  { value: 'armor_cuirass', label: 'Couraça metálica' },
  { value: 'robe', label: 'Manto longo' },
];

const BOTTOM_OPTIONS: Array<{ value: BottomGarment; label: string }> = [
  { value: 'none', label: 'Sem peça inferior' },
  { value: 'pants', label: 'Calça ajustada' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'skirt', label: 'Saia / Kilt' },
  { value: 'loincloth', label: 'Faixa / Tanga' },
];

const FOOTWEAR_OPTIONS: Array<{ value: FootwearStyle; label: string }> = [
  { value: 'none', label: 'Pés descalços' },
  { value: 'boots', label: 'Botas de cano médio' },
  { value: 'sandals', label: 'Sandálias' },
  { value: 'hooves', label: 'Cascos bovinos' },
];

const CAPE_OPTIONS: Array<{ value: CapeStyle; label: string }> = [
  { value: 'none', label: 'Sem capa' },
  { value: 'short_cape', label: 'Capa curta (rig aux.)' },
  { value: 'long_cape', label: 'Capa longa (rig aux.)' },
];

const HELMET_OPTIONS: Array<{ value: HelmetStyle; label: string }> = [
  { value: 'none', label: 'Nenhum' },
  { value: 'knight_helm', label: 'Elmo de cavaleiro' },
  { value: 'hood', label: 'Capuz' },
  { value: 'crown', label: 'Coroa' },
  { value: 'visor', label: 'Visor tático' },
];

const PAULDRON_OPTIONS: Array<{ value: PauldronStyle; label: string }> = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'leather', label: 'Ombreiras de couro' },
  { value: 'plate', label: 'Ombreiras de placas' },
];

const BACKPACK_OPTIONS: Array<{ value: BackpackStyle; label: string }> = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'adventurer_pack', label: 'Mochila de aventureiro' },
  { value: 'quiver', label: 'Aljava dorsal' },
];

export const StyleTab: React.FC<StyleTabProps> = ({
  asset,
  lockedKeys,
  onToggleLock,
  onUpdateDefinition,
}) => {
  const f = asset.definition.facial;
  const s = asset.definition.style;
  const occ = asset.morphology.occupancyDiagnostics;

  return (
    <div className="space-y-1">
      {/* Occupancy Diagnostics Banner (when relevant) */}
      {occ.length > 0 && (
        <div className="space-y-1.5 mb-2">
          {occ.map((diag) => (
            <div
              key={diag.id}
              role="status"
              className={`p-2 rounded-md border text-[11px] leading-snug flex items-start gap-2 ${
                diag.severity === 'warning'
                  ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                  : 'border-teal-300/70 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-teal-900 dark:text-teal-200'
              }`}
            >
              {diag.severity === 'warning' ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">{diag.message}</div>
                <div className="opacity-85 mt-0.5">{diag.resolution}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Head, Eyes & Hair */}
      <SectionGroup title="Cabeça, Face e Cabelo" defaultOpen={true}>
        <SelectControl
          label="Família de cabeça"
          value={f.headFamily}
          options={HEAD_FAMILIES}
          lockKey="facial.headFamily"
          locked={lockedKeys.has('facial.headFamily')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.facial.headFamily = val;
              if (val === 'bovine' && draft.facial.snoutLength < 0.7) {
                draft.facial.snoutLength = 1.05;
                draft.facial.earStyle = 'bovine';
              } else if (val === 'human' && draft.facial.snoutLength > 0.2) {
                draft.facial.snoutLength = 0;
                draft.facial.earStyle = 'human';
              } else if (val === 'mechanical') {
                draft.facial.earStyle = 'mechanical';
              }
            }, 'Trocar família de cabeça')
          }
        />

        <SliderControl
          label="Quantidade de olhos"
          value={f.eyeCount}
          min={0}
          max={6}
          step={1}
          defaultValue={2}
          lockKey="facial.eyeCount"
          locked={lockedKeys.has('facial.eyeCount')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.facial.eyeCount = Math.round(val);
            }, 'Alterar número de olhos')
          }
        />

        <SliderControl
          label="Escala dos olhos"
          value={f.eyeScale}
          min={0.65}
          max={1.55}
          step={0.05}
          unit="×"
          defaultValue={1.05}
          lockKey="facial.eyeScale"
          locked={lockedKeys.has('facial.eyeScale')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.facial.eyeScale = val;
            }, 'Escala dos olhos')
          }
        />

        <SliderControl
          label="Largura da mandíbula"
          value={f.jawWidth}
          min={0.65}
          max={1.4}
          step={0.04}
          unit="×"
          defaultValue={0.96}
          lockKey="facial.jawWidth"
          locked={lockedKeys.has('facial.jawWidth')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.facial.jawWidth = val;
            }, 'Largura da mandíbula')
          }
        />

        <SliderControl
          label="Comprimento do focinho"
          value={f.snoutLength}
          min={0}
          max={1.35}
          step={0.05}
          defaultValue={0}
          lockKey="facial.snoutLength"
          locked={lockedKeys.has('facial.snoutLength')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.facial.snoutLength = val;
            }, 'Focinho')
          }
        />

        <SelectControl
          label="Orelhas"
          value={f.earStyle}
          options={EAR_STYLES}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.facial.earStyle = val;
            }, 'Alterar orelhas')
          }
        />

        <SelectControl
          label="Cabelo / Crina"
          value={f.hairStyle}
          options={HAIR_STYLES}
          lockKey="facial.hairStyle"
          locked={lockedKeys.has('facial.hairStyle')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.facial.hairStyle = val;
            }, 'Alterar cabelo')
          }
        />
      </SectionGroup>

      {/* Garments (ADR-05) */}
      <SectionGroup title="Vestuário Procedural (ADR-05)" defaultOpen={true}>
        <SelectControl
          label="Peça superior"
          value={s.top}
          options={TOP_OPTIONS}
          lockKey="style.top"
          locked={lockedKeys.has('style.top')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.top = val;
            }, 'Alterar peça superior')
          }
        />

        <SelectControl
          label="Peça inferior"
          value={s.bottom}
          options={BOTTOM_OPTIONS}
          lockKey="style.bottom"
          locked={lockedKeys.has('style.bottom')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.bottom = val;
            }, 'Alterar peça inferior')
          }
        />

        <SelectControl
          label="Calçado / Cascos"
          value={s.footwear}
          options={FOOTWEAR_OPTIONS}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.footwear = val;
            }, 'Alterar calçado')
          }
        />

        <SelectControl
          label="Capa (rig auxiliar)"
          value={s.cape}
          options={CAPE_OPTIONS}
          lockKey="style.cape"
          locked={lockedKeys.has('style.cape')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.cape = val;
            }, 'Alterar capa')
          }
        />

        <ToggleControl
          label="Cinto com fivela"
          checked={s.belt}
          onChange={(checked) =>
            onUpdateDefinition((draft) => {
              draft.style.belt = checked;
            }, 'Alternar cinto')
          }
        />
      </SectionGroup>

      {/* Accessories & Sockets */}
      <SectionGroup title="Acessórios e Encaixes" defaultOpen={true}>
        <SelectControl
          label="Elmo / Cabeça"
          value={s.helmet}
          options={HELMET_OPTIONS}
          lockKey="style.helmet"
          locked={lockedKeys.has('style.helmet')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.helmet = val;
            }, 'Alterar elmo')
          }
        />

        <SelectControl
          label="Ombreiras"
          value={s.pauldrons}
          options={PAULDRON_OPTIONS}
          lockKey="style.pauldrons"
          locked={lockedKeys.has('style.pauldrons')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.pauldrons = val;
            }, 'Alterar ombreiras')
          }
        />

        <SelectControl
          label="Equipamento dorsal"
          value={s.backpack}
          options={BACKPACK_OPTIONS}
          lockKey="style.backpack"
          locked={lockedKeys.has('style.backpack')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.backpack = val;
            }, 'Alterar equipamento dorsal')
          }
        />
      </SectionGroup>
    </div>
  );
};
