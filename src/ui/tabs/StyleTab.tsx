import React from 'react';
import { AlertTriangle, Eraser, Info, ShieldAlert } from 'lucide-react';
import {
  enforceHeadgearConstraints,
  getAllowedFootwearForFootType,
  getFootwearRestrictionNote,
  getHeadSlotLocks,
  resolveEffectiveFootType,
} from '../../domain/headgearRules';
import type {
  BackpackStyle,
  BeltStyle,
  BottomGarment,
  BuiltCharacterAsset,
  CapeStyle,
  CharacterDefinition,
  EarringStyle,
  EyewearStyle,
  FaceMaskStyle,
  FootwearStyle,
  GloveStyle,
  HelmetStyle,
  NeckwearStyle,
  PauldronStyle,
  SleeveStyle,
  TopGarment,
} from '../../domain/types';
import { ItemMaterialInline } from '../components/ItemStyleControls';
import { SectionGroup, SelectControl, ToggleControl } from '../components/StudioControls';

interface StyleTabProps {
  asset: BuiltCharacterAsset;
  lockedKeys: ReadonlySet<string>;
  onToggleLock: (key: string) => void;
  onUpdateDefinition: (updater: (draft: CharacterDefinition) => void, label: string) => void;
}

const TOP_OPTIONS: Array<{ value: TopGarment; label: string }> = [
  { value: 'none', label: 'Sem peça superior' },
  { value: 'tshirt', label: 'Camiseta ajustada' },
  { value: 'tank_top', label: 'Regata (Tank Top)' },
  { value: 'sweater', label: 'Suéter de gola redonda' },
  { value: 'shirt_collar', label: 'Camisa social com gola' },
  { value: 'tunic', label: 'Túnica de aventureiro' },
  { value: 'vest', label: 'Colete aberto' },
  { value: 'jacket', label: 'Jaqueta com lapelas' },
  { value: 'hoodie', label: 'Moletom com capuz' },
  { value: 'trench_coat', label: 'Sobretudo / Trench Coat' },
  { value: 'dress_casual', label: 'Vestido casual (peça única)' },
  { value: 'dress_long', label: 'Vestido longo de gala' },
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
  { value: 'knight_helm', label: 'Elmo fechado de cavaleiro (cabeça inteira)' },
  { value: 'helmet_sci_fi', label: 'Capacete Sci-Fi espacial (cabeça inteira)' },
  { value: 'open_helm', label: 'Elmo aberto com nasal' },
  { value: 'hood', label: 'Capuz de tecido' },
  { value: 'wizard_hat', label: 'Chapéu pontudo de mago' },
  { value: 'beanie', label: 'Gorro (Beanie)' },
  { value: 'beret', label: 'Boina clássica (Beret)' },
  { value: 'tophat', label: 'Cartola (Top Hat)' },
  { value: 'cap', label: 'Boné com aba' },
  { value: 'bandana', label: 'Bandana com fitas' },
  { value: 'headband', label: 'Faixa esportiva (Headband)' },
  { value: 'crown', label: 'Coroa real' },
];

const EYEWEAR_OPTIONS: Array<{ value: EyewearStyle; label: string }> = [
  { value: 'none', label: 'Nenhum' },
  { value: 'glasses_round', label: 'Óculos redondos' },
  { value: 'glasses_rect', label: 'Óculos retangulares' },
  { value: 'sunglasses', label: 'Óculos escuros' },
  { value: 'aviator', label: 'Óculos aviador' },
  { value: 'visor', label: 'Visor tático futurista' },
  { value: 'eyepatch', label: 'Tapa-olho com faixa' },
  { value: 'monocle', label: 'Monóculo metálico' },
];

const FACE_MASK_OPTIONS: Array<{ value: FaceMaskStyle; label: string }> = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'urban_mask', label: 'Máscara urbana / ninja' },
  { value: 'bandana_mask', label: 'Bandana cobrindo o rosto' },
  { value: 'tech_mask', label: 'Máscara respiradora cibernética' },
];

const EARRING_OPTIONS: Array<{ value: EarringStyle; label: string }> = [
  { value: 'none', label: 'Nenhum' },
  { value: 'studs', label: 'Pinos metálicos (Studs)' },
  { value: 'hoops', label: 'Argolas (Hoops)' },
  { value: 'drops', label: 'Pingentes com gema' },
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
  { value: 'jetpack', label: 'Jetpack propulsor retrô' },
  { value: 'quiver', label: 'Aljava com flechas' },
  { value: 'shield_back', label: 'Escudo preso às costas' },
  { value: 'sword_back', label: 'Espada longa nas costas' },
  { value: 'wings_angel', label: 'Asas emplumadas (Anjo)' },
  { value: 'wings_bat', label: 'Asas membranosas (Morcego)' },
];

const TUCKABLE_TOPS: ReadonlySet<TopGarment> = new Set([
  'tshirt',
  'shirt_collar',
  'tank_top',
  'sweater',
  'tunic',
]);

const POCKET_TOPS: ReadonlySet<TopGarment> = new Set([
  'tshirt',
  'shirt_collar',
  'sweater',
  'jacket',
  'hoodie',
  'vest',
  'trench_coat',
]);

export const StyleTab: React.FC<StyleTabProps> = ({
  asset,
  lockedKeys,
  onToggleLock,
  onUpdateDefinition,
}) => {
  const def = asset.definition;
  const s = def.style;
  const occ = asset.morphology.occupancyDiagnostics;
  const headLocks = getHeadSlotLocks(s, def.facial.headFamily);
  const effectiveFootType = resolveEffectiveFootType(def);
  const allowedFootwearSet = new Set(getAllowedFootwearForFootType(effectiveFootType));
  const footwearRestriction = getFootwearRestrictionNote(effectiveFootType);
  const compatibleFootwearOptions = FOOTWEAR_OPTIONS.filter(
    (opt) => opt.value !== 'hooves' && allowedFootwearSet.has(opt.value),
  ).map((opt) =>
    opt.value === 'armored_boots' && effectiveFootType !== 'human'
      ? { ...opt, label: 'Grevas / Caneleiras metálicas (sem cobrir patas)' }
      : opt,
  );
  const selectedFootwearValue: FootwearStyle =
    s.footwear === 'hooves' || !allowedFootwearSet.has(s.footwear) ? 'none' : s.footwear;
  const customSlotCount = Object.keys(def.visual.materials ?? {}).length;

  const handleClearWardrobe = () => {
    onUpdateDefinition((draft) => {
      draft.style.top = 'none';
      draft.style.bottom = 'none';
      draft.style.footwear = 'none';
      draft.style.gloves = 'none';
      draft.style.belt = 'none';
      draft.style.neckwear = 'none';
      draft.style.cape = 'none';
      draft.style.helmet = 'none';
      draft.style.eyewear = 'none';
      draft.style.faceMask = 'none';
      draft.style.earrings = 'none';
      draft.style.pauldrons = 'none';
      draft.style.backpack = 'none';
    }, 'Limpar roupas e acessórios');
  };

  return (
    <div className="space-y-1">
      {/* Quick Studio Wardrobe Header Bar */}
      <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-[#e2e8f0] dark:border-[#242e40]">
        <span className="text-[11px] text-[#53667a] dark:text-[#8f9fb3]">
          {customSlotCount > 0
            ? `${customSlotCount} peça(s) com cor/estampa própria`
            : 'Clique na paleta sob cada peça para personalizar'}
        </span>
        <button
          type="button"
          onClick={handleClearWardrobe}
          title="Remover todas as roupas e acessórios"
          className="inline-flex items-center gap-1 h-7 px-2 rounded border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[11px] font-medium text-[#334155] dark:text-[#cbd5e1] hover:border-[#0f6858] dark:hover:border-[#2dd4bf] shrink-0 transition-colors"
        >
          <Eraser className="w-3 h-3" />
          Limpar
        </button>
      </div>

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
        title="Vestuário Principal"
        subtitle="Cores e estampas independentes por peça"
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
        {s.top !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="top"
            itemLabel="Peça superior"
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

        {s.top !== 'none' && (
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
        )}

        {TUCKABLE_TOPS.has(s.top) && (
          <ToggleControl
            label="Por dentro da calça / saia"
            checked={Boolean(s.topTucked)}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.style.topTucked = checked;
              }, 'Alternar camisa por dentro')
            }
          />
        )}

        {POCKET_TOPS.has(s.top) && (
          <ToggleControl
            label="Bolso frontal no peito"
            checked={Boolean(s.topPocket)}
            onChange={(checked) =>
              onUpdateDefinition((draft) => {
                draft.style.topPocket = checked;
              }, 'Alternar bolso no peito')
            }
          />
        )}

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
        {s.bottom !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="bottom"
            itemLabel="Peça inferior"
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

        <SelectControl
          label={effectiveFootType === 'human' ? 'Calçado' : 'Proteção de perna / Calçado'}
          value={selectedFootwearValue}
          options={compatibleFootwearOptions}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.footwear = val;
              enforceHeadgearConstraints(draft);
            }, 'Alterar calçado')
          }
        />
        {footwearRestriction && (
          <div
            role="status"
            className="mb-1.5 p-2 rounded-md border border-teal-300/70 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 text-[11px] leading-snug text-teal-900 dark:text-teal-200 flex items-start gap-2"
          >
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{footwearRestriction}</span>
          </div>
        )}
        {selectedFootwearValue !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="footwear"
            itemLabel={effectiveFootType === 'human' ? 'Calçado' : 'Grevas'}
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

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
        {s.gloves !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="gloves"
            itemLabel="Luvas"
            onUpdateDefinition={onUpdateDefinition}
          />
        )}
      </SectionGroup>

      {/* 2. Headgear, Eyewear, Face Mask & Earrings */}
      <SectionGroup
        title="Cabeça, Óculos, Máscara e Brincos"
        subtitle="Ajuste automático de cabelo e bloqueio de capacete fechado"
        defaultOpen={true}
      >
        <SelectControl
          label="Chapéu / Elmo / Faixa"
          value={s.helmet}
          options={HELMET_OPTIONS}
          lockKey="style.helmet"
          locked={lockedKeys.has('style.helmet')}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.helmet = val;
              enforceHeadgearConstraints(draft);
            }, 'Alterar chapéu / elmo')
          }
        />
        {s.helmet !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="helmet"
            itemLabel="Chapéu / Elmo"
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

        {headLocks.fullHeadActive && (
          <div
            role="status"
            className="my-2 p-2 rounded-md border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-[11px] leading-snug text-amber-900 dark:text-amber-200 flex items-start gap-2"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">{headLocks.reason}</div>
              <div className="opacity-85 mt-0.5">
                Óculos, visor, máscaras, brincos, cabelo e barba ficam desativados enquanto o capacete fechado estiver equipado.
              </div>
            </div>
          </div>
        )}

        <SelectControl
          label="Óculos / Visor"
          value={s.eyewear}
          options={EYEWEAR_OPTIONS}
          lockKey="style.eyewear"
          locked={lockedKeys.has('style.eyewear')}
          disabled={headLocks.eyewearLocked}
          disabledReason={headLocks.reason ?? undefined}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.eyewear = val;
            }, 'Alterar óculos / visor')
          }
        />
        {s.eyewear !== 'none' && !headLocks.eyewearLocked && (
          <ItemMaterialInline
            definition={def}
            slot="eyewear"
            itemLabel="Óculos / Visor"
            showPattern={false}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

        <SelectControl
          label="Máscara facial"
          value={headLocks.faceMaskLocked ? 'none' : (s.faceMask ?? 'none')}
          options={FACE_MASK_OPTIONS}
          lockKey="style.faceMask"
          locked={lockedKeys.has('style.faceMask')}
          disabled={headLocks.faceMaskLocked}
          disabledReason={headLocks.faceMaskReason ?? headLocks.reason ?? undefined}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.faceMask = val;
              enforceHeadgearConstraints(draft);
            }, 'Alterar máscara facial')
          }
        />
        {headLocks.faceMaskLocked && !headLocks.fullHeadActive && headLocks.faceMaskReason && (
          <div
            role="status"
            className="mb-1.5 p-2 rounded-md border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-[11px] leading-snug text-amber-900 dark:text-amber-200 flex items-start gap-2"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{headLocks.faceMaskReason}</span>
          </div>
        )}
        {(s.faceMask ?? 'none') !== 'none' && !headLocks.faceMaskLocked && (
          <ItemMaterialInline
            definition={def}
            slot="faceMask"
            itemLabel="Máscara facial"
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

        <SelectControl
          label="Brincos"
          value={s.earrings ?? 'none'}
          options={EARRING_OPTIONS}
          lockKey="style.earrings"
          locked={lockedKeys.has('style.earrings')}
          disabled={headLocks.earringsLocked}
          disabledReason={headLocks.reason ?? undefined}
          onToggleLock={onToggleLock}
          onChange={(val) =>
            onUpdateDefinition((draft) => {
              draft.style.earrings = val;
            }, 'Alterar brincos')
          }
        />
        {(s.earrings ?? 'none') !== 'none' && !headLocks.earringsLocked && (
          <ItemMaterialInline
            definition={def}
            slot="earrings"
            itemLabel="Brincos"
            showPattern={false}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}
      </SectionGroup>

      {/* 3. Waist, Neck, Cape, Armor & Back */}
      <SectionGroup title="Cintura, Pescoço, Capa e Costas" defaultOpen={true}>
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
        {s.belt !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="belt"
            itemLabel="Cinto"
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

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
        {s.neckwear !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="neckwear"
            itemLabel="Acessório de pescoço"
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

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
        {s.cape !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="cape"
            itemLabel="Capa"
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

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
        {s.pauldrons !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="pauldrons"
            itemLabel="Ombreiras"
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}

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
        {s.backpack !== 'none' && (
          <ItemMaterialInline
            definition={def}
            slot="backpack"
            itemLabel="Equipamento dorsal"
            showTrim={true}
            onUpdateDefinition={onUpdateDefinition}
          />
        )}
      </SectionGroup>
    </div>
  );
};
