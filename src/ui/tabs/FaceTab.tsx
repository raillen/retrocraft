import React from 'react';
import { Camera, Eye, Maximize2, ShieldAlert } from 'lucide-react';
import { enforceHeadgearConstraints, getHeadSlotLocks } from '../../domain/headgearRules';
import {
  encodeOotFaceExpression,
  type BangsStyle,
  type BlinkRate,
  type BrowStyle,
  type BuiltCharacterAsset,
  type CharacterDefinition,
  type EarStyle,
  type EyeHighlightStyle,
  type EyeShape,
  type FaceExpressionId,
  type FacePaintStyle,
  type FacialHairStyle,
  type HairColorConfig,
  type HairColorMode,
  type HairStyle,
  type HeadFamily,
  type MouthStyle,
  type NoseStyle,
  type PupilStyle,
  type ScarStyle,
} from '../../domain/types';
import type { CameraPresetId } from '../../adapters/three/StudioViewport';
import { HAIR_COLOR_SWATCHES } from '../components/ItemStyleControls';
import { SectionGroup, SelectControl, SliderControl, ToggleControl } from '../components/StudioControls';

interface FaceTabProps {
  asset: BuiltCharacterAsset;
  lockedKeys: ReadonlySet<string>;
  onToggleLock: (key: string) => void;
  onUpdateDefinition: (updater: (draft: CharacterDefinition) => void, label: string) => void;
  onCameraPreset?: (preset: CameraPresetId) => void;
  onTriggerBlink?: () => void;
}

const HAIR_COLOR_MODES: Array<{ value: HairColorMode; label: string }> = [
  { value: 'solid', label: 'Cor sólida natural' },
  { value: 'ombre', label: 'Degradê (Raiz → Pontas)' },
  { value: 'split', label: 'Dividido 50/50 (Split)' },
  { value: 'streaks', label: 'Mechas contrastantes' },
  { value: 'tips', label: 'Pontas coloridas (Dip-Dye)' },
];

const HEAD_FAMILIES: Array<{ value: HeadFamily; label: string }> = [
  { value: 'human', label: 'Humana' },
  { value: 'elf', label: 'Élfica (traços finos)' },
  { value: 'orc', label: 'Orc (mandíbula e presas)' },
  { value: 'bovine', label: 'Bovina / Minotauro' },
  { value: 'feline', label: 'Felina / Fera' },
  { value: 'reptilian', label: 'Reptiliana / Dracônica' },
  { value: 'skeletal', label: 'Esquelética / Crânio' },
  { value: 'mechanical', label: 'Mecânica / Autômato' },
];

const HAIR_STYLES: Array<{ value: HairStyle; label: string }> = [
  { value: 'none', label: 'Careca / Nenhum' },
  { value: 'buzz_cut', label: 'Raspado (Buzz Cut)' },
  { value: 'short_crop', label: 'Curto Clássico' },
  { value: 'messy_shag', label: 'Repicado Bagunçado' },
  { value: 'spiky_jrpg', label: 'Espetado (JRPG PS1)' },
  { value: 'anime_swept', label: 'Franja Lateral Anime' },
  { value: 'curtain_part', label: 'Dividido ao Meio (90s)' },
  { value: 'slick_back', label: 'Penteado para Trás' },
  { value: 'pompadour', label: 'Topete Pompadour' },
  { value: 'bob_cut', label: 'Chanel / Bob' },
  { value: 'layered_shoulder', label: 'Médio nos Ombros' },
  { value: 'long_straight', label: 'Longo Liso' },
  { value: 'long_wavy', label: 'Longo Ondulado' },
  { value: 'ponytail_high', label: 'Rabo de Cavalo Alto' },
  { value: 'ponytail_low', label: 'Rabo de Cavalo Baixo' },
  { value: 'twin_tails', label: 'Maria-Chiquinha (Duplo)' },
  { value: 'top_bun', label: 'Coque Samurai / Topo' },
  { value: 'double_buns', label: 'Coques Duplos' },
  { value: 'braid_back', label: 'Trança Longa nas Costas' },
  { value: 'mohawk', label: 'Moicano Punk' },
  { value: 'afro_puff', label: 'Afro Volumoso' },
  { value: 'dreadlocks', label: 'Dreadlocks Esculpidos' },
  { value: 'long_mane', label: 'Crina Selvagem / Fera' },
];

const BANGS_STYLES: Array<{ value: BangsStyle; label: string }> = [
  { value: 'auto', label: 'Automática (do corte)' },
  { value: 'none', label: 'Sem franja (testa livre)' },
  { value: 'full', label: 'Franja reta cheia' },
  { value: 'side_left', label: 'Franja lateral esquerda' },
  { value: 'side_right', label: 'Franja lateral direita' },
  { value: 'curtain', label: 'Franja cortina dividida' },
  { value: 'wispy', label: 'Mechas finas repicadas' },
  { value: 'spiky', label: 'Mechas espetadas' },
];

const FACIAL_HAIR_STYLES: Array<{ value: FacialHairStyle; label: string }> = [
  { value: 'none', label: 'Sem barba' },
  { value: 'stubble', label: 'Barba por fazer' },
  { value: 'mustache', label: 'Bigode' },
  { value: 'goatee', label: 'Cavanhaque' },
  { value: 'short_beard', label: 'Barba curta aparada' },
  { value: 'full_beard', label: 'Barba cheia' },
  { value: 'wizard_beard', label: 'Barba longa de mago' },
  { value: 'sideburns', label: 'Costeletas marcadas' },
  { value: 'braided_beard', label: 'Barba trançada (anão)' },
];

const EYE_SHAPES: Array<{ value: EyeShape; label: string }> = [
  { value: 'almond', label: 'Amendoado clássico' },
  { value: 'heroic', label: 'Heroico (N64 / Dreamcast)' },
  { value: 'anime_ps1', label: 'JRPG / Anime PS1' },
  { value: 'doll', label: 'Grande estilizado (Chibi)' },
  { value: 'round', label: 'Redondo expressivo' },
  { value: 'sharp', label: 'Afiado / Determinado' },
  { value: 'fox', label: 'Raposa / Astuto' },
  { value: 'cat', label: 'Felino inclinado' },
  { value: 'sleepy', label: 'Sonolento / Calmo' },
  { value: 'droopy', label: 'Caído / Melancólico' },
  { value: 'wide', label: 'Aberto / Atento' },
  { value: 'narrow', label: 'Semicerrado / Frio' },
];

const PUPIL_STYLES: Array<{ value: PupilStyle; label: string }> = [
  { value: 'round', label: 'Circular clássica' },
  { value: 'slit', label: 'Fenda (felino / réptil)' },
  { value: 'ring', label: 'Anel luminoso (místico)' },
  { value: 'star', label: 'Estrela arcana' },
  { value: 'heart', label: 'Coração estilizado' },
  { value: 'diamond', label: 'Losango / Cristal' },
  { value: 'cross', label: 'Cruz estilizada' },
  { value: 'goat', label: 'Horizontal (criatura)' },
  { value: 'void', label: 'Abismo escuro' },
  { value: 'cyber', label: 'Óptica cibernética' },
];

const EYE_HIGHLIGHTS: Array<{ value: EyeHighlightStyle; label: string }> = [
  { value: 'dual', label: 'Clássico duplo' },
  { value: 'anime_sparkle', label: 'Estrelado JRPG / Anime' },
  { value: 'soft', label: 'Reflexo natural suave' },
  { value: 'ring', label: 'Arco luminoso místico' },
  { value: 'none', label: 'Sem brilho (sombrio)' },
];

const BLINK_RATES: Array<{ value: BlinkRate; label: string }> = [
  { value: 'calm', label: 'Calmo (pausa longa)' },
  { value: 'natural', label: 'Natural (ritmo humano)' },
  { value: 'alert', label: 'Alerta (mais frequente)' },
];

const BROW_STYLES: Array<{ value: BrowStyle; label: string }> = [
  { value: 'natural', label: 'Natural' },
  { value: 'arched', label: 'Arqueada' },
  { value: 'thick', label: 'Grossa marcante' },
  { value: 'thin', label: 'Fina delicada' },
  { value: 'stern', label: 'Severa / Guerreiro' },
  { value: 'bushy', label: 'Espessa / Selvagem' },
  { value: 'scarred', label: 'Cortada por cicatriz' },
  { value: 'none', label: 'Sem sobrancelhas' },
];

const NOSE_STYLES: Array<{ value: NoseStyle; label: string }> = [
  { value: 'straight', label: 'Reto clássico' },
  { value: 'button', label: 'Pequeno / Arrebitado' },
  { value: 'aquiline', label: 'Aquilino / Curvado' },
  { value: 'broad', label: 'Largo / Forte' },
  { value: 'snub', label: 'Curto / Suave' },
  { value: 'long', label: 'Alongado / Nobre' },
  { value: 'flat', label: 'Achatado' },
  { value: 'snout', label: 'Focinho animal' },
];

const EAR_STYLES: Array<{ value: EarStyle; label: string }> = [
  { value: 'human', label: 'Humanas' },
  { value: 'pointed', label: 'Pontudas (Meio-Elfo)' },
  { value: 'long_elf', label: 'Élficas longas' },
  { value: 'goblin', label: 'Goblin / Orc largas' },
  { value: 'bovine', label: 'Bovinas laterais' },
  { value: 'feline', label: 'Felinas no topo' },
  { value: 'fin', label: 'Barbatanas / Aquáticas' },
  { value: 'mechanical', label: 'Sensores mecânicos' },
  { value: 'none', label: 'Sem orelhas' },
];

const MOUTH_STYLES: Array<{ value: MouthStyle; label: string }> = [
  { value: 'neutral', label: 'Neutra' },
  { value: 'smile', label: 'Sorriso leve' },
  { value: 'smirk', label: 'Sorriso de canto' },
  { value: 'serious', label: 'Séria / Firme' },
  { value: 'frown', label: 'Carrancuda' },
  { value: 'grin', label: 'Sorriso largo (dentes)' },
  { value: 'fangs', label: 'Presas à mostra' },
  { value: 'stitched', label: 'Costurada (Horror)' },
  { value: 'none', label: 'Sem boca' },
];

const SCAR_STYLES: Array<{ value: ScarStyle; label: string }> = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'eye_slash', label: 'Corte vertical no olho' },
  { value: 'cheek_cross', label: 'Cicatriz em X na bochecha' },
  { value: 'bridge_scar', label: 'Corte na ponte do nariz' },
  { value: 'lip_scar', label: 'Cicatriz no lábio' },
];

const FACE_PAINT_STYLES: Array<{ value: FacePaintStyle; label: string }> = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'tribal_brow', label: 'Marca tribal na testa' },
  { value: 'war_stripes', label: 'Faixas de guerra nas bochechas' },
  { value: 'rune_cheek', label: 'Runa arcana na face' },
  { value: 'jester_diamond', label: 'Losangos teatrais nos olhos' },
  { value: 'cyber_circuit', label: 'Circuito facial cibernético' },
  { value: 'under_eye_goth', label: 'Lágrimas góticas escuras' },
];

const InlineColorPicker: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({ label, value, onChange }) => (
  <label
    title={`${label}: ${value.toUpperCase()}`}
    className="flex items-center justify-between gap-2 py-1.5 px-2 rounded border border-[#dce4ec] dark:border-[#2a3548] bg-white dark:bg-[#1a2230] cursor-pointer"
  >
    <span className="text-[11px] font-medium text-[#2c3b4a] dark:text-[#cbd5e1] truncate">
      {label}
    </span>
    <input
      type="color"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
    />
  </label>
);

export const FaceTab: React.FC<FaceTabProps> = ({
  asset,
  lockedKeys,
  onToggleLock,
  onUpdateDefinition,
  onCameraPreset,
  onTriggerBlink,
}) => {
  const f = asset.definition.facial;
  const pal = asset.definition.visual.palette;
  const headLocks = getHeadSlotLocks(asset.definition.style, f.headFamily);
  const hairCfg: HairColorConfig = f.hairColor ?? {
    mode: 'solid',
    secondary: pal.clothTrim,
    root: pal.hair,
    tip: pal.clothTrim,
    highlightStrength: 0.45,
  };

  const setFace = <K extends keyof CharacterDefinition['facial']>(
    key: K,
    val: CharacterDefinition['facial'][K],
    label: string,
  ) => {
    onUpdateDefinition((draft) => {
      draft.facial[key] = val;
    }, label);
  };

  const patchHairColor = (patch: Partial<HairColorConfig>, label: string) => {
    onUpdateDefinition((draft) => {
      const base: HairColorConfig = draft.facial.hairColor ?? {
        mode: 'solid',
        secondary: draft.visual.palette.clothTrim,
        root: draft.visual.palette.hair,
        tip: draft.visual.palette.clothTrim,
        highlightStrength: 0.45,
      };
      draft.facial.hairColor = { ...base, ...patch };
    }, label);
  };

  return (
    <div className="space-y-1">
      {/* Quick Face Zoom Bar */}
      {onCameraPreset && (
        <div className="grid grid-cols-2 gap-1.5 pb-2 mb-1 border-b border-[#e2e8f0] dark:border-[#242e40]">
          <button
            type="button"
            onClick={() => onCameraPreset('face')}
            className="h-8 px-2.5 rounded-md border border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/10 dark:bg-[#14967f]/20 text-[#0f6858] dark:text-[#2dd4bf] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#0f6858]/15 transition-colors"
          >
            <Camera className="w-3.5 h-3.5" />
            Focar Rosto
          </button>
          <button
            type="button"
            onClick={() => onCameraPreset('three_quarter')}
            className="h-8 px-2.5 rounded-md border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#2c3b4a] dark:text-[#cbd5e1] text-xs font-medium flex items-center justify-center gap-1.5 hover:border-[#94a3b8] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Corpo Inteiro
          </button>
        </div>
      )}

      {/* 1. Hair, Bangs & Facial Hair */}
      <SectionGroup
        title="Cabelo, Cores e Barba"
        subtitle="23 cortes + 5 modos multicolor + 9 barbas"
        defaultOpen={true}
      >
        {headLocks.fullHeadActive && (
          <div
            role="status"
            className="mb-2 p-2 rounded-md border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-[11px] leading-snug text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2"
          >
            <div className="flex items-start gap-2">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">{headLocks.reason}</div>
                <div className="opacity-85 mt-0.5">
                  Cabelo e barba ficam ocultos sob o capacete fechado.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateDefinition((draft) => {
                  draft.style.helmet = 'none';
                }, 'Remover capacete')
              }
              className="shrink-0 px-2 py-1 rounded border border-amber-400/70 dark:border-amber-600/70 bg-white/80 dark:bg-amber-900/40 text-[10px] font-semibold hover:bg-white dark:hover:bg-amber-900/70"
            >
              Remover
            </button>
          </div>
        )}

        {headLocks.hairLocked && !headLocks.fullHeadActive && headLocks.hairReason && (
          <div
            role="status"
            className="mb-2 p-2 rounded-md border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-[11px] leading-snug text-amber-900 dark:text-amber-200 flex items-start gap-2"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Cabelo indisponível para cabeça bovina / minotauro</div>
              <div className="opacity-85 mt-0.5">{headLocks.hairReason}</div>
            </div>
          </div>
        )}

        <SelectControl
          label="Modelo de cabelo"
          value={f.hairStyle}
          options={HAIR_STYLES}
          lockKey="facial.hairStyle"
          locked={lockedKeys.has('facial.hairStyle')}
          disabled={headLocks.hairLocked}
          disabledReason={headLocks.hairReason ?? undefined}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('hairStyle', v, 'Alterar modelo de cabelo')}
        />
        <SelectControl
          label="Estilo de franja"
          value={f.bangsStyle}
          options={BANGS_STYLES}
          lockKey="facial.bangsStyle"
          locked={lockedKeys.has('facial.bangsStyle')}
          disabled={headLocks.hairLocked}
          disabledReason={headLocks.hairReason ?? undefined}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('bangsStyle', v, 'Alterar franja')}
        />
        <SliderControl
          label="Comprimento do cabelo"
          value={f.hairLength}
          min={0.6}
          max={1.5}
          step={0.04}
          unit="×"
          defaultValue={1.0}
          locked={headLocks.hairLocked}
          onChange={(v) => setFace('hairLength', v, 'Comprimento do cabelo')}
        />
        <SliderControl
          label="Volume do cabelo"
          value={f.hairVolume}
          min={0.7}
          max={1.45}
          step={0.04}
          unit="×"
          defaultValue={1.0}
          locked={headLocks.hairLocked}
          onChange={(v) => setFace('hairVolume', v, 'Volume do cabelo')}
        />

        {/* Multicolor Hair Studio Controls */}
        <div className="mt-2 p-2 rounded-md border border-[#dce4ec] dark:border-[#263143] bg-[#f8fafc] dark:bg-[#141b26] space-y-2">
          <div className="flex items-center justify-between text-[10px] font-semibold text-[#475569] dark:text-[#94a3b8]">
            <span>Tons rápidos de cabelo</span>
            <span className="font-mono-tabular uppercase">{pal.hair}</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {HAIR_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                title={sw.name}
                aria-label={`Cor de cabelo ${sw.name}`}
                onClick={() =>
                  onUpdateDefinition((d) => {
                    d.visual.palette.hair = sw.hex;
                  }, `Cor de cabelo: ${sw.name}`)
                }
                className={`h-5 rounded border transition-transform hover:scale-105 ${
                  pal.hair.toLowerCase() === sw.hex.toLowerCase()
                    ? 'ring-2 ring-[#0f6858] dark:ring-[#2dd4bf] border-white dark:border-[#0f172a]'
                    : 'border-black/15 dark:border-white/15'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
          </div>

          <SelectControl
            label="Estilo de coloração"
            value={hairCfg.mode}
            options={HAIR_COLOR_MODES}
            onChange={(mode) => patchHairColor({ mode }, `Coloração do cabelo: ${mode}`)}
          />

          <div className="grid grid-cols-2 gap-1.5">
            <InlineColorPicker
              label="Cor Base"
              value={pal.hair}
              onChange={(hex) =>
                onUpdateDefinition((d) => {
                  d.visual.palette.hair = hex;
                }, 'Cor do cabelo')
              }
            />
            <InlineColorPicker
              label="Sobrancelha"
              value={pal.eyebrow}
              onChange={(hex) =>
                onUpdateDefinition((d) => {
                  d.visual.palette.eyebrow = hex;
                }, 'Cor da sobrancelha')
              }
            />
          </div>

          {hairCfg.mode === 'ombre' && (
            <div className="grid grid-cols-2 gap-1.5">
              <InlineColorPicker
                label="Cor Raiz"
                value={hairCfg.root}
                onChange={(hex) => patchHairColor({ root: hex }, 'Cor da raiz do cabelo')}
              />
              <InlineColorPicker
                label="Cor Pontas"
                value={hairCfg.tip}
                onChange={(hex) => patchHairColor({ tip: hex }, 'Cor das pontas do cabelo')}
              />
            </div>
          )}

          {(hairCfg.mode === 'split' || hairCfg.mode === 'streaks') && (
            <InlineColorPicker
              label={hairCfg.mode === 'split' ? 'Cor Segunda Metade' : 'Cor das Mechas'}
              value={hairCfg.secondary}
              onChange={(hex) => patchHairColor({ secondary: hex }, 'Cor secundária do cabelo')}
            />
          )}

          {hairCfg.mode === 'tips' && (
            <InlineColorPicker
              label="Cor das Pontas (Dip-Dye)"
              value={hairCfg.tip}
              onChange={(hex) => patchHairColor({ tip: hex }, 'Cor das pontas do cabelo')}
            />
          )}

          <SliderControl
            label="Brilho / Reflexo do cabelo"
            value={hairCfg.highlightStrength}
            min={0}
            max={1}
            step={0.05}
            defaultValue={0.45}
            onChange={(v) => patchHairColor({ highlightStrength: v }, 'Brilho do cabelo')}
          />
        </div>

        <SelectControl
          label="Barba / Bigode"
          value={f.facialHair}
          options={FACIAL_HAIR_STYLES}
          lockKey="facial.facialHair"
          locked={lockedKeys.has('facial.facialHair')}
          disabled={headLocks.facialHairLocked}
          disabledReason={headLocks.reason ?? headLocks.hairReason ?? undefined}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('facialHair', v, 'Alterar barba')}
        />
      </SectionGroup>

      {/* 2. Eyes, Expression & Blinking */}
      <SectionGroup
        title="Olhos, Expressão e Piscada"
        subtitle="12 formatos, 10 pupilas, matriz 8×4 OoT e piscar animado"
        defaultOpen={true}
      >
        {(() => {
          const ootCode = encodeOotFaceExpression(f);
          return (
            <div className="mb-2 p-2 rounded-md border border-[#dce4ec] dark:border-[#263143] bg-[#f8fafc] dark:bg-[#141b26] space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold text-[#475569] dark:text-[#94a3b8]">
                  Matriz Combinada OoT (8 Olhos × 4 Bocas)
                </span>
                <span
                  title="Codificação 1-byte estilo Ocarina of Time: (eyeState << 4) | mouthState"
                  className="px-1.5 py-0.5 rounded bg-[#0f6858]/15 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf] font-mono-tabular font-semibold"
                >
                  {ootCode.hex} · {ootCode.eyeState}×{ootCode.mouthState}
                </span>
              </div>
              <SelectControl
                label="Expressão combinada"
                value={f.expression ?? 'auto'}
                options={[
                  { value: 'auto', label: 'Automática (pelos sliders)' },
                  { value: 'neutral', label: 'Neutra (OPEN × CLOSED)' },
                  { value: 'happy', label: 'Feliz / Sorriso (OPEN × SMILE)' },
                  { value: 'determined', label: 'Determinada (HALF × CLOSED)' },
                  { value: 'angry', label: 'Fúria / Combate (HALF × SLIGHT)' },
                  { value: 'surprised', label: 'Surpresa (SHOCK × WIDE)' },
                  { value: 'shock', label: 'Choque / Dano (SHOCK × WIDE)' },
                  { value: 'sad', label: 'Melancólica (DOWN × SLIGHT)' },
                  { value: 'wink', label: 'Piscadela (CLTIGHT × SMILE)' },
                ] as Array<{ value: FaceExpressionId; label: string }>}
                lockKey="facial.expression"
                locked={lockedKeys.has('facial.expression')}
                onToggleLock={onToggleLock}
                onChange={(v) => setFace('expression', v, 'Alterar expressão combinada')}
              />
            </div>
          );
        })()}
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-1 border-b border-[#e2e8f0] dark:border-[#242e40]">
          <ToggleControl
            label="Piscar olhos automaticamente"
            checked={f.blinkEnabled ?? true}
            onChange={(v) => setFace('blinkEnabled', v, 'Piscar olhos automaticamente')}
          />
          {onTriggerBlink && (
            <button
              type="button"
              onClick={onTriggerBlink}
              disabled={f.eyeCount <= 0}
              className="shrink-0 h-7 px-2.5 rounded-md border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#0f6858] dark:text-[#2dd4bf] text-[11px] font-semibold flex items-center gap-1 hover:border-[#0f6858] dark:hover:border-[#2dd4bf] disabled:opacity-40 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              Piscar
            </button>
          )}
        </div>
        {(f.blinkEnabled ?? true) && (
          <SelectControl
            label="Ritmo de piscada"
            value={f.blinkRate ?? 'natural'}
            options={BLINK_RATES}
            onChange={(v) => setFace('blinkRate', v, 'Ritmo de piscada')}
          />
        )}
        <SliderControl
          label="Quantidade de olhos (0–6)"
          value={f.eyeCount}
          min={0}
          max={6}
          step={1}
          defaultValue={2}
          lockKey="facial.eyeCount"
          locked={lockedKeys.has('facial.eyeCount')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('eyeCount', Math.round(v), 'Quantidade de olhos')}
        />
        <SelectControl
          label="Formato dos olhos"
          value={f.eyeShape}
          options={EYE_SHAPES}
          lockKey="facial.eyeShape"
          locked={lockedKeys.has('facial.eyeShape')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('eyeShape', v, 'Formato dos olhos')}
        />
        <SelectControl
          label="Pupila"
          value={f.pupilStyle}
          options={PUPIL_STYLES}
          lockKey="facial.pupilStyle"
          locked={lockedKeys.has('facial.pupilStyle')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('pupilStyle', v, 'Estilo da pupila')}
        />
        <SelectControl
          label="Brilho ocular (Catchlight)"
          value={f.eyeHighlight ?? 'dual'}
          options={EYE_HIGHLIGHTS}
          lockKey="facial.eyeHighlight"
          locked={lockedKeys.has('facial.eyeHighlight')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('eyeHighlight', v, 'Estilo de brilho ocular')}
        />
        <SliderControl
          label="Tamanho dos olhos"
          value={f.eyeScale}
          min={0.65}
          max={1.55}
          step={0.04}
          unit="×"
          defaultValue={1.08}
          lockKey="facial.eyeScale"
          locked={lockedKeys.has('facial.eyeScale')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('eyeScale', v, 'Tamanho dos olhos')}
        />
        <SliderControl
          label="Tamanho da íris"
          value={f.irisSize ?? 1.0}
          min={0.7}
          max={1.35}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          lockKey="facial.irisSize"
          locked={lockedKeys.has('facial.irisSize')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('irisSize', v, 'Tamanho da íris')}
        />
        <SliderControl
          label="Abertura das pálpebras"
          value={f.eyelidOpenness ?? 1.0}
          min={0.3}
          max={1.15}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          lockKey="facial.eyelidOpenness"
          locked={lockedKeys.has('facial.eyelidOpenness')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('eyelidOpenness', v, 'Abertura das pálpebras')}
        />
        <SliderControl
          label="Espaçamento"
          value={f.eyeSpacing}
          min={0.72}
          max={1.32}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('eyeSpacing', v, 'Espaçamento dos olhos')}
        />
        <SliderControl
          label="Altura vertical"
          value={f.eyeHeight}
          min={-0.06}
          max={0.06}
          step={0.005}
          defaultValue={0}
          onChange={(v) => setFace('eyeHeight', v, 'Altura dos olhos')}
        />
        <SliderControl
          label="Inclinação (Canthal Tilt)"
          value={f.eyeTilt}
          min={-0.35}
          max={0.35}
          step={0.02}
          defaultValue={0}
          onChange={(v) => setFace('eyeTilt', v, 'Inclinação dos olhos')}
        />
        <SliderControl
          label="Delineador / Cílios"
          value={f.eyeliner}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.25}
          onChange={(v) => setFace('eyeliner', v, 'Delineador')}
        />
        <SliderControl
          label="Sombra nos olhos (Maquiagem)"
          value={f.eyeshadow ?? 0}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0}
          onChange={(v) => setFace('eyeshadow', v, 'Sombra nos olhos')}
        />
        <SliderControl
          label="Olheiras / Profundidade"
          value={f.eyeBags ?? 0}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0}
          onChange={(v) => setFace('eyeBags', v, 'Olheiras e profundidade')}
        />
        <SliderControl
          label="Brilho místico da íris"
          value={f.eyeGlow ?? 0}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0}
          onChange={(v) => setFace('eyeGlow', v, 'Brilho místico da íris')}
        />
        <div className="grid grid-cols-2 gap-1.5 mt-1.5">
          <InlineColorPicker
            label="Íris Esq."
            value={pal.eye}
            onChange={(hex) =>
              onUpdateDefinition((d) => {
                d.visual.palette.eye = hex;
              }, 'Cor da íris esquerda')
            }
          />
          <InlineColorPicker
            label="Íris Dir."
            value={pal.eyeSecondary}
            onChange={(hex) =>
              onUpdateDefinition((d) => {
                d.visual.palette.eyeSecondary = hex;
              }, 'Cor da íris direita (heterocromia)')
            }
          />
        </div>
        <div className="mt-1.5">
          <InlineColorPicker
            label="Esclera (Branco do olho)"
            value={pal.sclera}
            onChange={(hex) =>
              onUpdateDefinition((d) => {
                d.visual.palette.sclera = hex;
              }, 'Cor da esclera')
            }
          />
        </div>
      </SectionGroup>

      {/* 3. Eyebrows */}
      <SectionGroup title="Sobrancelhas" defaultOpen={false}>
        <SelectControl
          label="Estilo da sobrancelha"
          value={f.browStyle}
          options={BROW_STYLES}
          onChange={(v) => setFace('browStyle', v, 'Estilo da sobrancelha')}
        />
        <SliderControl
          label="Espessura"
          value={f.browThickness}
          min={0.5}
          max={1.6}
          step={0.05}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('browThickness', v, 'Espessura da sobrancelha')}
        />
        <SliderControl
          label="Altura"
          value={f.browHeight}
          min={-0.04}
          max={0.05}
          step={0.005}
          defaultValue={0}
          onChange={(v) => setFace('browHeight', v, 'Altura da sobrancelha')}
        />
        <SliderControl
          label="Ângulo (Bravo ↔ Surpreso)"
          value={f.browAngle}
          min={-0.35}
          max={0.35}
          step={0.02}
          defaultValue={0}
          onChange={(v) => setFace('browAngle', v, 'Ângulo da sobrancelha')}
        />
      </SectionGroup>

      {/* 4. Sculpted 3D Nose & Ears */}
      <SectionGroup title="Nariz 3D e Orelhas" defaultOpen={false}>
        <SelectControl
          label="Formato do nariz"
          value={f.noseStyle}
          options={NOSE_STYLES}
          onChange={(v) => setFace('noseStyle', v, 'Formato do nariz')}
        />
        <SliderControl
          label="Largura do nariz"
          value={f.noseWidth}
          min={0.6}
          max={1.5}
          step={0.04}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('noseWidth', v, 'Largura do nariz')}
        />
        <SliderControl
          label="Comprimento do nariz"
          value={f.noseLength}
          min={0.65}
          max={1.45}
          step={0.04}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('noseLength', v, 'Comprimento do nariz')}
        />
        <SliderControl
          label="Projeção 3D do nariz"
          value={f.noseProjection}
          min={0.5}
          max={1.6}
          step={0.05}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('noseProjection', v, 'Projeção do nariz')}
        />
        <SelectControl
          label="Orelhas 3D"
          value={f.earStyle}
          options={EAR_STYLES}
          onChange={(v) => setFace('earStyle', v, 'Estilo das orelhas')}
        />
        <SliderControl
          label="Tamanho das orelhas"
          value={f.earScale}
          min={0.6}
          max={1.5}
          step={0.04}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('earScale', v, 'Tamanho das orelhas')}
        />
      </SectionGroup>

      {/* 5. Mouth & Lips */}
      <SectionGroup title="Boca e Lábios" defaultOpen={false}>
        <SelectControl
          label="Expressão da boca"
          value={f.mouthStyle}
          options={MOUTH_STYLES}
          lockKey="facial.mouthStyle"
          locked={lockedKeys.has('facial.mouthStyle')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('mouthStyle', v, 'Expressão da boca')}
        />
        <SliderControl
          label="Largura da boca"
          value={f.mouthWidth}
          min={0.65}
          max={1.45}
          step={0.04}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('mouthWidth', v, 'Largura da boca')}
        />
        <SliderControl
          label="Volume dos lábios"
          value={f.lipThickness}
          min={0.5}
          max={1.6}
          step={0.05}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('lipThickness', v, 'Volume dos lábios')}
        />
        <SliderControl
          label="Altura da boca"
          value={f.mouthHeight}
          min={-0.04}
          max={0.04}
          step={0.004}
          defaultValue={0}
          onChange={(v) => setFace('mouthHeight', v, 'Altura da boca')}
        />
        <div className="mt-1.5">
          <InlineColorPicker
            label="Cor dos Lábios"
            value={pal.lip}
            onChange={(hex) =>
              onUpdateDefinition((d) => {
                d.visual.palette.lip = hex;
              }, 'Cor dos lábios')
            }
          />
        </div>
      </SectionGroup>

      {/* 6. Cranium & Head Sculpture */}
      <SectionGroup title="Crânio, Espécie e Mandíbula" defaultOpen={false}>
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
              if (val === 'bovine') {
                draft.facial.snoutLength = 1.05;
                draft.facial.earStyle = 'bovine';
                draft.facial.noseStyle = 'snout';
              } else if (val === 'feline') {
                draft.facial.snoutLength = 0.42;
                draft.facial.earStyle = 'feline';
                draft.facial.eyeShape = 'cat';
                draft.facial.pupilStyle = 'slit';
              } else if (val === 'reptilian') {
                draft.facial.snoutLength = 0.72;
                draft.facial.earStyle = 'none';
                draft.facial.pupilStyle = 'slit';
                draft.facial.noseStyle = 'snout';
              } else if (val === 'elf') {
                draft.facial.snoutLength = 0;
                draft.facial.earStyle = 'long_elf';
              } else if (val === 'orc') {
                draft.facial.snoutLength = 0.1;
                draft.facial.earStyle = 'goblin';
                draft.facial.jawWidth = 1.22;
              } else if (val === 'mechanical') {
                draft.facial.snoutLength = 0;
                draft.facial.earStyle = 'mechanical';
              } else if (val === 'skeletal') {
                draft.facial.snoutLength = 0;
                draft.facial.earStyle = 'none';
                draft.facial.noseStyle = 'flat';
                draft.facial.browStyle = 'none';
                draft.facial.hairStyle = 'none';
                draft.facial.facialHair = 'none';
                draft.facial.blush = 0;
              } else {
                draft.facial.snoutLength = 0;
                draft.facial.earStyle = 'human';
                if (draft.facial.noseStyle === 'snout') draft.facial.noseStyle = 'straight';
              }
              enforceHeadgearConstraints(draft);
            }, 'Trocar família de cabeça')
          }
        />
        <SliderControl
          label="Largura do crânio"
          value={f.headWidth}
          min={0.78}
          max={1.28}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('headWidth', v, 'Largura do crânio')}
        />
        <SliderControl
          label="Comprimento do rosto"
          value={f.headLength}
          min={0.82}
          max={1.24}
          step={0.02}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('headLength', v, 'Comprimento do rosto')}
        />
        <SliderControl
          label="Largura da mandíbula"
          value={f.jawWidth}
          min={0.62}
          max={1.42}
          step={0.03}
          unit="×"
          defaultValue={0.95}
          lockKey="facial.jawWidth"
          locked={lockedKeys.has('facial.jawWidth')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('jawWidth', v, 'Largura da mandíbula')}
        />
        <SliderControl
          label="Comprimento do queixo"
          value={f.chinLength}
          min={0.68}
          max={1.36}
          step={0.03}
          unit="×"
          defaultValue={1.0}
          onChange={(v) => setFace('chinLength', v, 'Comprimento do queixo')}
        />
        <SliderControl
          label="Maçãs do rosto"
          value={f.cheekboneProminence}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.45}
          onChange={(v) => setFace('cheekboneProminence', v, 'Maçãs do rosto')}
        />
        <SliderControl
          label="Arco superciliar (Testa)"
          value={f.browRidge}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.35}
          onChange={(v) => setFace('browRidge', v, 'Arco superciliar')}
        />
        <SliderControl
          label="Projeção do focinho"
          value={f.snoutLength}
          min={0}
          max={1.35}
          step={0.05}
          defaultValue={0}
          lockKey="facial.snoutLength"
          locked={lockedKeys.has('facial.snoutLength')}
          onToggleLock={onToggleLock}
          onChange={(v) => setFace('snoutLength', v, 'Focinho')}
        />
      </SectionGroup>

      {/* 7. Markings, Scars & Makeup */}
      <SectionGroup title="Cicatrizes, Pintura e Detalhes" defaultOpen={false}>
        <SelectControl
          label="Cicatriz facial"
          value={f.scar}
          options={SCAR_STYLES}
          onChange={(v) => setFace('scar', v, 'Alterar cicatriz')}
        />
        <SelectControl
          label="Pintura facial / Runas"
          value={f.facePaint}
          options={FACE_PAINT_STYLES}
          onChange={(v) => setFace('facePaint', v, 'Alterar pintura facial')}
        />
        <SliderControl
          label="Rubor nas bochechas (Blush)"
          value={f.blush}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0.15}
          onChange={(v) => setFace('blush', v, 'Rubor nas bochechas')}
        />
        <SliderControl
          label="Sardas (Freckles)"
          value={f.freckles}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0}
          onChange={(v) => setFace('freckles', v, 'Sardas')}
        />
        <SliderControl
          label="Rugas / Linhas de expressão"
          value={f.wrinkles}
          min={0}
          max={1}
          step={0.05}
          defaultValue={0}
          onChange={(v) => setFace('wrinkles', v, 'Linhas de expressão')}
        />
        <div className="mt-1.5">
          <InlineColorPicker
            label="Cor Pintura / Maquiagem"
            value={pal.makeup}
            onChange={(hex) =>
              onUpdateDefinition((d) => {
                d.visual.palette.makeup = hex;
              }, 'Cor de pintura facial')
            }
          />
        </div>
      </SectionGroup>
    </div>
  );
};
