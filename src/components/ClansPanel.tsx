import React, { useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Coins,
  Crown,
  Flame,
  Landmark,
  LogOut,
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
  CLAN_LEAVE_FEE_GZC,
  computeClanMemberIncomeBreakdown,
  computeClanPassiveBreakdown,
} from '../shared/clans.ts';
import type {
  ClanDonorEntry,
  ClanInfo,
  ClanMemberEntry,
  ClanMembershipInfo,
  WalletInfo,
} from '../shared/types.ts';

interface Props {
  clans: ClanInfo[];
  myClan: ClanInfo | null;
  clanMembership?: ClanMembershipInfo | null;
  wallet?: WalletInfo | null;
  currentUserId?: number;
  busyKey: string | null;
  onJoinClan: (clanId: number) => void;
  onLeaveClan?: (clanId: number) => Promise<boolean>;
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
  currentUserId,
  busyKey,
  onJoinClan,
  onLeaveClan,
  onContributeClan,
}) => {
  const [amount, setAmount] = useState<number>(25);
  const [confirmJoinId, setConfirmJoinId] = useState<number | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [expandedCardTab, setExpandedCardTab] = useState<Record<number, 'donors' | 'members' | null>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const contribSectionRef = useRef<HTMLDivElement | null>(null);

  const totalFunds = (wallet?.balance ?? 0) + (wallet?.vaultBalance ?? 0);
  const step = clanMembership?.step ?? CLAN_DONATION_STEP;
  const minDonation = clanMembership?.minDonation ?? CLAN_CONTRIBUTION_MIN_GZC;
  const maxSingle = clanMembership?.maxSingleDonation ?? CLAN_CONTRIBUTION_MAX_GZC;
  const dailyCap = clanMembership?.dailyCap ?? CLAN_DAILY_CAP;
  const leaveFeeGzc = clanMembership?.leaveFeeGzc ?? CLAN_LEAVE_FEE_GZC;
  const donatedToday = clanMembership?.donatedToday ?? 0;
  const remainingToday = Math.max(0, dailyCap - donatedToday);
  const pctToday = Math.min(100, Math.round((donatedToday / dailyCap) * 100));

  const parsedAmount = Math.floor(Number(amount) || 0);
  const invalidAmount =
    parsedAmount < minDonation || parsedAmount > maxSingle || parsedAmount % step !== 0;
  const exceedsDailyCap = parsedAmount > remainingToday;
  const insufficientFunds = Boolean(wallet) && parsedAmount > totalFunds;
  const canAffordLeave = !wallet || totalFunds >= leaveFeeGzc;
  const isSubmitting = myClan ? busyKey === `contrib-${myClan.id}` : false;
  const isLeaving = myClan ? busyKey === `leave-${myClan.id}` : false;
  const myClanMetrics = myClan ? getClanMetrics(myClan) : null;
  const myClanFull = myClan ? clans.find((c) => c.id === myClan.id) ?? myClan : null;
  const myClanDonors: ClanDonorEntry[] = myClanFull?.donors ?? [];
  const myClanTopDonor: ClanDonorEntry | null = myClanFull?.topDonor ?? myClanDonors[0] ?? null;
  const myClanMembers: ClanMemberEntry[] = myClanFull?.members ?? [];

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

  const toggleCardTab = (clanId: number, tab: 'donors' | 'members') => {
    setExpandedCardTab((prev) => ({
      ...prev,
      [clanId]: prev[clanId] === tab ? null : tab,
    }));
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

  const handleConfirmLeave = async () => {
    if (!myClan || !onLeaveClan || isLeaving) return;
    setErrorMsg(null);
    setFeedback(null);
    if (!canAffordLeave) {
      setErrorMsg(
        `Necesitas ${leaveFeeGzc.toLocaleString('es-ES')} GZC entre efectivo y caja fuerte para salir del clan.`,
      );
      return;
    }
    const ok = await onLeaveClan(myClan.id);
    if (ok) {
      setConfirmLeave(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header card */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold text-[#241E1A]">Los 7 Clanes de Alcalá</h2>
          <p className="text-sm text-[#5C4F42]">
            {myClan && personalBreakdown
              ? `Perteneces al ${myClan.name} · Tu beneficio pasivo actual: +${formatRate(personalBreakdown.totalIncomePerHour)} GZC/h.`
              : 'Todos los clanes parten en igualdad de condiciones: mientras más miembros y más aportaciones se acumulen desde tu entrada, más GZC/h ganas.'}
          </p>
        </div>
        <div className="rounded-xl bg-[#F7F3EB] border border-[#E7E0D3] px-4 py-2.5 text-xs text-[#4F443A] shrink-0 space-y-0.5">
          <div className="font-bold text-[#241E1A]">Sistema equilibrado de clanes</div>
          <div className="font-mono-num">
            +{CLAN_INCOME_PER_MEMBER_PER_HOUR} GZC/h por miembro · +{CLAN_INCOME_PER_STEP_PER_HOUR} GZC/h por cada{' '}
            {CLAN_INVESTMENT_STEP_GZC.toLocaleString('es-ES')} GZC · salida {leaveFeeGzc.toLocaleString('es-ES')} GZC
          </div>
        </div>
      </div>

      {/* Rules banner when player has no clan */}
      {!myClan && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs sm:text-sm text-amber-950 flex items-start gap-3">
          <LogOut className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <div className="font-bold">Cambio de clan y reparto justo desde tu entrada</div>
            <p className="text-xs text-amber-900 leading-relaxed">
              Si luego quieres cambiar de clan, podrás salir pagando{' '}
              <strong className="font-mono-num">{leaveFeeGzc.toLocaleString('es-ES')} GZC</strong> y entrar en otro.
              Además, si el clan ya tenía dinero invertido antes de tu entrada,{' '}
              <strong>no cobrarás esas recompensas previas</strong>: solo cuentan las aportaciones hechas desde que te unas.
            </p>
          </div>
        </div>
      )}

      {/* Active clan panel */}
      {myClan && myClanMetrics && personalBreakdown && (
        <div
          ref={contribSectionRef}
          className="rounded-2xl bg-[#241E1A] text-white border border-[#3B312B] p-5 space-y-5 scroll-mt-24"
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <TrendingUp className="w-4 h-4" />
                  <span>Inversión pasiva · {myClan.name}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-stone-200">
                  <Users className="w-3 h-3 text-amber-300" />
                  {myClanMembers.length || myClan.memberCount} miembros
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
                  .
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

            <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
              <div className="rounded-xl bg-white/10 px-4 py-2.5 text-right">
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

              {onLeaveClan && !confirmLeave && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setFeedback(null);
                    setConfirmLeave(true);
                  }}
                  disabled={isLeaving}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-red-400/40 bg-red-500/15 text-red-200 text-xs font-semibold hover:bg-red-500/25 disabled:opacity-50 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Salir del clan ({leaveFeeGzc.toLocaleString('es-ES')} GZC)</span>
                </button>
              )}
            </div>
          </div>

          {confirmLeave && (
            <div className="rounded-xl bg-red-950/60 border border-red-400/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-red-100 leading-relaxed">
                ¿Pagar <strong className="font-mono-num">{leaveFeeGzc.toLocaleString('es-ES')} GZC</strong> para salir del{' '}
                <strong>{myClan.name}</strong>? Podrás unirte a otro clan después. Tus aportaciones anteriores quedarán en el fondo de este clan y en el nuevo solo contarás lo que se invierta desde tu entrada.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleConfirmLeave()}
                  disabled={isLeaving || !canAffordLeave}
                  className="px-3.5 py-2 rounded-lg bg-red-500 text-white text-xs font-bold hover:bg-red-600 disabled:opacity-45 disabled:cursor-not-allowed transition whitespace-nowrap"
                >
                  {isLeaving ? 'Saliendo…' : `Pagar ${leaveFeeGzc.toLocaleString('es-ES')} GZC y salir`}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  disabled={isLeaving}
                  className="px-3 py-2 rounded-lg border border-white/20 text-xs font-semibold text-stone-200 hover:bg-white/10 transition"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Contribute form */}
          <form onSubmit={(e) => void handleSubmitContribution(e)} className="space-y-3 pt-1">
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

          {/* Active clan Donors & Members side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-white/10">
            {/* Donors */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
                  <Crown className="w-4 h-4 shrink-0" />
                  <span>Donadores del clan ({myClanDonors.length})</span>
                </h3>
                <span className="text-[11px] font-mono-num text-stone-300">
                  Total: {myClanMetrics.investedGzc.toLocaleString('es-ES')} GZC
                </span>
              </div>

              {myClanTopDonor && (
                <div className="rounded-lg bg-amber-400/15 border border-amber-300/35 px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Mayor donador
                    </div>
                    <div className="text-sm font-bold text-white truncate">
                      {myClanTopDonor.name}
                      {currentUserId && myClanTopDonor.userId === currentUserId && (
                        <span className="ml-1.5 text-[11px] font-medium text-emerald-300">(Tú)</span>
                      )}
                      {!myClanTopDonor.isCurrentMember && (
                        <span className="ml-1.5 text-[10px] font-normal text-stone-300">(exmiembro)</span>
                      )}
                    </div>
                  </div>
                  <div className="font-mono-num text-sm font-extrabold text-amber-300 shrink-0">
                    {myClanTopDonor.totalDonated.toLocaleString('es-ES')} GZC
                  </div>
                </div>
              )}

              {myClanDonors.length === 0 ? (
                <p className="text-xs text-stone-400">
                  Todavía nadie ha donado a este clan. ¡Sé el primero!
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto divide-y divide-white/10 pr-1">
                  {myClanDonors.map((d) => (
                    <div
                      key={`${d.userId}-${d.rank}`}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono-num w-6 font-bold shrink-0 ${
                            d.rank === 1 ? 'text-amber-300' : 'text-stone-400'
                          }`}
                        >
                          #{d.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {d.name}
                            {currentUserId && d.userId === currentUserId && (
                              <span className="ml-1 text-[10px] text-emerald-300">(Tú)</span>
                            )}
                          </div>
                          {!d.isCurrentMember && (
                            <div className="text-[10px] text-stone-400">Exmiembro</div>
                          )}
                        </div>
                      </div>
                      <span className="font-mono-num font-bold text-emerald-300 shrink-0">
                        {d.totalDonated.toLocaleString('es-ES')} GZC
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Members */}
            <div className="rounded-xl bg-white/5 border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>Miembros del clan ({myClanMembers.length})</span>
                </h3>
                <span className="text-[11px] font-mono-num text-stone-300">
                  +{formatRate(myClanMetrics.memberIncomePerHour)} GZC/h
                </span>
              </div>

              {myClanMembers.length === 0 ? (
                <p className="text-xs text-stone-400">Sin miembros registrados todavía.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-white/10 pr-1">
                  {myClanMembers.map((mem) => (
                    <div
                      key={mem.userId}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate leading-tight">
                          {mem.name}
                          {currentUserId && mem.userId === currentUserId && (
                            <span className="ml-1 text-[10px] text-emerald-300">(Tú)</span>
                          )}
                        </div>
                        <div className="text-[10px] text-stone-400 truncate mt-0.5">
                          Nv.{mem.level} · {mem.title}
                        </div>
                      </div>
                      <span className="font-mono-num text-[11px] font-semibold text-amber-200 shrink-0">
                        {mem.totalContributed.toLocaleString('es-ES')} GZC
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7 Alcalá clan cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {clans.map((c) => {
          const isMine = myClan?.id === c.id;
          const m = getClanMetrics(c);
          const askingConfirm = confirmJoinId === c.id;
          const cardDonors = c.donors ?? [];
          const cardTopDonor = c.topDonor ?? cardDonors[0] ?? null;
          const cardMembers = c.members ?? [];
          const activeDetailTab = expandedCardTab[c.id] ?? null;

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
                      : `Referencia miembros: +${formatRate(m.memberIncomePerHour)} GZC/h · Fondo: ${m.investedGzc.toLocaleString('es-ES')} GZC`}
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
                  <div className="pt-1.5 mt-1 border-t border-[#E6DED0] flex items-center justify-between gap-2">
                    <span className="text-[#5C4F42] flex items-center gap-1 shrink-0">
                      <Crown className="w-3.5 h-3.5 text-amber-600" />
                      Mayor donador
                    </span>
                    {cardTopDonor ? (
                      <span className="font-semibold text-[#241E1A] truncate text-right">
                        {cardTopDonor.name}{' '}
                        <span className="font-mono-num text-[#3F5A36]">
                          ({cardTopDonor.totalDonated.toLocaleString('es-ES')})
                        </span>
                      </span>
                    ) : (
                      <span className="text-[#8C7B6B] italic">Sin donadores</span>
                    )}
                  </div>
                </div>

                {/* Expandable Donors & Members toggles */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCardTab(c.id, 'donors')}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-1 transition ${
                      activeDetailTab === 'donors'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-[#FAF8F4] border-[#E7E0D3] text-[#4F443A] hover:bg-[#F3EDE1]'
                    }`}
                  >
                    <span className="truncate">Donadores ({cardDonors.length})</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        activeDetailTab === 'donors' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCardTab(c.id, 'members')}
                    className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-1 transition ${
                      activeDetailTab === 'members'
                        ? 'bg-[#EDF3EB] border-[#3F5A36]/40 text-[#2E4327]'
                        : 'bg-[#FAF8F4] border-[#E7E0D3] text-[#4F443A] hover:bg-[#F3EDE1]'
                    }`}
                  >
                    <span className="truncate">Miembros ({cardMembers.length})</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        activeDetailTab === 'members' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {activeDetailTab === 'donors' && (
                  <div className="rounded-xl bg-[#FAF8F4] border border-[#E7E0D3] p-2.5 max-h-48 overflow-y-auto">
                    {cardDonors.length === 0 ? (
                      <p className="text-[11px] text-[#8C7B6B] text-center py-1">
                        Aún no hay donadores en este clan.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#ECE5D8]">
                        {cardDonors.map((d) => (
                          <div
                            key={`${c.id}-donor-${d.userId}`}
                            className="flex items-center justify-between gap-2 py-1.5 text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`font-mono-num font-bold w-5 shrink-0 ${
                                  d.rank === 1 ? 'text-amber-600' : 'text-[#8C7B6B]'
                                }`}
                              >
                                #{d.rank}
                              </span>
                              <span className="font-semibold text-[#241E1A] truncate">
                                {d.name}
                                {currentUserId && d.userId === currentUserId && (
                                  <span className="ml-1 text-[10px] text-[#3F5A36]">(Tú)</span>
                                )}
                                {!d.isCurrentMember && (
                                  <span className="ml-1 text-[10px] font-normal text-[#8C7B6B]">
                                    (ex)
                                  </span>
                                )}
                              </span>
                            </div>
                            <span className="font-mono-num font-bold text-[#3F5A36] shrink-0">
                              {d.totalDonated.toLocaleString('es-ES')} GZC
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeDetailTab === 'members' && (
                  <div className="rounded-xl bg-[#FAF8F4] border border-[#E7E0D3] p-2.5 max-h-48 overflow-y-auto">
                    {cardMembers.length === 0 ? (
                      <p className="text-[11px] text-[#8C7B6B] text-center py-1">
                        Aún no hay miembros en este clan.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#ECE5D8]">
                        {cardMembers.map((mem) => (
                          <div
                            key={`${c.id}-mem-${mem.userId}`}
                            className="flex items-center justify-between gap-2 py-1.5 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#241E1A] truncate leading-tight">
                                {mem.name}
                                {currentUserId && mem.userId === currentUserId && (
                                  <span className="ml-1 text-[10px] text-[#3F5A36]">(Tú)</span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#6B5B45] truncate">
                                Nv.{mem.level} · {mem.title}
                              </div>
                            </div>
                            <span className="font-mono-num text-[10px] font-semibold text-[#5C4F42] shrink-0">
                              {mem.totalContributed.toLocaleString('es-ES')} GZC
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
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
                    Tu clan actual · Aportar dinero o salir
                  </button>
                ) : myClan ? (
                  <div className="w-full py-2.5 px-3 rounded-xl bg-[#F7F3EB] border border-[#E7E0D3] text-xs font-semibold text-[#6B5B45] flex items-center justify-center gap-1.5 min-h-[40px] text-center">
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>Sal de tu clan ({leaveFeeGzc.toLocaleString('es-ES')} GZC) para cambiarte</span>
                  </div>
                ) : askingConfirm ? (
                  <div className="space-y-2 rounded-xl bg-amber-50 border border-amber-200 p-3">
                    <p className="text-[11px] font-semibold text-amber-950 leading-snug">
                      ¿Unirte a {c.name}? No cobrarás los{' '}
                      {m.investedGzc.toLocaleString('es-ES')} GZC invertidos antes de tu entrada. Si más tarde quieres cambiar, salir cuesta{' '}
                      {leaveFeeGzc.toLocaleString('es-ES')} GZC.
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
