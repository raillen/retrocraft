import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  Image as ImageIcon,
  Layers,
  Upload,
  X,
} from 'lucide-react';
import type { BuiltCharacterAsset, CharacterDefinition } from '../../domain/types';
import {
  exportAtlasPng,
  exportCharacterGlb,
  exportCharacterObj,
  exportRecipeJson,
  exportShaderManifestJson,
  parseImportedRecipeJson,
  type GlbMaterialMode,
} from '../../export/exporters';

interface ExportDialogProps {
  open: boolean;
  asset: BuiltCharacterAsset;
  onClose: () => void;
  onImportRecipe: (def: CharacterDefinition) => void;
  onNotify: (msg: string) => void;
  onCaptureScreenshot?: (opts: { width?: number; height?: number; suffix: string }) => void;
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  open,
  asset,
  onClose,
  onImportRecipe,
  onNotify,
  onCaptureScreenshot,
}) => {
  const [busyFormat, setBusyFormat] = useState<string | null>(null);
  const [glbMaterialMode, setGlbMaterialMode] = useState<GlbMaterialMode>('standard');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleGlb = async () => {
    setBusyFormat('glb');
    try {
      const filename = await exportCharacterGlb(asset, { materialMode: glbMaterialMode });
      const modeLabel = glbMaterialMode === 'unlit' ? 'KHR_materials_unlit' : 'PBR Padrão';
      onNotify(`Exportado ${filename} (${modeLabel}, rig, atlas, animações e sockets).`);
    } catch (err) {
      onNotify(`Falha na exportação GLB: ${err instanceof Error ? err.message : 'erro desconhecido'}`);
    } finally {
      setBusyFormat(null);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const def = parseImportedRecipeJson(String(reader.result ?? ''));
        onImportRecipe(def);
        onNotify(`Receita "${def.name}" (${def.seed}) importada com sucesso.`);
        onClose();
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'JSON inválido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/55 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        className="w-full max-w-lg rounded-xl border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#e2e8f0] dark:border-[#242e40]">
          <div>
            <h2
              id="export-dialog-title"
              className="text-sm font-bold text-[#17212b] dark:text-[#e6edf5]"
            >
              Exportar e Importar Pacote (ADR-07)
            </h2>
            <p className="text-xs text-[#53667a] dark:text-[#8f9fb3]">
              {asset.definition.name} · {asset.definition.seed} · {asset.mesh.triangleCount} tris ·{' '}
              {asset.skeleton.bones.length} ossos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de exportação"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#53667a] hover:text-[#17212b] dark:text-[#8f9fb3] dark:hover:text-[#e6edf5] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* QA Readiness Strip */}
        <div className="px-5 py-2.5 bg-[#f4f7fa] dark:bg-[#121721] border-b border-[#e2e8f0] dark:border-[#242e40] flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 font-medium text-[#0f6858] dark:text-[#2dd4bf]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {asset.validation.passed
              ? 'Pronto para Godot, Unity, Unreal e Three.js'
              : 'Verifique os alertas de QA antes de publicar'}
          </span>
          <span className="font-mono-tabular text-[11px] text-[#53667a] dark:text-[#8f9fb3]">
            {(asset.validation.estimatedMeshBytes / 1024).toFixed(1)} KB
          </span>
        </div>

        {/* Export Options */}
        <div className="p-5 space-y-2.5">
          {/* Portable glTF Material Mode Selector (ADR-07 / R11) */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#dce4ec] dark:border-[#2a3548] bg-[#f8fafc] dark:bg-[#131924]">
            <span className="text-[11px] font-medium text-[#475569] dark:text-[#94a3b8]">
              Material glTF (.GLB)
            </span>
            <div
              role="group"
              aria-label="Modo de material para exportação GLB"
              className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#e2e8f0] dark:bg-[#1e2636]"
            >
              <button
                type="button"
                aria-pressed={glbMaterialMode === 'standard'}
                onClick={() => setGlbMaterialMode('standard')}
                className={`h-7 px-2.5 rounded text-[11px] font-semibold transition-colors ${
                  glbMaterialMode === 'standard'
                    ? 'bg-white dark:bg-[#0f172a] text-[#0f6858] dark:text-[#2dd4bf] shadow-xs'
                    : 'text-[#4f6275] dark:text-[#9aa9bc]'
                }`}
              >
                PBR Padrão
              </button>
              <button
                type="button"
                aria-pressed={glbMaterialMode === 'unlit'}
                onClick={() => setGlbMaterialMode('unlit')}
                className={`h-7 px-2.5 rounded text-[11px] font-semibold transition-colors ${
                  glbMaterialMode === 'unlit'
                    ? 'bg-white dark:bg-[#0f172a] text-[#0f6858] dark:text-[#2dd4bf] shadow-xs'
                    : 'text-[#4f6275] dark:text-[#9aa9bc]'
                }`}
              >
                Unlit Retrô
              </button>
            </div>
          </div>

          {/* Primary Game-Ready GLB */}
          <button
            type="button"
            disabled={busyFormat !== null}
            onClick={handleGlb}
            className="w-full p-3.5 rounded-lg border-2 border-[#0f6858] dark:border-[#14967f] bg-[#0f6858]/[0.06] dark:bg-[#14967f]/15 hover:bg-[#0f6858]/[0.12] dark:hover:bg-[#14967f]/25 text-left flex items-center justify-between gap-3 transition-colors disabled:opacity-60"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#0f6858] dark:bg-[#14967f] text-white flex items-center justify-center shrink-0">
                <Box className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#17212b] dark:text-[#e6edf5]">
                  Exportar GLB Completo (Game-Ready)
                </div>
                <div className="text-[11px] text-[#4f6275] dark:text-[#9aa9bc] mt-0.5">
                  SkinnedMesh + AO + {asset.skeleton.bones.length} ossos + atlas {asset.atlas.width}² + 5
                  animações + {asset.morphology.sockets.length} sockets.
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md bg-[#0f6858] dark:bg-[#14967f] text-white text-xs font-semibold shrink-0">
              <Download className="w-3.5 h-3.5" />
              {busyFormat === 'glb' ? 'Gerando...' : '.GLB'}
            </span>
          </button>

          {/* Secondary Export Grid */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const file = exportCharacterObj(asset);
                onNotify(`Malha estática exportada: ${file}`);
              }}
              className="p-3 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] hover:border-[#0f6858] dark:hover:border-[#14967f] text-left transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#17212b] dark:text-[#e6edf5]">
                <Layers className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
                Malha estática (.OBJ)
              </div>
              <div className="text-[11px] text-[#53667a] dark:text-[#8f9fb3] mt-1">
                Bind-pose com UVs, normais e grupos semânticos.
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                const file = exportAtlasPng(asset);
                onNotify(`Atlas de textura salvo: ${file}`);
              }}
              className="p-3 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] hover:border-[#0f6858] dark:hover:border-[#14967f] text-left transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#17212b] dark:text-[#e6edf5]">
                <ImageIcon className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
                Atlas de textura (.PNG)
              </div>
              <div className="text-[11px] text-[#53667a] dark:text-[#8f9fb3] mt-1">
                PNG {asset.atlas.width}×{asset.atlas.height}px sem compressão com perdas.
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                const file = exportRecipeJson(asset);
                onNotify(`Receita determinística exportada: ${file}`);
              }}
              className="p-3 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] hover:border-[#0f6858] dark:hover:border-[#14967f] text-left transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#17212b] dark:text-[#e6edf5]">
                <FileJson className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
                Receita JSON (v1.0)
              </div>
              <div className="text-[11px] text-[#53667a] dark:text-[#8f9fb3] mt-1">
                Reproduz o personagem bit a bit a partir da semente.
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                const file = exportShaderManifestJson(asset);
                onNotify(`Manifesto de shader salvo: ${file}`);
              }}
              className="p-3 rounded-lg border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#1b2230] hover:border-[#0f6858] dark:hover:border-[#14967f] text-left transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#17212b] dark:text-[#e6edf5]">
                <FileCode2 className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
                Manifesto Shader (.JSON)
              </div>
              <div className="text-[11px] text-[#53667a] dark:text-[#8f9fb3] mt-1">
                Parâmetros PS1, LODs, sockets e clipes para engines externas.
              </div>
            </button>
          </div>

          {/* Synchronous High-Resolution Studio PNG Capture (§25.5) */}
          {onCaptureScreenshot && (
            <div className="px-3 py-2.5 rounded-lg border border-[#dce4ec] dark:border-[#2a3548] bg-[#f8fafc] dark:bg-[#131924]">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-semibold text-[#334155] dark:text-[#cbd5e1]">
                  Captura PNG Síncrona (Alta Resolução)
                </span>
                <span className="text-[10px] font-mono-tabular text-[#64748b] dark:text-[#94a3b8]">
                  renderFrame() direto
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Viewport', suffix: 'studio' },
                  { label: '1080×1080', width: 1080, height: 1080, suffix: '1080x1080' },
                  { label: '1920×1080', width: 1920, height: 1080, suffix: '1920x1080' },
                  { label: '4K UHD', width: 3840, height: 2160, suffix: '3840x2160' },
                ].map((preset) => (
                  <button
                    key={preset.suffix}
                    type="button"
                    onClick={() =>
                      onCaptureScreenshot({
                        width: preset.width,
                        height: preset.height,
                        suffix: preset.suffix,
                      })
                    }
                    className="h-7 px-2 rounded border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#1b2230] hover:border-[#0f6858] dark:hover:border-[#14967f] text-[11px] font-semibold text-[#17212b] dark:text-[#e6edf5] transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Import Recipe */}
          <div className="pt-2 border-t border-[#e2e8f0] dark:border-[#242e40] flex items-center justify-between gap-3">
            <div className="text-[11px] text-[#53667a] dark:text-[#8f9fb3]">
              Importar uma receita JSON salva anteriormente:
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-[#cbd5e1] dark:border-[#334155] text-xs font-semibold text-[#17212b] dark:text-[#e6edf5] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b] shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar JSON
            </button>
          </div>

          {importError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {importError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
