import React from 'react';
import { Sparkles, X, CheckCircle2, Zap, Car, Shield, Gauge } from 'lucide-react';
import { sfx } from '../lib/audio.ts';

const LATEST_PATCH_VERSION = 'v2.8-autovia';

export interface PatchNotesModalProps {
  onClose: () => void;
}

const PATCH_HIGHLIGHTS = [
  {
    icon: Gauge,
    title: 'Autovía de Alcalá (A-375)',
    description: 'Circulación en 1ª persona por 3 carriles a +200 km/h, esquivando tráfico y ganando rebufos con tu coche en propiedad.',
  },
  {
    icon: Car,
    title: 'Concesionario y Reformas',
    description: 'Compra deportivos, turismos y berlinas, genéralos desde el inventario y personaliza pintura, llantas y alerones.',
  },
  {
    icon: Shield,
    title: 'Cofre de Clanes y Desplegables',
    description: 'Acceso rápido y limpio al cofre de clanes desde la barra de vida y mejoras en el indicador de cofres diarios y horarios.',
  },
  {
    icon: Zap,
    title: 'Plantación de Marihuana y Talleres',
    description: 'Cultiva macetas en tu piso franco, riégalas, córtalas a las horas y vende el polen por la ciudad.',
  },
];

export const PatchNotesModal: React.FC<PatchNotesModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 select-none animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sfx.tap();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E7E0D3] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#241E1A] to-[#3B2F28] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 font-mono-num">
                Novedades en Alcalá
              </div>
              <h3 className="font-display text-lg font-bold">¡Actualización Reciente! ({LATEST_PATCH_VERSION})</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-5 space-y-4 max-h-[60dvh] overflow-y-auto">
          <p className="text-xs sm:text-sm text-[#4F443A] leading-relaxed">
            Hemos preparado el pueblo con increíbles mejoras de velocidad, conducción y actividades exclusivas. Aquí tienes el resumen de lo último que se ha añadido:
          </p>

          <div className="space-y-2.5">
            {PATCH_HIGHLIGHTS.map((item, idx) => {
              const IconComp = item.icon;
              return (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F3EB] border border-[#E7E0D3] transition hover:bg-[#F2ECE1]"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#C2522C]/15 border border-[#C2522C]/30 flex items-center justify-center text-[#C2522C] shrink-0 mt-0.5">
                    <IconComp className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs sm:text-sm text-[#241E1A]">
                      {item.title}
                    </h4>
                    <p className="text-xs text-[#6B5B45] mt-0.5 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center gap-2.5 text-xs text-emerald-900 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Todo guardado y sincronizado automáticamente con tu cuenta en la nube.</span>
          </div>
        </div>

        {/* Footer button */}
        <div className="p-4 bg-[#F7F3EB] border-t border-[#E7E0D3] flex justify-end">
          <button
            type="button"
            onClick={() => {
              sfx.buy();
              onClose();
            }}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#C2522C] hover:bg-[#A64220] active:scale-95 text-white font-extrabold text-sm shadow-md transition"
          >
            ¡Entendido, a jugar!
          </button>
        </div>
      </div>
    </div>
  );
};
