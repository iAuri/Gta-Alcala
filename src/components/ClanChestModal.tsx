import React, { useEffect, useRef, useState } from 'react';
import { Clock, Shield, Sparkles, X } from 'lucide-react';
import { CLAN_COSMETICS_TABLE, type ClanCosmeticTier } from '../shared/constants.ts';
import { sfx } from '../lib/audio.ts';
import type { ClanChestInfo, PlayerClanCosmeticInfo } from '../shared/types.ts';

interface Props {
  clanChest: ClanChestInfo;
  cosmetics: PlayerClanCosmeticInfo[];
  openedFromMap: boolean;
  onClose: () => void;
  onOpenClanChest: () => Promise<{
    item: ClanCosmeticTier;
    isDuplicate: boolean;
    respawnAt: string;
  } | null>;
}

const TILE_WIDTH = 122;
const REEL_COUNT = 42;
const LAND_INDEX = 32;

function pickVisualCosmetic(): ClanCosmeticTier {
  const total = CLAN_COSMETICS_TABLE.reduce((sum, t) => sum + t.weight, 0);
  let r = Math.random() * total;
  for (const t of CLAN_COSMETICS_TABLE) {
    if (r < t.weight) return t;
    r -= t.weight;
  }
  return CLAN_COSMETICS_TABLE[0];
}

function formatRemaining(iso: string | null): string {
  if (!iso) return 'Disponible';
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return 'Disponible';
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return `${h}h ${m}m`;
}

export const ClanChestModal: React.FC<Props> = ({
  clanChest,
  cosmetics,
  openedFromMap,
  onClose,
  onOpenClanChest,
}) => {
  const [phase, setPhase] = useState<'ready' | 'spinning' | 'revealed'>('ready');
  const [reel, setReel] = useState<ClanCosmeticTier[]>(() =>
    Array.from({ length: REEL_COUNT }, () => pickVisualCosmetic()),
  );
  const [offsetPx, setOffsetPx] = useState(0);
  const [result, setResult] = useState<{ item: ClanCosmeticTier; isDuplicate: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [tab, setTab] = useState<'cofre' | 'tabla'>('cofre');
  const [, setClockTick] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => setClockTick((t) => t + 1), 30000);
    return () => {
      window.clearInterval(interval);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleOpen = async () => {
    if (!openedFromMap || submitting || phase !== 'ready' || !clanChest.available) return;
    setSubmitting(true);
    const res = await onOpenClanChest();
    setSubmitting(false);
    if (!res) return;

    const nextReel = Array.from({ length: REEL_COUNT }, () => pickVisualCosmetic());
    nextReel[LAND_INDEX] = res.item;
    setReel(nextReel);
    setOffsetPx(0);
    setResult({ item: res.item, isDuplicate: res.isDuplicate });
    setPhase('spinning');

    const jitter = Math.round((Math.random() - 0.5) * (TILE_WIDTH * 0.4));
    const targetOffset = LAND_INDEX * TILE_WIDTH + TILE_WIDTH / 2 + jitter;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setOffsetPx(targetOffset);
      });
    });

    timerRef.current = window.setTimeout(() => {
      setPhase('revealed');
      if (res.item.rarity === 'legendario') sfx.legendary();
      else if (res.item.rarity === 'epico' || res.item.rarity === 'raro') sfx.win();
      else sfx.coin();
    }, 3900);
  };

  const totalOwnedCount = cosmetics.reduce((s, c) => s + c.quantity, 0);
  const totalIncome = cosmetics.reduce((s, c) => s + c.quantity * c.incomePerHour, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[#1A1625] text-white border border-purple-500/35 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-400/40 flex items-center justify-center text-purple-300">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold leading-tight">Cofre de Clanes</h3>
              <p className="text-[11px] text-purple-200/80">
                1 cofre cada 24h · Cosméticos con renta pasiva (+GZC/h)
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

        {/* Subtabs */}
        <div className="px-5 pt-3 flex items-center gap-2 shrink-0">
          <button
            onClick={() => setTab('cofre')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'cofre' ? 'bg-purple-500 text-white' : 'bg-white/10 text-stone-300'
            }`}
          >
            Abrir cofre
          </button>
          <button
            onClick={() => setTab('tabla')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              tab === 'tabla' ? 'bg-purple-500 text-white' : 'bg-white/10 text-stone-300'
            }`}
          >
            Colección ({totalOwnedCount} · +{totalIncome} GZC/h)
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'cofre' ? (
            <>
              {/* Spinning reel */}
              <div className="relative h-28 rounded-xl bg-[#0D0A14] border border-purple-400/25 overflow-hidden">
                <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] bg-purple-400 z-20 shadow-[0_0_12px_rgba(192,132,252,0.9)]" />
                <div className="pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-[#0D0A14] to-transparent z-10" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-[#0D0A14] to-transparent z-10" />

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
                  {reel.map((tile, idx) => (
                    <div
                      key={idx}
                      className="shrink-0 h-[88px] px-1.5"
                      style={{ width: `${TILE_WIDTH}px` }}
                    >
                      <div
                        className="h-full rounded-lg border border-white/10 bg-[#1F1A2E] flex flex-col items-center justify-center text-center px-1.5"
                        style={{ borderBottomWidth: '4px', borderBottomColor: tile.rarityColor }}
                      >
                        <span
                          className="text-[9px] font-bold uppercase tracking-wide truncate max-w-full"
                          style={{ color: tile.clanColor }}
                        >
                          {tile.clanName.replace('Clan ', '')}
                        </span>
                        <span className="text-[11px] font-extrabold text-white leading-tight mt-0.5 line-clamp-2">
                          {tile.name}
                        </span>
                        <span className="text-[10px] font-mono-num text-emerald-300 font-bold mt-0.5">
                          +{tile.incomePerHour} GZC/h
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Revealed result */}
              {phase === 'revealed' && result && (
                <div
                  className="rounded-xl p-4 text-center border"
                  style={{
                    borderColor: result.item.rarityColor,
                    backgroundColor: 'rgba(255,255,255,0.06)',
                  }}
                >
                  <div
                    className="text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1"
                    style={{ color: result.item.rarityColor }}
                  >
                    {result.item.rarity === 'legendario' && <Sparkles className="w-4 h-4" />}
                    <span>
                      {result.item.rarityLabel} · {result.item.clanName}
                    </span>
                  </div>
                  <div className="font-display text-2xl font-bold text-white mt-1">
                    {result.item.name}
                  </div>
                  <div className="font-mono-num text-sm font-bold text-emerald-300 mt-0.5">
                    +{result.item.incomePerHour} GZC/h pasivos ({result.item.chanceLabel})
                  </div>
                  <p className="text-xs text-stone-300 mt-1.5">{result.item.description}</p>
                  {result.isDuplicate && (
                    <div className="text-[11px] text-amber-300 font-semibold mt-1">
                      ¡Repetido acumulado! Se suma otro +{result.item.incomePerHour} GZC/h a tu colección.
                    </div>
                  )}
                </div>
              )}

              {/* CTA */}
              {phase === 'ready' && clanChest.available && openedFromMap && (
                <button
                  onClick={() => void handleOpen()}
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-sm transition disabled:opacity-60 min-h-[48px]"
                >
                  {submitting ? 'Abriendo Cofre de Clanes…' : 'Abrir Cofre de Clanes (Gratis)'}
                </button>
              )}
              {phase === 'ready' && clanChest.available && !openedFromMap && (
                <div className="rounded-xl bg-purple-500/15 border border-purple-400/40 px-4 py-3.5 text-center space-y-1">
                  <div className="text-xs font-bold text-amber-200">
                    ¡Cofre de Clanes disponible en el mapa!
                  </div>
                  <p className="text-[11px] text-purple-100/85">
                    Búscalo por Alcalá (cofre morado con brillo dorado) y púlsalo allí para abrirlo.
                  </p>
                </div>
              )}
              {phase === 'ready' && !clanChest.available && (
                <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-center text-xs text-purple-200 flex items-center justify-center gap-2">
                  <Clock className="w-4 h-4" />
                  <span>Próximo Cofre de Clanes disponible en {formatRemaining(clanChest.respawnAt)}</span>
                </div>
              )}
              {phase === 'spinning' && (
                <div className="text-center text-xs font-semibold text-purple-300 animate-pulse py-2">
                  Sorteando cosmético de clan…
                </div>
              )}
              {phase === 'revealed' && (
                <button
                  onClick={onClose}
                  className="w-full py-3 rounded-xl bg-white text-[#1A1625] font-bold text-sm hover:bg-stone-100 transition min-h-[44px]"
                >
                  Cerrar y seguir jugando
                </button>
              )}

              {/* Compact odds summary */}
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                <div className="text-[11px] font-bold text-purple-200">
                  Probabilidades por clan (14 cosméticos · 100%)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
                  {CLAN_COSMETICS_TABLE.map((c) => (
                    <div
                      key={c.slug}
                      className="flex items-center justify-between gap-2 rounded-md bg-black/35 px-2.5 py-1.5 border-l-2"
                      style={{ borderLeftColor: c.rarityColor }}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{c.name}</div>
                        <div className="text-stone-400 truncate">
                          {c.clanName} · {c.rarityLabel}
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div className="text-emerald-300 font-bold">+{c.incomePerHour}/h</div>
                        <div className="text-stone-400">{c.chanceLabel}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              {cosmetics.map((c) => (
                <div
                  key={c.slug}
                  className={`rounded-xl p-3 border flex items-center justify-between gap-3 ${
                    c.quantity > 0
                      ? 'bg-white/10 border-purple-400/40'
                      : 'bg-black/30 border-white/10 opacity-65'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: c.clanColor }}
                      />
                      <span className="font-bold text-sm text-white truncate">{c.name}</span>
                      {c.quantity > 0 && (
                        <span className="font-mono-num text-[10px] font-bold text-purple-200 bg-purple-500/30 px-1.5 py-0.5 rounded">
                          x{c.quantity}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-stone-300 mt-0.5">
                      {c.clanName} · <span style={{ color: c.rarityColor }}>{c.rarityLabel}</span> ({c.chanceLabel})
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <div className="text-xs font-bold text-emerald-300">+{c.incomePerHour} GZC/h</div>
                    {c.quantity > 0 && (
                      <div className="text-[10px] text-stone-300">
                        Total +{c.incomePerHour * c.quantity}/h
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
