import React, { useEffect, useState } from 'react';
import { Award, Church, Coins, HeartHandshake, Loader2, Sparkles, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ChurchStatusResponse } from '../shared/types.ts';

interface Props {
  churchName?: string;
  churchKey?: 'alcala' | 'jerez';
  balance: number;
  currentUserId: number;
  onClose: () => void;
  onRefreshState: () => void;
  onNotify: (text: string) => void;
}

const PRESETS = [5, 25, 100, 250, 500];

const RANK_BONUS_TIERS = [
  { label: '#1 Papa', bonus: '+24 GZC/h', weekly: '+4.032/sem' },
  { label: '#2 Primer Hermano', bonus: '+16 GZC/h', weekly: '+2.688/sem' },
  { label: '#3 Segundo Hermano', bonus: '+10 GZC/h', weekly: '+1.680/sem' },
  { label: '#4–#5 Mayordomo', bonus: '+6 GZC/h', weekly: '+1.008/sem' },
  { label: '#6–#10 Cofrade Mayor', bonus: '+2 GZC/h', weekly: '+336/sem' },
];

export const ChurchModal: React.FC<Props> = ({
  churchName = 'Iglesia de la Victoria',
  churchKey = 'alcala',
  balance,
  currentUserId,
  onClose,
  onRefreshState,
  onNotify,
}) => {
  const apiBase = churchKey === 'jerez' ? '/api/church/jerez' : '/api/church';
  const [status, setStatus] = useState<ChurchStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState<number>(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`${apiBase}/status`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? `No se pudo cargar ${churchName}.`);
      } else {
        setStatus((await res.json()) as ChurchStatusResponse);
      }
    } catch {
      setError('Error de conexión con la Iglesia de la Victoria.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, [apiBase]);

  const step = status?.step ?? 5;
  const maxSingle = status?.maxSingleDonation ?? 500;
  const remainingToday = status ? Math.max(0, status.dailyCap - status.donatedToday) : 0;

  const adjustAmount = (delta: number) => {
    setAmount((prev) => {
      const next = prev + delta;
      const snapped = Math.round(next / step) * step;
      return Math.max(step, Math.min(maxSingle, snapped));
    });
  };

  const handleDonate = async () => {
    if (!status || busy) return;
    if (amount < status.minDonation || amount > status.maxSingleDonation || amount % status.step !== 0) {
      setError(`Elige un múltiplo de ${status.step} GZC (hasta ${status.maxSingleDonation}).`);
      return;
    }
    if (amount > remainingToday) {
      setError(`Hoy te quedan ${remainingToday.toLocaleString('es-ES')} GZC de límite diario.`);
      return;
    }
    if (balance < amount) {
      setError('No tienes suficientes GazulCoins para esta ofrenda.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(`${apiBase}/donate`, {
        method: 'POST',
        body: JSON.stringify({ amount, churchName }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        donated?: number;
        church?: ChurchStatusResponse;
      };
      if (!res.ok) {
        setError(data.error ?? 'No se pudo completar la ofrenda.');
        return;
      }
      if (data.church) setStatus(data.church);
      onNotify(
        `Ofrenda de ${amount.toLocaleString('es-ES')} GZC entregada en ${churchName}.`,
      );
      onRefreshState();
    } catch {
      setError('No se pudo conectar para completar la ofrenda.');
    } finally {
      setBusy(false);
    }
  };

  const formatRate = (val: number) =>
    val.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  const myWeekly = status ? Math.round(status.me.totalPerHour * 168) : 0;
  const pctToday = status ? Math.min(100, Math.round((status.donatedToday / status.dailyCap) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5">
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#FAF7F0] border border-[#E7E0D3] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#5C2D16] via-[#7A3F1A] to-[#9A631A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Church className="w-5 h-5 text-[#FDE68A]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold leading-tight truncate">
                {churchName}
              </h3>
              <p className="text-xs text-[#FDE68A]/90 truncate">
                {churchKey === 'jerez'
                  ? 'Ofrendas independientes de Jerez · De 5 en 5 GZC'
                  : 'Ofrendas compartidas (Victoria y San Jorge) · De 5 en 5 GZC'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {loading && !status ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#6B5B45]">
              <Loader2 className="w-5 h-5 animate-spin text-[#B88414]" />
              <span>Cargando {churchName}…</span>
            </div>
          ) : (
            <>
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}

              {status && (
                <>
                  {/* My devotion summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl bg-white border border-[#E7E0D3] p-3">
                      <div className="text-[11px] font-semibold text-[#6B5B45]">Tu rango</div>
                      <div className="mt-0.5 text-sm font-bold text-[#241E1A] truncate">
                        {status.me.rank ? `#${status.me.rank} · ${status.me.title}` : 'Visitante'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E7E0D3] p-3">
                      <div className="text-[11px] font-semibold text-[#6B5B45]">Total ofrendado</div>
                      <div className="mt-0.5 font-mono-num text-sm font-bold text-[#241E1A]">
                        {status.me.totalDonated.toLocaleString('es-ES')} GZC
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E7E0D3] p-3">
                      <div className="text-[11px] font-semibold text-[#6B5B45]">Pasivo / hora</div>
                      <div className="mt-0.5 font-mono-num text-sm font-bold text-[#3F5A36]">
                        +{formatRate(status.me.totalPerHour)} GZC/h
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E7E0D3] p-3">
                      <div className="text-[11px] font-semibold text-[#6B5B45]">Estimado / semana</div>
                      <div className="mt-0.5 font-mono-num text-sm font-bold text-[#B88414]">
                        +{myWeekly.toLocaleString('es-ES')} GZC
                      </div>
                    </div>
                  </div>

                  {/* Breakdown line */}
                  {status.me.totalDonated > 0 && (
                    <div className="rounded-xl bg-[#EDF3EB] border border-[#3F5A36]/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#241E1A]">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Sparkles className="w-3.5 h-3.5 text-[#3F5A36]" />
                        Devoción personal:{' '}
                        <strong className="font-mono-num">
                          +{formatRate(status.me.basePerHour)} GZC/h
                        </strong>
                      </span>
                      <span className="flex items-center gap-1.5 font-medium">
                        <Award className="w-3.5 h-3.5 text-[#B88414]" />
                        Bendición por puesto:{' '}
                        <strong className="font-mono-num">
                          +{formatRate(status.me.rankBonusPerHour)} GZC/h
                        </strong>
                      </span>
                    </div>
                  )}

                  {/* Donation controls */}
                  <div className="rounded-2xl bg-white border border-[#E7E0D3] p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <HeartHandshake className="w-4 h-4 text-[#B88414]" />
                        <h4 className="text-sm font-bold text-[#241E1A]">Hacer una ofrenda</h4>
                      </div>
                      <span className="text-xs font-mono-num font-semibold text-[#6B5B45]">
                        Saldo: {balance.toLocaleString('es-ES')} GZC
                      </span>
                    </div>

                    {/* Stepper */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => adjustAmount(-step)}
                        disabled={amount <= step || busy}
                        className="w-11 h-11 rounded-xl border border-[#E7E0D3] bg-[#FAF7F0] font-bold text-lg text-[#241E1A] hover:bg-[#EDE6D8] disabled:opacity-40 transition"
                      >
                        -{step}
                      </button>
                      <div className="flex-1 flex items-center justify-center gap-1.5 h-11 rounded-xl border border-[#E7E0D3] bg-[#FAF7F0] px-3">
                        <Coins className="w-4 h-4 text-[#B88414]" />
                        <span className="font-mono-num text-base font-bold text-[#241E1A]">
                          {amount.toLocaleString('es-ES')} GZC
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => adjustAmount(step)}
                        disabled={amount >= maxSingle || busy}
                        className="w-11 h-11 rounded-xl border border-[#E7E0D3] bg-[#FAF7F0] font-bold text-lg text-[#241E1A] hover:bg-[#EDE6D8] disabled:opacity-40 transition"
                      >
                        +{step}
                      </button>
                    </div>

                    {/* Quick presets */}
                    <div className="flex flex-wrap gap-1.5">
                      {PRESETS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setAmount(p)}
                          disabled={busy}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono-num border transition ${
                            amount === p
                              ? 'bg-[#241E1A] text-white border-[#241E1A]'
                              : 'bg-[#FAF7F0] text-[#4F443A] border-[#E7E0D3] hover:bg-[#EDE6D8]'
                          }`}
                        >
                          {p} GZC
                        </button>
                      ))}
                    </div>

                    {/* Daily cap bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#6B5B45]">
                        <span>Límite diario anti-abuso</span>
                        <span className="font-mono-num font-semibold">
                          {status.donatedToday.toLocaleString('es-ES')} /{' '}
                          {status.dailyCap.toLocaleString('es-ES')} GZC hoy
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EDE6D8] overflow-hidden">
                        <div
                          className="h-full bg-[#B88414] transition-all"
                          style={{ width: `${pctToday}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDonate()}
                      disabled={busy || balance < amount || remainingToday < amount}
                      className="w-full py-3 rounded-xl bg-[#9A631A] hover:bg-[#7A4D12] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 min-h-[44px]"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Entregando ofrenda…</span>
                        </>
                      ) : (
                        <>
                          <Church className="w-4 h-4" />
                          <span>Donar {amount.toLocaleString('es-ES')} GZC</span>
                        </>
                      )}
                    </button>

                    <p className="text-[11px] text-[#6B5B45] leading-relaxed">
                      Cada ofrenda de 5 en 5 GZC aumenta tus ingresos pasivos (que se suman a tu cobro
                      habitual en el mapa). El rendimiento crece con rendimientos decrecientes hasta
                      un tope equilibrado de 25 GZC/h base, más el bonus de rango desde{' '}
                      {status.rankMinDonation} GZC donados.
                    </p>
                  </div>

                  {/* Rank bonuses legend */}
                  <div className="rounded-xl bg-white border border-[#E7E0D3] p-3.5">
                    <div className="text-xs font-bold text-[#241E1A] mb-2">
                      Bendición extra por clasificación (mín. {status.rankMinDonation} GZC)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      {RANK_BONUS_TIERS.map((t) => (
                        <div
                          key={t.label}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF7F0] px-2.5 py-1.5"
                        >
                          <span className="font-semibold text-[#4F443A]">{t.label}</span>
                          <span className="font-mono-num font-bold text-[#3F5A36]">
                            {t.bonus}{' '}
                            <span className="text-[#8A7B68] font-normal">({t.weekly})</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Devotees leaderboard */}
                  <div className="rounded-2xl bg-white border border-[#E7E0D3] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#E7E0D3] flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#6B5B45]">
                        Ranking de Devotos ({status.devotees.length})
                      </h4>
                      <span className="text-[11px] text-[#8A7B68]">GZC donados · GZC/h</span>
                    </div>
                    {status.devotees.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#6B5B45]">
                        Aún no hay devotos registrados. ¡Sé el primero en ofrendar 5 GZC!
                      </div>
                    ) : (
                      <div className="divide-y divide-[#F0EAE0]">
                        {status.devotees.map((d) => (
                          <div
                            key={d.userId}
                            className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                              d.userId === currentUserId ? 'bg-[#EDF3EB]/70' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono-num w-6 text-xs font-bold text-[#6B5B45] shrink-0">
                                #{d.rank}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#241E1A] flex items-center gap-1.5">
                                  <span className="truncate">{d.name}</span>
                                  {d.userId === currentUserId && (
                                    <span className="text-[10px] font-medium text-[#3F5A36]">
                                      (Tú)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#6B5B45] truncate">
                                  {d.title}
                                  {d.clanSlug ? ` · ${d.clanSlug}` : ''}
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono-num text-xs font-bold text-[#241E1A]">
                                {d.totalDonated.toLocaleString('es-ES')} GZC
                              </div>
                              <div className="font-mono-num text-[11px] font-semibold text-[#3F5A36]">
                                +{formatRate(d.totalPerHour)}/h
                                {d.rankBonusPerHour > 0 ? (
                                  <span className="text-[#B88414]">
                                    {' '}
                                    (+{d.rankBonusPerHour} rango)
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
