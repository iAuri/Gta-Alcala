import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Coins,
  Flame,
  Landmark,
  Lock,
  Shield,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  CLAN_CONTRIBUTION_MAX_GZC,
  CLAN_CONTRIBUTION_MIN_GZC,
  CLAN_DAILY_CAP,
  CLAN_DONATION_STEP,
  CLAN_INCOME_PER_MEMBER_PER_HOUR,
  CLAN_INCOME_PER_STEP_PER_HOUR,
  CLAN_INVESTMENT_STEP_GZC,
  computeClanMemberIncomeBreakdown,
  computeClanPassiveBreakdown,
} from '../shared/clans.ts';
import type { ClanInfo, ClanMembershipInfo, WalletInfo } from '../shared/types.ts';

interface Props {
  clans: ClanInfo[];
  myClan: ClanInfo | null;
  clanMembership?: ClanMembershipInfo | null;
  wallet?: WalletInfo | null;
  busyKey: string | null;
  onJoinClan: (clanId: number) => void;
  onContributeClan?: (clanId: number, amount: number) => Promise<boolean>;
}

const PRESETS = [5, 25, 100, 250, 500];

function renderShieldIcon(icon: string, color: string) {
  const props = { className: 'w-5 h-5', style: { color } };
  switch (icon) {
    case 'book':
      return <BookOpen {...props} />;
    case 'landmark':
      return <Landmark {...props} />;
    case 'flame':
      return <Flame {...props} />;
    case 'shield':
      return <Shield {...props} />;
    case 'coins':
      return <Coins {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    default:
      return <Users {...props} />;
  }
}

function getClanMetrics(c: ClanInfo) {
  const fallback = computeClanPassiveBreakdown(c.memberCount ?? 0, c.investedGzc ?? c.xp ?? 0);
  return {
    level: c.level ?? fallback.level,
    investedGzc: c.investedGzc ?? fallback.investedGzc,
    memberIncomePerHour: c.memberIncomePerHour ?? fallback.memberIncomePerHour,
    investmentIncomePerHour: c.investmentIncomePerHour ?? fallback.investmentIncomePerHour,
    totalIncomePerHour: c.totalIncomePerHour ?? fallback.totalIncomePerHour,
  };
}

function formatRate(val: number) {
  return val.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export const ClansPanel: React.FC<Props> = ({
  clans,
  myClan,
  clanMembership,
  wallet,
  busyKey,
  onJoinClan,
  onContributeClan,
}) => {
  const [amount, setAmount] = useState<number>(25);
  const [confirmJoinId, setConfirmJoinId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const contribSectionRef = useRef<HTMLDivElement | null>(null);

  const totalFunds = (wallet?.balance ?? 0) + (wallet?.vaultBalance ?? 0);
  const step = clanMembership?.step ?? CLAN_DONATION_STEP;
  const minDonation = clanMembership?.minDonation ?? CLAN_CONTRIBUTION_MIN_GZC;
  const maxSingle = clanMembership?.maxSingleDonation ?? CLAN_CONTRIBUTION_MAX_GZC;
  const dailyCap = clanMembership?.dailyCap ?? CLAN_DAILY_CAP;
  const donatedToday = clanMembership?.donatedToday ?? 0;
  const remainingToday = Math.max(0, dailyCap - donatedToday);
  const pctToday = Math.min(100, Math.round((donatedToday / dailyCap) * 100));

  const parsedAmount = Math.floor(Number(amount) || 0);
  const invalidAmount =
    parsedAmount < minDonation || parsedAmount > maxSingle || parsedAmount % step !== 0;
  const exceedsDailyCap = parsedAmount > remainingToday;
  const insufficientFunds = Boolean(wallet) && parsedAmount > totalFunds;
  const isSubmitting = myClan ? busyKey === `contrib-${myClan.id}` : false;
  const myClanMetrics = myClan ? getClanMetrics(myClan) : null;

  const personalBreakdown =
    myClan && myClanMetrics
      ? clanMembership
        ? {
            eligibleInvestedGzc: clanMembership.eligibleInvestedGzc,
            joinedInvestedBaseline: clanMembership.joinedInvestedBaseline,
            memberIncomePerHour: clanMembership.personalMemberIncomePerHour,
            investmentIncomePerHour: clanMembership.personalInvestmentIncomePerHour,
            totalIncomePerHour: clanMembership.personalTotalIncomePerHour,
          }
        : (() => {
            const b = computeClanMemberIncomeBreakdown({
              memberCount: myClan.memberCount,
              clanTotalInvestedGzc: myClanMetrics.investedGzc,
              joinInvestedBaseline: myClanMetrics.investedGzc,
            });
            return {
              eligibleInvestedGzc: b.eligibleInvestedGzc,
              joinedInvestedBaseline: b.joinInvestedBaseline,
              memberIncomePerHour: b.memberIncomePerHour,
              investmentIncomePerHour: b.investmentIncomePerHour,
              totalIncomePerHour: b.totalIncomePerHour,
            };
          })()
      : null;

  const adjustAmount = (delta: number) => {
    setAmount((prev) => {
      const next = prev + delta;
      const snapped = Math.round(next / step) * step;
      return Math.max(minDonation, Math.min(maxSingle, snapped));
    });
  };

  const handleSubmitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClan || isSubmitting || !onContributeClan) return;
    setErrorMsg(null);
    setFeedback(null);

    if (invalidAmount) {
      setErrorMsg(
        `Elige un múltiplo de ${step} GZC (entre ${minDonation} y ${maxSingle} GZC por vez).`,
      );
      return;
    }
    if (exceedsDailyCap) {
      setErrorMsg(
        `Hoy te quedan ${remainingToday.toLocaleString('es-ES')} GZC de límite diario (${dailyCap.toLocaleString('es-ES')} GZC/día).`,
      );
      return;
    }
    if (insufficientFunds) {
      setErrorMsg('No tienes suficientes GazulCoins entre efectivo y caja fuerte.');
      return;
    }

    const ok = await onContributeClan(myClan.id, parsedAmount);
    if (ok) {
      setFeedback(
        `Aportaste ${parsedAmount.toLocaleString('es-ES')} GZC al ${myClan.name}. El fondo desde tu entrada y tu renta han subido.`,
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Header card explaining equal Alcalá clans & church-like rules */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#241E1A]">Los 7 Clanes de Alcalá</h2>
          <p className="text-sm text-[#5C4F42]">
            {myClan && personalBreakdown
              ? `Perteneces de forma definitiva al ${myClan.name} · Tu beneficio pasivo actual: +${formatRate(personalBreakdown.totalIncomePerHour)} GZC/h.`
              : 'Todos los clanes de Alcalá parten en igualdad de condiciones: mientras más miembros y más aportaciones se acumulen desde tu entrada, más GZC/h ganas.'}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F3EB] border border-[#E7E0D3] px-4 py-2.5 text-xs text-[#4F443A] shrink-0 space-y-0.5">
          <div className="font-bold text-[#241E1A]">Sistema equilibrado de clanes</div>
          <div className="font-mono-num">
            +{CLAN_INCOME_PER_MEMBER_PER_HOUR} GZC/h por miembro · +{CLAN_INCOME_PER_STEP_PER_HOUR} GZC/h por cada{' '}
            {CLAN_INVESTMENT_STEP_GZC.toLocaleString('es-ES')} GZC · tope {dailyCap.toLocaleString('es-ES')}/día
          </div>
        </div>
      </div>

      {/* Permanent membership & anti-exploit rules */}
      {!myClan && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs sm:text-sm text-amber-950 flex items-start gap-3">
          <Lock className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <div className="font-bold">Permanencia definitiva y reparto justo desde tu entrada</div>
            <p className="text-xs text-amber-900 leading-relaxed">
              Cuando entres en un clan <strong>no podrás salir ni cambiar nunca más</strong>. Además, si el clan ya tenía dinero invertido antes de tu entrada,{' '}
              <strong>no cobrarás esas recompensas previas</strong>: solo contarás las aportaciones hechas por todos a partir del momento en que te unas.
            </p>
          </div>
        </div>
      )}

      {/* Active clan passive investment panel */}
      {myClan && myClanMetrics && personalBreakdown && (
        <div
          ref={contribSectionRef}
          className="rounded-2xl bg-[#241E1A] text-white border border-[#3B312B] p-5 space-y-4 scroll-mt-24"
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <TrendingUp className="w-4 h-4" />
                  <span>Inversión pasiva · {myClan.name}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-stone-200">
                  <Lock className="w-3 h-3 text-amber-300" />
                  Clan definitivo
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <span className="font-mono-num text-3xl font-bold text-emerald-300">
                  +{formatRate(personalBreakdown.totalIncomePerHour)} GZC/h
                </span>
                <span className="text-xs text-stone-300 font-mono-num">
                  (+{formatRate(personalBreakdown.memberIncomePerHour)} por {myClan.memberCount} miemb. · +
                  {formatRate(personalBreakdown.investmentIncomePerHour)} por{' '}
                  {personalBreakdown.eligibleInvestedGzc.toLocaleString('es-ES')} GZC desde tu entrada)
                </span>
              </div>

              {personalBreakdown.joinedInvestedBaseline > 0 ? (
                <p className="text-xs text-stone-300">
                  Fondo histórico total del clan:{' '}
                  <strong className="font-mono-num text-white">
                    {myClanMetrics.investedGzc.toLocaleString('es-ES')} GZC
                  </strong>{' '}
                  · Invertido antes de tu entrada (excluido):{' '}
                  <strong className="font-mono-num text-amber-300">
                    {personalBreakdown.joinedInvestedBaseline.toLocaleString('es-ES')} GZC
                  </strong>
                  . Solo cobras lo invertido desde tu entrada.
                </p>
              ) : (
                <p className="text-xs text-stone-300">
                  Renta lineal:{' '}
                  <strong className="text-amber-300 font-mono-num">
                    +{CLAN_INCOME_PER_STEP_PER_HOUR} GZC/h por cada {CLAN_INVESTMENT_STEP_GZC.toLocaleString('es-ES')} GZC
                  </strong>{' '}
                  aportados por cualquier miembro desde tu entrada (hasta{' '}
                  <strong className="text-amber-300 font-mono-num">{dailyCap.toLocaleString('es-ES')} GZC/día</strong>).
                </p>
              )}
            </div>

            <div className="rounded-xl bg-white/10 px-4 py-2.5 text-right shrink-0">
              <div className="text-[11px] text-stone-300">Tu saldo disponible</div>
              <div className="font-mono-num text-base font-bold text-white">
                {totalFunds.toLocaleString('es-ES')} GZC
              </div>
              {clanMembership && (
                <div className="text-[11px] text-stone-300 font-mono-num mt-0.5">
                  Aportado por ti: {clanMembership.totalContributed.toLocaleString('es-ES')} GZC
                </div>
              )}
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmitContribution(e)} className="space-y-3 pt-1">
            {/* Stepper + Input matching church feel */}
            <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr_auto] gap-2.5 items-end">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustAmount(-step)}
                  disabled={parsedAmount <= minDonation || isSubmitting}
                  className="w-11 h-11 rounded-xl border border-white/15 bg-white/10 font-bold text-lg text-white hover:bg-white/20 disabled:opacity-40 transition"
                >
                  -{step}
                </button>
                <div className="space-y-1">
                  <label
                    htmlFor="clan-contribute-amount"
                    className="block text-[11px] font-semibold text-stone-300"
                  >
                    Aportar (de {step} en {step}, máx. {maxSingle})
                  </label>
                  <input
                    id="clan-contribute-amount"
                    type="number"
                    min={minDonation}
                    max={maxSingle}
                    step={step}
                    value={amount}
                    onChange={(e) => setAmount(Math.floor(Number(e.target.value) || 0))}
                    className="w-32 rounded-xl bg-white text-[#241E1A] border border-[#DDD5C7] px-3 py-2 text-sm font-bold font-mono-num min-h-[44px] text-center"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => adjustAmount(step)}
                  disabled={parsedAmount >= maxSingle || isSubmitting}
                  className="w-11 h-11 rounded-xl border border-white/15 bg-white/10 font-bold text-lg text-white hover:bg-white/20 disabled:opacity-40 transition"
                >
                  +{step}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(preset)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold font-mono-num border transition min-h-[40px] ${
                      parsedAmount === preset
                        ? 'bg-amber-400 text-[#241E1A] border-amber-300'
                        : 'bg-white/10 text-stone-200 border-white/15 hover:bg-white/15'
                    }`}
                  >
                    +{preset.toLocaleString('es-ES')}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  invalidAmount ||
                  exceedsDailyCap ||
                  insufficientFunds ||
                  !onContributeClan
                }
                className="px-5 py-3 rounded-xl bg-[#E3B341] text-[#241E1A] text-sm font-extrabold hover:bg-[#D4A433] disabled:opacity-45 disabled:cursor-not-allowed transition whitespace-nowrap min-h-[44px]"
              >
                {isSubmitting ? 'Aportando…' : 'Aportar dinero al clan'}
              </button>
            </div>

            {/* Daily cap progress bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-stone-300 font-mono-num">
                <span>
                  Límite diario: {donatedToday.toLocaleString('es-ES')} /{' '}
                  {dailyCap.toLocaleString('es-ES')} GZC
                </span>
                <span>Restante hoy: {remainingToday.toLocaleString('es-ES')} GZC</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{ width: `${pctToday}%` }}
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-red-500/20 border border-red-400/40 px-3.5 py-2 text-xs font-semibold text-red-200">
                {errorMsg}
              </div>
            )}

            {feedback && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3.5 py-2 text-xs font-semibold text-emerald-200">
                {feedback}
              </div>
            )}
          </form>
        </div>
      )}

      {/* 7 Alcalá clan cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {clans.map((c) => {
          const isMine = myClan?.id === c.id;
          const m = getClanMetrics(c);
          const askingConfirm = confirmJoinId === c.id;

          return (
            <div
              key={c.id}
              className={`rounded-2xl bg-white border p-5 flex flex-col justify-between gap-4 ${
                isMine ? 'border-[#3F5A36] ring-1 ring-[#3F5A36]/25' : 'border-[#E7E0D3]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: c.secondaryColor }}
                  >
                    {renderShieldIcon(c.shieldIcon, c.color)}
                  </div>
                  <div className="text-right text-xs text-[#6B5B45] font-mono-num">
                    Nv.{m.level} · {c.memberCount} miemb. · {c.territoriesCount} terr.
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-xl font-bold text-[#241E1A]">{c.name}</h3>
                  <p className="text-xs font-semibold mt-0.5" style={{ color: c.color }}>
                    {isMine && personalBreakdown
                      ? `Tu renta: +${formatRate(personalBreakdown.totalIncomePerHour)} GZC/h`
                      : `Referencia miembros: +${formatRate(m.memberIncomePerHour)} GZC/h · Fondo previo: ${m.investedGzc.toLocaleString('es-ES')} GZC`}
                  </p>
                </div>

                <p className="text-sm text-[#4F443A] leading-relaxed">{c.description}</p>

                <div className="rounded-xl bg-[#F7F3EB] border border-[#EDE6D8] p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#5C4F42]">
                      Por miembros ({c.memberCount} × {CLAN_INCOME_PER_MEMBER_PER_HOUR} GZC/h)
                    </span>
                    <span className="font-mono-num font-bold text-[#241E1A]">
                      +{formatRate(m.memberIncomePerHour)} GZC/h
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#5C4F42]">
                      {isMine ? 'Invertido desde tu entrada' : 'Fondo acumulado del clan'}
                    </span>
                    <span className="font-mono-num font-bold text-[#3F5A36]">
                      {isMine && personalBreakdown
                        ? `${personalBreakdown.eligibleInvestedGzc.toLocaleString('es-ES')} GZC (+${formatRate(personalBreakdown.investmentIncomePerHour)}/h)`
                        : `${m.investedGzc.toLocaleString('es-ES')} GZC`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#F0EAE0]">
                {isMine ? (
                  <button
                    type="button"
                    onClick={() =>
                      contribSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      })
                    }
                    className="w-full py-2.5 px-3 rounded-xl bg-[#3F5A36] text-white text-xs font-semibold hover:bg-[#32492B] transition min-h-[40px]"
                  >
                    Tu clan definitivo · Aportar dinero al clan
                  </button>
                ) : myClan ? (
                  <div className="w-full py-2.5 px-3 rounded-xl bg-[#F7F3EB] border border-[#E7E0D3] text-xs font-semibold text-[#6B5B45] flex items-center justify-center gap-1.5 min-h-[40px]">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Bloqueado · Tu clan es definitivo</span>
                  </div>
                ) : askingConfirm ? (
                  <div className="space-y-2 rounded-xl bg-amber-50 border border-amber-200 p-3">
                    <p className="text-[11px] font-semibold text-amber-950 leading-snug">
                      ¿Unirte para siempre a {c.name}? Nunca podrás salir ni cambiar, y no cobrarás los{' '}
                      {m.investedGzc.toLocaleString('es-ES')} GZC previos.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmJoinId(null);
                          onJoinClan(c.id);
                        }}
                        disabled={busyKey === `join-${c.id}`}
                        className="flex-1 py-2 px-2.5 rounded-lg bg-[#241E1A] text-white text-[11px] font-bold hover:bg-[#3B312B] disabled:opacity-50 transition"
                      >
                        {busyKey === `join-${c.id}` ? 'Uniéndote…' : 'Confirmar unión'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmJoinId(null)}
                        className="py-2 px-2.5 rounded-lg border border-[#DDD5C7] bg-white text-[11px] font-semibold text-[#4F443A] hover:bg-[#FAF7F2] transition"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmJoinId(c.id)}
                    disabled={busyKey === `join-${c.id}`}
                    className="w-full py-2.5 px-3 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#241E1A] hover:bg-[#F7F3EB] disabled:opacity-50 transition min-h-[40px]"
                  >
                    Unirse a {c.name}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
