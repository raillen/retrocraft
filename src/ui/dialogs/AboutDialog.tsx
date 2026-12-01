import React, { useEffect } from 'react';
import { Keyboard, Layers, ShieldCheck, X } from 'lucide-react';

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: 'Setas (← ↑ ↓ →)', desc: 'Orbitar câmera no visualizador 3D' },
  { keys: 'Shift + Setas', desc: 'Mover enquadramento (pan)' },
  { keys: '+ / -', desc: 'Aproximar ou afastar câmera (zoom)' },
  { keys: 'F', desc: 'Enquadrar personagem inteiro (3/4)' },
  { keys: 'Espaço', desc: 'Pausar ou retomar animação' },
  { keys: 'Ctrl + Z / Ctrl + Y', desc: 'Desfazer ou refazer alteração' },
  { keys: 'R', desc: 'Aleatorizar respeitando travas' },
];

export const AboutDialog: React.FC<AboutDialogProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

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
        aria-labelledby="about-dialog-title"
        className="w-full max-w-lg rounded-xl border border-[#d4dde6] dark:border-[#2a3548] bg-white dark:bg-[#171d28] shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#e2e8f0] dark:border-[#242e40]">
          <div>
            <h2
              id="about-dialog-title"
              className="text-sm font-bold text-[#17212b] dark:text-[#e6edf5]"
            >
              Sobre o RetroCraft Studio
            </h2>
            <p className="text-xs text-[#53667a] dark:text-[#8f9fb3]">
              Motor procedural clean-room · Determinístico · Estética PS1
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela sobre"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#53667a] hover:text-[#17212b] dark:text-[#8f9fb3] dark:hover:text-[#e6edf5] hover:bg-[#edf2f7] dark:hover:bg-[#232c3b]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-[#334155] dark:text-[#cbd5e1] leading-relaxed">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg border border-[#e2e8f0] dark:border-[#242e40] bg-[#f8fafc] dark:bg-[#121822]">
              <div className="flex items-center gap-1.5 font-semibold text-[#17212b] dark:text-[#e6edf5] mb-1">
                <Layers className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
                100% Procedural
              </div>
              <p className="text-[11px] text-[#53667a] dark:text-[#94a3b8]">
                Malhas geradas por código via lofting superelíptico, grafo morfológico tipado (ADR-01),
                rig LBS automático e atlas pintado por semente — sem Blender ou bibliotecas prontas.
              </p>
            </div>
            <div className="p-3 rounded-lg border border-[#e2e8f0] dark:border-[#242e40] bg-[#f8fafc] dark:bg-[#121822]">
              <div className="flex items-center gap-1.5 font-semibold text-[#17212b] dark:text-[#e6edf5] mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
                Gate ADR-03 & QA
              </div>
              <p className="text-[11px] text-[#53667a] dark:text-[#94a3b8]">
                Todos os efeitos retrô (Vertex Snap, UV Afim, 15-bit, Bayer 4×4) são camadas
                independentes. Use o perfil Sem Efeitos (Gate) para auditar a forma pura.
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 font-semibold text-[#17212b] dark:text-[#e6edf5] mb-2">
              <Keyboard className="w-3.5 h-3.5 text-[#0f6858] dark:text-[#2dd4bf]" />
              Atalhos de Teclado e Acessibilidade
            </div>
            <div className="rounded-lg border border-[#e2e8f0] dark:border-[#242e40] divide-y divide-[#e2e8f0] dark:divide-[#242e40]">
              {SHORTCUTS.map((item) => (
                <div
                  key={item.keys}
                  className="flex items-center justify-between px-3 py-2 text-[11px]"
                >
                  <span className="text-[#4f6275] dark:text-[#9aa9bc]">{item.desc}</span>
                  <kbd className="font-mono-tabular px-2 py-0.5 rounded border border-[#cbd5e1] dark:border-[#334155] bg-[#f1f5f9] dark:bg-[#1e2636] text-[#17212b] dark:text-[#e6edf5] text-[10px]">
                    {item.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
