import React, { useState } from 'react';
import { MessageSquare, X, Send, Sparkles } from 'lucide-react';
import { sfx } from '../lib/audio.ts';

export interface RealtimeChatModalProps {
  onClose: () => void;
  onSendGlobalMessage: (text: string) => void;
}

const QUICK_PHRASES = [
  '¡Hola vecino! ¿Cómo va el día por Alcalá?',
  '¿Quién se apunta a buscar cofres o pescar en el lago?',
  '¡Menuda velocidad por la Autovía A-375!',
  '¡Cuidado con el viento de levante!',
  'Nos vemos en la Plaza Alameda para tomar un café y un mollete.',
];

export const RealtimeChatModal: React.FC<RealtimeChatModalProps> = ({
  onClose,
  onSendGlobalMessage,
}) => {
  const [msgText, setMsgText] = useState('');

  const handleSend = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    sfx.buy();
    onSendGlobalMessage(clean);
    setMsgText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 select-none animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sfx.tap();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E7E0D3] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#241E1A] to-[#3B2F28] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-300">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold">Hablar en Tiempo Real</h3>
              <p className="text-[10px] text-slate-300">Aparecerá en bocadillos largos sobre ti</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              onClose();
            }}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form body */}
        <div className="p-4 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#6B5B45] mb-1.5 uppercase tracking-wider">
              Escribe tu mensaje para el pueblo
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSend(msgText);
                }}
                placeholder="Ej: ¡Hola vecinos, os espero en la feria!"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E7E0D3] bg-[#F7F3EB] text-[#241E1A] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#C2522C]"
                autoFocus
                maxLength={140}
              />
              <button
                type="button"
                onClick={() => handleSend(msgText)}
                disabled={!msgText.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#C2522C] hover:bg-[#A64220] active:scale-95 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-md transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-bold text-[#7B6956] flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-600" />
              <span>Frases rápidas populares:</span>
            </div>
            <div className="space-y-1">
              {QUICK_PHRASES.map((phrase, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(phrase)}
                  className="w-full text-left px-3 py-2 rounded-xl bg-[#F7F3EB] hover:bg-[#EFEAE0] border border-[#E7E0D3] text-xs font-medium text-[#3F362E] transition truncate"
                >
                  &quot;{phrase}&quot;
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
