import React, { useEffect, useRef, useState } from 'react';
import { Gift, Sparkles, X } from 'lucide-react';
import { CHEST_LOOT_TABLE, type ChestLootTier } from '../shared/constants.ts';
import { sfx } from '../lib/audio.ts';
import type { ChestInfo } from '../shared/types.ts';

interface Props {
  chest: ChestInfo;
  onClose: () => void;
  onOpenChest: (chestId: number) => Promise<{
    reward: number;
    tier: ChestLootTier;
    respawnAt: string;
  } | null>;
}

const TILE_WIDTH = 96;
const REEL_COUNT = 42;
const LAND_INDEX = 32;

function pickWeightedVisualTile(): ChestLootTier {
  // Visual strip slightly boosts exciting flashes while remaining realistic
  const visualWeights = [14, 24, 20, 18, 12, 6, 4, 2];
  const total = visualWeights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < CHEST_LOOT_TABLE.length; i++) {
    if (r < visualWeights[i]) return CHEST_LOOT_TABLE[i];
    r -= visualWeights[i];
  }
  return CHEST_LOOT_TABLE[1];
}

export const ChestOpenModal: React.FC<Props> = ({ chest, onClose, onOpenChest }) => {
  const [phase, setPhase] = useState<'ready' | 'spinning' | 'revealed'>('ready');
  const [reel, setReel] = useState<ChestLootTier[]>(() =>
    Array.from({ length: REEL_COUNT }, () => pickWeightedVisualTile()),
  );
  const [offsetPx, setOffsetPx] = useState(0);
  const [result, setResult] = useState<ChestLootTier | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleStartOpen = async () => {
    if (submitting || phase !== 'ready') return;
    setSubmitting(true);

    const res = await onOpenChest(chest.id);
    setSubmitting(false);
    if (!res) {
      return;
    }

    const nextReel = Array.from({ length: REEL_COUNT }, () => pickWeightedVisualTile());
    nextReel[LAND_INDEX] = res.tier;
    setReel(nextReel);
    setOffsetPx(0);
    setResult(res.tier);
    setPhase('spinning');

    // Slight jitter within the landed tile so it feels authentic like a case opening
    const jitter = Math.round((Math.random() - 0.5) * (TILE_WIDTH * 0.45));
    const targetOffset = LAND_INDEX * TILE_WIDTH + TILE_WIDTH / 2 + jitter;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setOffsetPx(targetOffset);
      });
    });

    timerRef.current = window.setTimeout(() => {
      setPhase('revealed');
      if (res.tier.rarity === 'mitico') sfx.legendary();
      else if (res.tier.amount >= 1000) sfx.win();
      else if (res.tier.amount > 0) sfx.coin();
      else sfx.lose();
    }, 3900);
  };

  const isMythic = result?.rarity === 'mitico';
  const isHourly = chest.kind === 'hourly';
  const respawnText = isHourly ? 'tras 1 hora' : 'mañana a las 10:00 h';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#1C1917] text-white border border-[#44403C] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                isHourly
                  ? 'bg-teal-500/20 border-teal-400/40 text-teal-300'
                  : 'bg-amber-500/20 border-amber-400/40 text-amber-400'
              }`}
            >
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold leading-tight">
                {isHourly ? 'Cofre Horario de Alcalá' : 'Cofre de Alcalá'}
              </h3>
              <p className="text-[11px] text-stone-400">
                Reaparece en otro lugar {respawnText}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={phase === 'spinning'}
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-stone-300 flex items-center justify-center disabled:opacity-40"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* CS-style Roulette Reel */}
        <div className="p-5 space-y-5">
          <div className="relative h-28 rounded-xl bg-[#0C0A09] border border-white/15 overflow-hidden">
            {/* Center Gold Marker Needle */}
            <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] bg-amber-400 z-20 shadow-[0_0_12px_rgba(251,191,36,0.9)]" />
            <div className="absolute top-0 left-1/2 -translate-x-1/2 border-x-[6px] border-x-transparent border-t-[8px] border-t-amber-400 z-20" />
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 border-x-[6px] border-x-transparent border-b-[8px] border-b-amber-400 z-20" />

            {/* Edge fade shadows */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#0C0A09] to-transparent z-10" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#0C0A09] to-transparent z-10" />

            <div
              className="flex items-center h-full"
              style={{
                paddingLeft: '50%',
                transform: `translateX(-${offsetPx}px)`,
                transition:
                  phase === 'spinning'
                    ? 'transform 3.7s cubic-bezier(0.08, 0.85, 0.14, 1)'
                    : 'none',
              }}
            >
              {reel.map((tile, idx) => {
                const gold = tile.rarity === 'mitico';
                return (
                  <div
                    key={idx}
                    className="shrink-0 h-[86px] px-1.5"
                    style={{ width: `${TILE_WIDTH}px` }}
                  >
                    <div
                      className={`h-full rounded-lg border flex flex-col items-center justify-center text-center px-1 ${
                        gold
                          ? 'bg-gradient-to-b from-amber-500/35 to-amber-900/50 border-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.45)]'
                          : 'bg-stone-900/90 border-white/10'
                      }`}
                      style={{ borderBottomWidth: '4px', borderBottomColor: tile.color }}
                    >
                      <span
                        className={`font-mono-num font-extrabold ${
                          gold ? 'text-amber-300 text-lg' : 'text-white text-base'
                        }`}
                      >
                        {gold ? '★ 5.000' : tile.amount.toLocaleString('es-ES')}
                      </span>
                      <span className="text-[10px] font-semibold text-stone-300 leading-tight mt-0.5">
                        {gold ? 'MÍTICO' : 'GZC'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Revealed Outcome Banner */}
          {phase === 'revealed' && result && (
            <div
              className={`rounded-xl p-4 text-center border ${
                isMythic
                  ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.3)]'
                  : 'bg-white/5 border-white/15'
              }`}
            >
              <div
                className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center justify-center gap-1"
                style={{ color: result.color }}
              >
                {isMythic && <Sparkles className="w-4 h-4" />}
                <span>{result.label}</span>
              </div>
              <div className="font-mono-num text-3xl font-extrabold text-white">
                {result.amount > 0 ? `+${result.amount.toLocaleString('es-ES')} GZC` : '0 GZC'}
              </div>
              <p className="text-xs text-stone-300 mt-1.5">
                {isMythic
                  ? '¡HISTÓRICO! Te ha tocado el Premio Mítico Dorado (0,7%). Todo el pueblo se ha enterado.'
                  : result.amount === 0
                    ? `Esta vez tocó vacío. En ${respawnText} aparecerá otro cofre en un lugar distinto.`
                    : `Sumado a tu cartera. Este cofre se moverá a otro punto aleatorio en ${respawnText}.`}
              </p>
            </div>
          )}

          {/* Action button */}
          {phase === 'ready' && (
            <button
              onClick={() => void handleStartOpen()}
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1C1917] font-extrabold text-sm transition disabled:opacity-60 shadow-lg min-h-[48px]"
            >
              {submitting ? 'Abriendo cofre…' : 'Abrir cofre (Gratis)'}
            </button>
          )}
          {phase === 'spinning' && (
            <div className="text-center text-xs font-semibold text-amber-300 animate-pulse py-2">
              Girando la suerte de Alcalá…
            </div>
          )}
          {phase === 'revealed' && (
            <button
              onClick={onClose}
              className="w-full py-3 rounded-xl bg-white text-[#1C1917] font-bold text-sm hover:bg-stone-100 transition min-h-[44px]"
            >
              Seguir explorando
            </button>
          )}

          {/* Transparent Odds Table */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3">
            <div className="text-[11px] font-bold text-stone-300 mb-2">Probabilidades del cofre</div>
            <div className="grid grid-cols-4 gap-1.5 text-[10px]">
              {CHEST_LOOT_TABLE.map((t) => (
                <div
                  key={t.amount}
                  className="rounded-md bg-black/40 px-2 py-1.5 text-center border-b-2"
                  style={{ borderBottomColor: t.color }}
                >
                  <div className="font-mono-num font-bold text-white">
                    {t.amount.toLocaleString('es-ES')} GZC
                  </div>
                  <div className="text-stone-400">{t.chanceLabel}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
