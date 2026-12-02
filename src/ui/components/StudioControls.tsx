import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Lock, RotateCcw, Unlock } from 'lucide-react';
import type { ProceduralAtlasData } from '../../domain/types';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  defaultValue?: number;
  lockKey?: string;
  locked?: boolean;
  onToggleLock?: (key: string) => void;
  onChange: (value: number) => void;
}

export const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  defaultValue,
  lockKey,
  locked = false,
  onToggleLock,
  onChange,
}) => {
  const id = useId();
  const formatted = step >= 1 ? `${Math.round(value)}${unit}` : `${value.toFixed(2)}${unit}`;

  return (
    <div className="py-1.5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <label
          htmlFor={id}
          className="text-xs font-medium text-[#2c3b4a] dark:text-[#cbd5e1] truncate"
        >
          {label}
        </label>
        <div className="flex items-center gap-1 shrink-0">
          <span className="font-mono-tabular text-[11px] text-[#4f6275] dark:text-[#9aa9bc] min-w-[3.4rem] text-right">
            {formatted}
          </span>
          {defaultValue !== undefined && Math.abs(value - defaultValue) > step * 0.5 && !locked && (
            <button
              type="button"
              onClick={() => onChange(defaultValue)}
              title={`Restaurar ${label}`}
              aria-label={`Restaurar ${label} para padrão`}
              className="p-1 rounded text-[#5c7084] hover:text-[#17212b] dark:text-[#8b9bb0] dark:hover:text-[#e6edf5] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          {lockKey && onToggleLock && (
            <button
              type="button"
              onClick={() => onToggleLock(lockKey)}
              aria-pressed={locked}
              aria-label={locked ? `Desbloquear ${label}` : `Travar ${label} contra aleatorização`}
              title={locked ? 'Travado contra aleatorização' : 'Travar parâmetro'}
              className={`p-1 rounded transition-colors ${
                locked
                  ? 'text-[#0f6858] dark:text-[#2dd4bf] bg-[#0f6858]/10 dark:bg-[#14967f]/20'
                  : 'text-[#64748b] hover:text-[#17212b] dark:text-[#7f90a6] dark:hover:text-[#e6edf5] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
              }`}
            >
              {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>
      <input
        id={id}
        type="range"
        className="studio-range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={locked}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
};

interface SelectControlProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  lockKey?: string;
  locked?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onToggleLock?: (key: string) => void;
  onChange: (value: T) => void;
}

export function SelectControl<T extends string>({
  label,
  value,
  options,
  lockKey,
  locked = false,
  disabled = false,
  disabledReason,
  onToggleLock,
  onChange,
}: SelectControlProps<T>) {
  const id = useId();
  const isDisabled = locked || disabled;
  return (
    <div className="py-1.5">
      <div className="flex items-center justify-between gap-2 mb-1">
        <label
          htmlFor={id}
          className={`text-xs font-medium ${
            disabled
              ? 'text-[#7b8da0] dark:text-[#6b7b90]'
              : 'text-[#2c3b4a] dark:text-[#cbd5e1]'
          }`}
        >
          {label}
        </label>
        <div className="flex items-center gap-1 shrink-0">
          {disabled && disabledReason && (
            <span
              title={disabledReason}
              className="text-[10px] font-medium text-amber-700 dark:text-amber-300"
            >
              Bloqueado
            </span>
          )}
          {lockKey && onToggleLock && !disabled && (
            <button
              type="button"
              onClick={() => onToggleLock(lockKey)}
              aria-pressed={locked}
              aria-label={locked ? `Desbloquear ${label}` : `Travar ${label}`}
              title={locked ? 'Travado contra aleatorização' : 'Travar parâmetro'}
              className={`p-1 rounded transition-colors ${
                locked
                  ? 'text-[#0f6858] dark:text-[#2dd4bf] bg-[#0f6858]/10 dark:bg-[#14967f]/20'
                  : 'text-[#64748b] hover:text-[#17212b] dark:text-[#7f90a6] dark:hover:text-[#e6edf5] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]'
              }`}
            >
              {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>
      <select
        id={id}
        value={value}
        disabled={isDisabled}
        title={disabled ? disabledReason : undefined}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-full h-9 px-2.5 text-xs font-medium rounded-md border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1e2636] text-[#17212b] dark:text-[#e6edf5] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface ToggleControlProps {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const ToggleControl: React.FC<ToggleControlProps> = ({
  label,
  description,
  checked,
  disabled = false,
  onChange,
}) => {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={`flex items-start justify-between gap-3 py-2 select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-[#1e2c3a] dark:text-[#dbe4ee]">
          {label}
        </span>
        {description && (
          <span className="block text-[11px] leading-snug text-[#53667a] dark:text-[#8f9fb3] mt-0.5">
            {description}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 shrink-0 rounded accent-[#0f6858] dark:accent-[#14967f]"
      />
    </label>
  );
};

interface SectionGroupProps {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export const SectionGroup: React.FC<SectionGroupProps> = ({
  title,
  subtitle,
  defaultOpen = true,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-[#e2e8f0] dark:border-[#242e40] last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 py-2.5 px-1 text-left hover:text-[#0f6858] dark:hover:text-[#2dd4bf] transition-colors"
      >
        <span className="min-w-0">
          <span className="block text-xs font-semibold tracking-wide text-[#1e2c3a] dark:text-[#e2e8f0]">
            {title}
          </span>
          {subtitle && (
            <span className="block text-[11px] text-[#55687c] dark:text-[#8f9fb3]">
              {subtitle}
            </span>
          )}
        </span>
        {open ? (
          <ChevronDown className="w-4 h-4 shrink-0 text-[#55687c] dark:text-[#8f9fb3]" />
        ) : (
          <ChevronRight className="w-4 h-4 shrink-0 text-[#55687c] dark:text-[#8f9fb3]" />
        )}
      </button>
      {open && <div className="pb-3 pt-0.5 px-1">{children}</div>}
    </section>
  );
};

export const AtlasPreviewCanvas: React.FC<{ atlas: ProceduralAtlasData }> = ({ atlas }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = atlas.width;
    canvas.height = atlas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(atlas.width, atlas.height);
    // Flip vertically so canvas top shows v = 1 (Face/Head top-left) matching UV map intuition
    for (let y = 0; y < atlas.height; y++) {
      const srcRow = (atlas.height - 1 - y) * atlas.width * 4;
      const dstRow = y * atlas.width * 4;
      imgData.data.set(atlas.rgba.subarray(srcRow, srcRow + atlas.width * 4), dstRow);
    }
    ctx.putImageData(imgData, 0, 0);
  }, [atlas]);

  return (
    <div className="rounded-lg border border-[#d4dde6] dark:border-[#2c384b] bg-[#f1f5f9] dark:bg-[#0f141d] p-2">
      <div className="flex items-center justify-between mb-1.5 text-[11px] text-[#4f6275] dark:text-[#9aa9bc]">
        <span className="font-medium flex items-center gap-1.5">
          Atlas UV Procedural
          {atlas.hasAlphaCutout && (
            <span className="text-[9px] font-semibold uppercase tracking-wide px-1 py-0.5 rounded bg-[#0f6858]/15 dark:bg-[#14967f]/25 text-[#0f6858] dark:text-[#2dd4bf]">
              Alpha Mask
            </span>
          )}
        </span>
        <span className="font-mono-tabular">
          {atlas.width}×{atlas.height} · #{atlas.hash}
        </span>
      </div>
      <div
        className={`relative aspect-square w-full max-w-[200px] mx-auto overflow-hidden rounded border border-[#cbd5e1] dark:border-[#2c384b] ${
          atlas.hasAlphaCutout ? 'alpha-checkerboard' : 'bg-[#17212b]'
        }`}
      >
        <canvas
          ref={canvasRef}
          aria-label={`Pré-visualização do atlas de textura procedural ${atlas.width} por ${atlas.height} pixels`}
          className="w-full h-full block"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>
    </div>
  );
};
