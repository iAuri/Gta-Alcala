import React, { useState } from 'react';
import { MessageSquare, X, Send, Sparkles, Music } from 'lucide-react';
import { sfx } from '../lib/audio.ts';
import { AVATAR_EMOTES, type AvatarEmoteId } from '../shared/emotes.ts';

export interface RealtimeChatModalProps {
  onClose: () => void;
  onSendGlobalMessage: (text: string) => void;
  onTriggerEmote?: (emoteId: AvatarEmoteId) => void;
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
  onTriggerEmote,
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

  const handleEmote = (emoteId: AvatarEmoteId) => {
    sfx.coin();
    onTriggerEmote?.(emoteId);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 select-none animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sfx.tap();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md max-h-[88dvh] rounded-2xl bg-white border border-[#E7E0D3] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 bg-gradient-to-r from-[#241E1A] to-[#3B2F28] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-300">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold leading-tight">Chat y Bailes en Vivo</h3>
              <p className="text-[10px] text-slate-300">Elige un baile, frase rápida o toca abajo para escribir</p>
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

        {/* Body */}
        <div className="p-3.5 sm:p-4 space-y-3.5 overflow-y-auto">
          {/* Fortnite-style Dances & Animations */}
          {onTriggerEmote && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#241E1A] flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#C2522C]" />
                  <span>Bailes y Animaciones</span>
                </div>
                <span className="text-[10px] font-semibold text-[#7B6956]">Visibles para todos</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {AVATAR_EMOTES.map((emote) => (
                  <button
                    key={emote.id}
                    type="button"
                    onClick={() => handleEmote(emote.id)}
                    className="group relative flex flex-col items-center justify-center gap-1 px-1.5 py-2.5 rounded-xl bg-[#F7F3EB] hover:bg-[#EFEAE0] border border-[#E7E0D3] active:scale-95 transition overflow-hidden"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl bg-gradient-to-br ${emote.accent} text-white flex items-center justify-center text-lg shadow-xs group-hover:scale-105 transition`}
                    >
                      {emote.emoji}
                    </div>
                    <span className="text-[10px] font-bold text-[#241E1A] leading-tight text-center line-clamp-1">
                      {emote.label}
                    </span>
                    <span className="text-[8.5px] font-semibold uppercase tracking-wider text-[#7B6956]">
                      {emote.category === 'baile' ? 'Baile' : 'Gesto'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick phrases */}
          <div className="space-y-1.5 pt-0.5">
            <div className="text-[11px] font-bold text-[#7B6956] flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-600" />
              <span>Frases rápidas:</span>
            </div>
            <div className="space-y-1">
              {QUICK_PHRASES.map((phrase, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(phrase)}
                  className="w-full text-left px-3 py-2 rounded-xl bg-[#F7F3EB] hover:bg-[#EFEAE0] border border-[#E7E0D3] text-xs font-medium text-[#3F362E] transition truncate active:scale-[0.99]"
                >
                  &quot;{phrase}&quot;
                </button>
              ))}
            </div>
          </div>

          {/* Manual input WITHOUT autoFocus so mobile keyboard stays closed until tapped */}
          <div className="pt-1 border-t border-[#E7E0D3]">
            <label className="block text-[10px] font-bold text-[#6B5B45] mb-1.5 uppercase tracking-wider">
              O escribe tu propio mensaje
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSend(msgText);
                }}
                placeholder="Toca aquí para escribir..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E7E0D3] bg-[#F7F3EB] text-[#241E1A] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#C2522C]"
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
        </div>
      </div>
    </div>
  );
};
