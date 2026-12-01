import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type {
  BackpackStyle,
  BeltStyle,
  BottomGarment,
  BuiltCharacterAsset,
  CapeStyle,
  CharacterDefinition,
  EyewearStyle,
  FootwearStyle,
  GloveStyle,
  HelmetStyle,
  NeckwearStyle,
  PauldronStyle,
  SleeveStyle,
  TopGarment,
} from '../../domain/types';
import { SectionGroup, SelectControl } from '../components/StudioControls';

interface StyleTabProps {
  asset: BuiltCharacterAsset;
  lockedKeys: ReadonlySet<string>;
  onToggleLock: (key: string) => void;
  onUpdateDefinition: (updater: (draft: CharacterDefinition) => void, label: string) => void;
}

const TOP_OPTIONS: Array<{ value: TopGarment; label: string }> = [
  { value: 'none', label: 'Sem peça superior' },
  { value: 'tshirt', label: 'Camiseta ajustada' },
  { value: 'tunic', label: 'Túnica de aventureiro' },
  { value: 'shirt_collar', label: 'Camisa social com gola' },
  { value: 'vest', label: 'Colete aberto' },
  { value: 'jacket', label: 'Jaqueta com lapelas' },
  { value: 'hoodie', label: 'Moletom com capuz' },
  { value: 'trench_coat', label: 'Sobretudo / Trench Coat' },
  { value: 'armor_cuirass', label: 'Couraça de placas' },
  { value: 'chainmail', label: 'Cota de malha' },
  { value: 'robe', label: 'Manto arcano longo' },
  { value: 'crop_top', label: 'Top curto estilizado' },
];

const SLEEVE_OPTIONS: Array<{ value: SleeveStyle; label: string }> = [
  { value: 'auto', label: 'Automática (da peça)' },
  { value: 'sleeveless', label: 'Sem mangas' },
  { value: 'short', label: 'Mangas curtas' },
  { value: 'three_quarter', label: 'Mangas 3/4' },
  { value: 'long', label: 'Mangas longas' },
  { value: 'flared', label: 'Mangas largas (manto)' },
];

const BOTTOM_OPTIONS: Array<{ value: BottomGarment; label: string }> = [
  { value: 'none', label: 'Sem peça inferior' },
  { value: 'pants', label: 'Calça ajustada' },
  { value: 'cargo_pants', label: 'Calça cargo (bolsos)' },
  { value: 'baggy_pants', label: 'Calça larga (90s / monge)' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'skirt_short', label: 'Saia curta' },
  { value: 'skirt_long', label: 'Saia longa' },
  { value: 'kilt', label: 'Kilt plissado' },
  { value: 'armor_greaves', label: 'Grevas com joelheiras' },
  { value: 'loincloth', label: 'Faixa / Tanga guerreira' },
];

const FOOTWEAR_OPTIONS: Array<{ value: FootwearStyle; label: string }> = [
  { value: 'none', label: 'Pés descalços' },
  { value: 'boots', label: 'Botas de cano médio' },
  { value: 'tall_boots', label: 'Botas de cano alto' },
  { value: 'sneakers', label: 'Tênis retrô 90s' },
  { value: 'shoes', label: 'Sapatos baixos' },
  { value: 'sandals', label: 'Sandálias com tiras' },
  { value: 'armored_boots', label: 'Botas de placas metálicas' },
  { value: 'hooves', label: 'Cascos bovinos' },
];

const GLOVE_OPTIONS: Array<{ value: GloveStyle; label: string }> = [
  { value: 'none', label: 'Mãos livres' },
  { value: 'fingerless', label: 'Luvas sem dedos' },
  { value: 'leather_gloves', label: 'Luvas de couro' },
  { value: 'bracers', label: 'Braçadeiras de antebraço' },
  { value: 'gauntlets', label: 'Manoplas blindadas' },
];

const BELT_OPTIONS: Array<{ value: BeltStyle; label: string }> = [
  { value: 'none', label: 'Sem cinto' },
  { value: 'leather_belt', label: 'Cinto de couro com fivela' },
  { value: 'utility_belt', label: 'Cinto tático com bolsas' },
  { value: 'sash', label: 'Faixa de tecido caída' },
  { value: 'armor_tassets', label: 'Cinto com placas de quadril' },
];

const NECKWEAR_OPTIONS: Array<{ value: NeckwearStyle; label: string }> = [
  { value: 'none', label: 'Nenhum' },
  { value: 'scarf', label: 'Cachecol longo' },
  { value: 'necklace', label: 'Colar com medalhão' },
  { value: 'choker', label: 'Gargantilha / Choker' },
  { value: 'collar_fur', label: 'Gola volumosa de pele' },
];

const CAPE_OPTIONS: Array<{ value: CapeStyle; label: string }> = [
  { value: 'none', label: 'Sem capa' },
  { value: 'short_cape', label: 'Capa curta (rig aux.)' },
  { value: 'long_cape', label: 'Capa longa (rig aux.)' },
  { value: 'shoulder_mantle', label: 'Manto de ombros' },
  { value: 'tattered_cape', label: 'Capa esfarrapada' },
];

const HELMET_OPTIONS: Array<{ value: HelmetStyle; label: string }> = [
  { value: 'none', label: 'Nenhum' },
  { value: 'knight_helm', label: 'Elmo fechado de cavaleiro' },
  { value: 'open_helm', label: 'Elmo aberto com nasal' },
  { value: 'hood', label: 'Capuz de tecido' },
  { value: 'wizard_hat', label: 'Chapéu pontudo de mago' },
  { value: 'beanie', label: 'Gorro (Beanie)' },
  { value: 'bandana', label: 'Bandana com fitas' },
  { value: 'cap', label: 'Boné com aba' },
  { value: 'crown', label: 'Coroa real' },
  { value: 'visor', label: 'Visor tático futurista' },
];

const EYEWEAR_OPTIONS: Array<{ value: EyewearStyle; label: string }> = [
  { value: 'none', label: 'Nenhum' },
  { value: 'glasses_round', label: 'Óculos redondos' },
  { value: 'glasses_rect', label: 'Óculos retangulares' },
  { value: 'sunglasses', label: 'Óculos escuros' },
  { value: 'eyepatch', label: 'Tapa-olho com faixa' },
  { value: 'monocle', label: 'Monóculo metálico' },
  { value: 'face_mask', label: 'Máscara ninja / tática' },
];

const PAULDRON_OPTIONS: Array<{ value: PauldronStyle; label: string }> = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'leather', label: 'Ombreiras de couro' },
  { value: 'plate', label: 'Ombreiras de placas' },
  { value: 'spiked', label: 'Ombreiras com espinhos' },
  { value: 'asymmetric', label: 'Ombreira única (gladiador)' },
];

const BACKPACK_OPTIONS: Array<{ value: BackpackStyle; label: string }> = [
  { value: 'none', label: 'Nenhum' },
  { value: 'adventurer_pack', label: 'Mochila de aventureiro' },
  { value: 'quiver', label: 'Aljava com flechas' },
  { value: 'shield_back', label: 'Escudo preso às costas' },
  { value: 'sword_back', label: 'Espada longa nas costas' },
  { value: 'wings_angel', label: 'Asas emplumadas (Anjo)' },
  { value: 'wings_bat', label: 'Asas membranosas (Morcego)' },
];

export const StyleTab: React.FC<StyleTabProps> = ({
  asset,
  lockedKeys,
  onToggleLock,
  onUpdateDefinition,
}) => {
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

      {/* 1. Main Wardrobe */}
      <SectionGroup
        title="Vestuário Principal (ADR-05)"
        subtitle="Conformação SDF + mangas automáticas para N braços"
        defaultOpen={true}
      >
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
          label="Estilo das mangas"
          value={s.sleeveStyle}
          options={SLEEVE_OPTIONS}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.sleeveStyle = val;
            }, 'Alterar estilo das mangas')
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
          label="Luvas / Braçadeiras"
          value={s.gloves}
          options={GLOVE_OPTIONS}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.gloves = val;
            }, 'Alterar luvas')
          }
        />
      </SectionGroup>

      {/* 2. Waist, Neck & Cape */}
      <SectionGroup title="Cintura, Pescoço e Capa" defaultOpen={true}>
        <SelectControl
          label="Cinto / Faixa"
          value={s.belt}
          options={BELT_OPTIONS}
          lockKey="style.belt"
          locked={lockedKeys.has('style.belt')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.belt = val;
            }, 'Alterar cinto')
          }
        />

        <SelectControl
          label="Acessório de pescoço"
          value={s.neckwear}
          options={NECKWEAR_OPTIONS}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.neckwear = val;
            }, 'Alterar acessório de pescoço')
          }
        />

        <SelectControl
          label="Capa / Manto (rig auxiliar)"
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
      </SectionGroup>

      {/* 3. Headgear, Eyewear, Armor & Back Equipment */}
      <SectionGroup title="Cabeça, Óculos, Armadura e Costas" defaultOpen={true}>
        <SelectControl
          label="Chapéu / Elmo"
          value={s.helmet}
          options={HELMET_OPTIONS}
          lockKey="style.helmet"
          locked={lockedKeys.has('style.helmet')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.helmet = val;
            }, 'Alterar chapéu / elmo')
          }
        />

        <SelectControl
          label="Óculos / Máscara facial"
          value={s.eyewear}
          options={EYEWEAR_OPTIONS}
          lockKey="style.eyewear"
          locked={lockedKeys.has('style.eyewear')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.eyewear = val;
            }, 'Alterar óculos / máscara')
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
          label="Equipamento dorsal / Asas"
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
