import React, { useEffect, useState } from 'react';
import { Clock, Pause, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { GameConfig } from '../shared/types.ts';
import {
  applyWorldTimeControl,
  getWorldTimeControl,
  getWorldTimeSnapshot,
  subscribeWorldTimeControl,
  type WorldTimeControlState,
} from '../shared/worldTime.ts';

interface AdminOverview {
  players: {
    userId: number;
    email: string;
    isAdmin: boolean;
    isSuspended: boolean;
    nickname: string | null;
    level: number | null;
    prestige: number | null;
    balance: number | null;
    ownedPropertiesCount?: number;
  }[];
  config: GameConfig;
  properties: { id: number; name: string; basePrice: number; baseIncomePerHour: number }[];
  passiveItems: { id: number; name: string; price: number; incomePerHour: number }[];
}

interface PlayerAudit {
  wallet: { balance: number; totalEarned: number; totalSpent: number } | null;
  ownedProperties: {
    id: number;
    slug: string;
    name: string;
    zone: string;
    basePrice: number;
    baseIncomePerHour?: number;
    currentIncomePerHour?: number;
    roiPer100k?: number;
    level: number;
    totalInvested: number;
  }[];
  ownedPassives: { itemId: number; name: string; price: number; quantity: number }[];
  gameStats: { gameType: string; plays: number; wagered: number; payout: number; net: number }[];
  transactions: {
    id: number;
    type: string;
    amount: number;
    balanceAfter: number;
    description: string;
    createdAt: string;
  }[];
}

interface EconomyAuditPropertyRow {
  propertyId: number;
  slug: string;
  name: string;
  zone: string;
  ownerUserId: number;
  ownerName: string;
  level: number;
  catalogPrice: number;
  catalogEquivalentInvested: number;
  storedTotalInvested: number;
  buySpent: number;
  upgradeSpent: number;
  actualSpent: number;
  spentSource: 'transactions' | 'total_invested';
  boughtBeforePriceIncrease: boolean;
  incomeBeforePerHour: number;
  incomeAfterPerHour: number;
  diffPerHour: number;
  roiBeforePer100k: number;
  roiAfterPer100k: number;
}

interface EconomyAuditPlayerRow {
  userId: number;
  nickname: string;
  propertiesCount: number;
  buySpent: number;
  upgradeSpent: number;
  totalSpent: number;
  totalLevelSum: number;
  incomeBeforePerHour: number;
  incomeAfterPerHour: number;
  diffPerHour: number;
  roiBeforePer100k: number;
  roiAfterPer100k: number;
}

interface EconomyAuditReport {
  generatedAt: string;
  totalOwnedProperties: number;
  adjustedPropertiesCount: number;
  boughtBeforeIncreaseCount: number;
  players: EconomyAuditPlayerRow[];
  properties: EconomyAuditPropertyRow[];
}

export const AdminPanel: React.FC<{ onRefreshGame: () => void }> = ({ onRefreshGame }) => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [auditUserId, setAuditUserId] = useState<number | null>(null);
  const [auditData, setAuditData] = useState<PlayerAudit | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [economyAudit, setEconomyAudit] = useState<{
    current: EconomyAuditReport;
    initialSnapshot: EconomyAuditReport | null;
  } | null>(null);
  const [economyLoading, setEconomyLoading] = useState(false);
  const [economyViewMode, setEconomyViewMode] = useState<'initial' | 'current'>('current');
  const [setBalanceInput, setSetBalanceInput] = useState<string>('15000');
  const [cfg, setCfg] = useState<GameConfig>({
    maxBet: 5000,
    minBet: 10,
    inflationMultiplier: 1,
    dailyRewardBase: 300,
    rouletteZeroHouseEdge: true,
  });
  const [eventForm, setEventForm] = useState({
    name: '',
    description: '',
    humorQuote: '',
    zone: 'alameda',
    bonusPct: 20,
  });
  const [clockControl, setClockControl] = useState<WorldTimeControlState>(() => getWorldTimeControl());
  const [clockSnap, setClockSnap] = useState(() => getWorldTimeSnapshot());
  const [clockHourDraft, setClockHourDraft] = useState<number>(() => getWorldTimeSnapshot().hourFloat);
  const [clockBusy, setClockBusy] = useState(false);

  const loadWorldTime = async () => {
    try {
      const res = await authFetch('/api/admin/world-time');
      if (res.ok) {
        const json = (await res.json()) as {
          worldTime: WorldTimeControlState;
          serverTimeMs?: number;
        };
        applyWorldTimeControl(json.worldTime, json.serverTimeMs);
        setClockControl(json.worldTime);
        const s = getWorldTimeSnapshot();
        setClockSnap(s);
        setClockHourDraft(Number(s.hourFloat.toFixed(2)));
      }
    } catch {
      // ignore transient error
    }
  };

  const sendWorldTimeAction = async (
    payload: {
      action: 'set_hour' | 'freeze' | 'resume' | 'set_speed' | 'reset';
      hour?: number;
      speedMultiplier?: number;
      keepFrozen?: boolean;
    },
    successLabel: string,
  ) => {
    setClockBusy(true);
    try {
      const res = await authFetch('/api/admin/world-time', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        worldTime?: WorldTimeControlState;
        serverTimeMs?: number;
      };
      if (!res.ok || !json.worldTime) {
        setError(json.error ?? 'No se pudo actualizar el reloj del mundo.');
        return;
      }
      applyWorldTimeControl(json.worldTime, json.serverTimeMs);
      setClockControl(json.worldTime);
      setClockSnap(getWorldTimeSnapshot());
      setMsg(successLabel);
    } catch {
      setError('No se pudo conectar con el servidor para cambiar la hora.');
    } finally {
      setClockBusy(false);
    }
  };

  useEffect(() => {
    const unsub = subscribeWorldTimeControl((st) => {
      setClockControl(st);
      setClockSnap(getWorldTimeSnapshot());
    });
    const timer = window.setInterval(() => {
      setClockSnap(getWorldTimeSnapshot());
    }, 500);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, []);

  const load = async () => {
    setError(null);
    try {
      const res = await authFetch('/api/admin/overview');
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? 'Acceso denegado.');
        return;
      }
      setData(json as AdminOverview);
      setCfg((json as AdminOverview).config);
    } catch {
      setError('No se pudo cargar el panel de administración.');
    }
  };

  const loadEconomyAudit = async () => {
    setEconomyLoading(true);
    try {
      const res = await authFetch('/api/admin/economy-audit');
      if (res.ok) {
        const json = (await res.json()) as {
          current: EconomyAuditReport;
          initialSnapshot: EconomyAuditReport | null;
        };
        setEconomyAudit(json);
        if (json.initialSnapshot && json.current.adjustedPropertiesCount === 0) {
          setEconomyViewMode('initial');
        }
      }
    } finally {
      setEconomyLoading(false);
    }
  };

  const runEconomyRebalance = async () => {
    setEconomyLoading(true);
    try {
      const res = await authFetch('/api/admin/economy-rebalance', { method: 'POST' });
      if (res.ok) {
        setMsg('Balance retroactivo ejecutado según el gasto real de cada negocio.');
        await loadEconomyAudit();
        await load();
        onRefreshGame();
      }
    } finally {
      setEconomyLoading(false);
    }
  };

  useEffect(() => {
    void load();
    void loadEconomyAudit();
    void loadWorldTime();
  }, []);

  const loadAudit = async (userId: number) => {
    setAuditLoading(true);
    try {
      const res = await authFetch(`/api/admin/player/${userId}/audit`);
      if (res.ok) {
        const json = (await res.json()) as PlayerAudit;
        setAuditData(json);
      }
    } finally {
      setAuditLoading(false);
    }
  };

  const toggleAudit = (userId: number) => {
    if (auditUserId === userId) {
      setAuditUserId(null);
      setAuditData(null);
      return;
    }
    setAuditUserId(userId);
    setAuditData(null);
    void loadAudit(userId);
  };

  const adjustBalance = async (userId: number, delta: number) => {
    const res = await authFetch('/api/admin/adjust-balance', {
      method: 'POST',
      body: JSON.stringify({ userId, delta, reason: `Ajuste admin (${delta > 0 ? '+' : ''}${delta} GZC)` }),
    });
    if (res.ok) {
      setMsg('Saldo actualizado.');
      await load();
      if (auditUserId === userId) await loadAudit(userId);
      onRefreshGame();
    }
  };

  const setExactBalance = async (userId: number, nextBalance: number) => {
    const clean = Math.max(0, Math.round(nextBalance));
    const res = await authFetch('/api/admin/set-balance', {
      method: 'POST',
      body: JSON.stringify({
        userId,
        balance: clean,
        reason: `Saldo fijado por admin a ${clean.toLocaleString('es-ES')} GZC`,
      }),
    });
    if (res.ok) {
      setMsg(`Saldo fijado a ${clean.toLocaleString('es-ES')} GZC.`);
      await load();
      if (auditUserId === userId) await loadAudit(userId);
      onRefreshGame();
    }
  };

  const revokeProperty = async (userId: number, propId: number, propName: string) => {
    const res = await authFetch(`/api/admin/properties/${propId}/revoke`, {
      method: 'POST',
    });
    if (res.ok) {
      setMsg(`Propiedad retirada: ${propName}`);
      await load();
      await loadAudit(userId);
      onRefreshGame();
    }
  };

  const revokePassive = async (userId: number, itemId: number, itemName: string) => {
    const res = await authFetch(`/api/admin/player/${userId}/passive-items/${itemId}/revoke`, {
      method: 'POST',
    });
    if (res.ok) {
      setMsg(`Objeto pasivo retirado: ${itemName}`);
      await loadAudit(userId);
      onRefreshGame();
    }
  };

  const toggleSuspend = async (userId: number, current: boolean) => {
    const res = await authFetch(`/api/admin/users/${userId}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ suspended: !current }),
    });
    if (res.ok) {
      await load();
    }
  };

  const saveConfig = async () => {
    const res = await authFetch('/api/admin/config', {
      method: 'POST',
      body: JSON.stringify(cfg),
    });
    if (res.ok) {
      setMsg('Configuración económica guardada.');
      onRefreshGame();
    }
  };

  const createEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/events', {
      method: 'POST',
      body: JSON.stringify({ ...eventForm, bonusType: 'passive_income' }),
    });
    if (res.ok) {
      setEventForm({ name: '', description: '', humorQuote: '', zone: 'alameda', bonusPct: 20 });
      setMsg('Evento especial creado y anunciado.');
      onRefreshGame();
    }
  };

  if (error) {
    return (
      <div className="rounded-2xl bg-[#FBECE8] border border-[#C2522C]/30 p-6 text-[#7B2812] text-sm font-medium">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-center text-sm text-[#6B5B45]">Cargando administración…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="w-6 h-6 text-[#C2522C]" />
        <h2 className="font-display text-2xl font-bold text-[#241E1A]">Panel de Administración</h2>
      </div>

      {msg && (
        <div className="rounded-xl bg-[#EDF3EB] px-4 py-2.5 text-sm font-semibold text-[#2B4324]">
          {msg}
        </div>
      )}

      {/* Global World Clock Control (synced across all players via WebSocket) */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-[#C2522C]" />
            <div>
              <h3 className="font-display text-lg font-bold text-[#241E1A]">
                Control del reloj del mundo
              </h3>
              <p className="text-xs text-[#6B5B45]">
                Cambia la hora, pausa el ciclo o acelera el día/noche para todos los jugadores en tiempo real.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F7F3EB] border border-[#E7E0D3] px-3 py-1.5 font-mono-num text-sm font-bold text-[#241E1A]">
              <span>{clockSnap.icon}</span>
              <span>{clockSnap.timeLabel}</span>
              <span className="text-xs font-sans font-semibold text-[#6B5B45]">· {clockSnap.phaseLabel}</span>
            </span>
            <span
              className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                clockControl.mode === 'frozen'
                  ? 'bg-[#FBECE8] text-[#9A3412]'
                  : 'bg-[#EDF3EB] text-[#2B4324]'
              }`}
            >
              {clockControl.mode === 'frozen' ? 'Pausado' : `En curso · ${clockControl.speedMultiplier}×`}
            </span>
          </div>
        </div>

        {/* Phase quick presets */}
        <div className="flex flex-wrap gap-2">
          {[
            { label: '🌅 Amanecer', hour: 6.75, note: 'Amanecer (06:45)' },
            { label: '☀️ Día', hour: 13.0, note: 'Día (13:00)' },
            { label: '🌇 Atardecer', hour: 18.83, note: 'Atardecer (18:50)' },
            { label: '🌙 Noche', hour: 23.0, note: 'Noche (23:00)' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={clockBusy}
              onClick={() => {
                setClockHourDraft(preset.hour);
                void sendWorldTimeAction(
                  { action: 'set_hour', hour: preset.hour },
                  `Hora global cambiada a ${preset.note}.`,
                );
              }}
              className="rounded-lg border border-[#DDD5C7] bg-[#FBF9F5] px-3 py-1.5 text-xs font-semibold text-[#241E1A] hover:bg-[#EFE8DA] disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Exact hour slider + time picker */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={23.98}
              step={0.05}
              value={clockHourDraft}
              onChange={(e) => setClockHourDraft(Number(e.target.value))}
              className="w-full accent-[#C2522C]"
            />
            <span className="font-mono-num text-xs font-bold text-[#241E1A] w-12 text-right">
              {String(Math.floor(clockHourDraft) % 24).padStart(2, '0')}:
              {String(Math.floor((clockHourDraft % 1) * 60) % 60).padStart(2, '0')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={clockBusy}
              onClick={() => {
                const hh = String(Math.floor(clockHourDraft) % 24).padStart(2, '0');
                const mm = String(Math.floor((clockHourDraft % 1) * 60) % 60).padStart(2, '0');
                void sendWorldTimeAction(
                  { action: 'set_hour', hour: clockHourDraft },
                  `Hora global fijada en ${hh}:${mm}.`,
                );
              }}
              className="rounded-lg bg-[#241E1A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3A312A] disabled:opacity-50"
            >
              Aplicar hora
            </button>
            {clockControl.mode === 'frozen' ? (
              <button
                type="button"
                disabled={clockBusy}
                onClick={() =>
                  void sendWorldTimeAction({ action: 'resume' }, 'Reloj global reanudado.')
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#2B4324] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#38572F] disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                Reanudar
              </button>
            ) : (
              <button
                type="button"
                disabled={clockBusy}
                onClick={() =>
                  void sendWorldTimeAction(
                    { action: 'freeze', hour: clockSnap.hourFloat },
                    `Reloj global pausado en ${clockSnap.timeLabel}.`,
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#C2522C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#A64220] disabled:opacity-50"
              >
                <Pause className="w-3.5 h-3.5" />
                Pausar
              </button>
            )}
          </div>
        </div>

        {/* Cycle speed selector + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE8DA]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-[#6B5B45] mr-1">Velocidad:</span>
            {[
              { mult: 0.5, label: '0.5× (4h)' },
              { mult: 1, label: '1× (2h)' },
              { mult: 2, label: '2× (1h)' },
              { mult: 6, label: '6× (20m)' },
              { mult: 12, label: '12× (10m)' },
              { mult: 60, label: '60× (2m)' },
              { mult: 120, label: '120× (1m)' },
            ].map((sp) => (
              <button
                key={sp.mult}
                type="button"
                disabled={clockBusy}
                onClick={() =>
                  void sendWorldTimeAction(
                    { action: 'set_speed', speedMultiplier: sp.mult },
                    `Velocidad del ciclo cambiada a ${sp.label}.`,
                  )
                }
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                  Math.abs(clockControl.speedMultiplier - sp.mult) < 0.01
                    ? 'bg-[#241E1A] text-white'
                    : 'bg-[#F7F3EB] text-[#5C4F42] border border-[#E7E0D3] hover:bg-[#EFE8DA]'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={clockBusy}
            onClick={() =>
              void sendWorldTimeAction(
                { action: 'reset' },
                'Reloj restaurado al ciclo automático de 2 horas.',
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDD5C7] px-3 py-1.5 text-xs font-semibold text-[#5C4F42] hover:bg-[#F7F3EB] disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar ciclo 2h
          </button>
        </div>
      </div>

      {/* Retroactive property economy audit & rebalance */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-[#241E1A]">
              Auditoría y balance retroactivo de negocios
            </h3>
            <p className="text-xs text-[#6B5B45]">
              Recalcula la renta de cada propiedad según lo realmente gastado en compras y mejoras (160 GZC/h por cada 100.000 GZC · x2 activo).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {economyAudit?.initialSnapshot && (
              <div className="flex rounded-lg border border-[#DDD5C7] overflow-hidden text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setEconomyViewMode('initial')}
                  className={`px-3 py-1.5 ${
                    economyViewMode === 'initial'
                      ? 'bg-[#241E1A] text-white'
                      : 'bg-white text-[#5C4F42] hover:bg-[#F7F3EB]'
                  }`}
                >
                  Antes / Después
                </button>
                <button
                  type="button"
                  onClick={() => setEconomyViewMode('current')}
                  className={`px-3 py-1.5 ${
                    economyViewMode === 'current'
                      ? 'bg-[#241E1A] text-white'
                      : 'bg-white text-[#5C4F42] hover:bg-[#F7F3EB]'
                  }`}
                >
                  Actual
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => void loadEconomyAudit()}
              disabled={economyLoading}
              className="px-3 py-1.5 rounded-lg border border-[#DDD5C7] text-xs font-semibold text-[#4F443A] hover:bg-[#F7F3EB] disabled:opacity-50"
            >
              Actualizar
            </button>
            <button
              type="button"
              onClick={() => void runEconomyRebalance()}
              disabled={economyLoading}
              className="px-3 py-1.5 rounded-lg bg-[#3F5A36] text-white text-xs font-semibold hover:bg-[#32492B] disabled:opacity-50"
            >
              {economyLoading ? 'Calculando…' : 'Aplicar balance'}
            </button>
          </div>
        </div>

        {(() => {
          const activeReport =
            economyViewMode === 'initial' && economyAudit?.initialSnapshot
              ? economyAudit.initialSnapshot
              : economyAudit?.current;
          if (!activeReport) {
            return (
              <div className="text-xs text-[#6B5B45] py-3">
                {economyLoading ? 'Analizando propiedades y transacciones…' : 'Sin datos de auditoría.'}
              </div>
            );
          }
          return (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 text-xs text-[#5C4F42]">
                <span>
                  Propiedades auditadas: <strong className="font-mono-num text-[#241E1A]">{activeReport.totalOwnedProperties}</strong>
                </span>
                <span>
                  Compradas antes de subidas: <strong className="font-mono-num text-[#C2522C]">{activeReport.boughtBeforeIncreaseCount}</strong>
                </span>
                <span>
                  Con ajuste aplicado: <strong className="font-mono-num text-[#3F5A36]">{activeReport.adjustedPropertiesCount}</strong>
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E7E0D3]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF7F2] text-[#6B5B45]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Jugador</th>
                      <th className="px-3 py-2 font-semibold text-right">Prop.</th>
                      <th className="px-3 py-2 font-semibold text-right">Compras</th>
                      <th className="px-3 py-2 font-semibold text-right">Mejoras</th>
                      <th className="px-3 py-2 font-semibold text-right">Gastado real</th>
                      <th className="px-3 py-2 font-semibold text-right">Antes</th>
                      <th className="px-3 py-2 font-semibold text-right">Balanceado</th>
                      <th className="px-3 py-2 font-semibold text-right">Ajuste</th>
                      <th className="px-3 py-2 font-semibold text-right">ROI/100k</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {activeReport.players.map((pl) => (
                      <tr key={pl.userId} className="bg-white">
                        <td className="px-3 py-2 font-bold text-[#241E1A]">{pl.nickname}</td>
                        <td className="px-3 py-2 text-right font-mono-num">{pl.propertiesCount}</td>
                        <td className="px-3 py-2 text-right font-mono-num">{pl.buySpent.toLocaleString('es-ES')}</td>
                        <td className="px-3 py-2 text-right font-mono-num">{pl.upgradeSpent.toLocaleString('es-ES')}</td>
                        <td className="px-3 py-2 text-right font-mono-num font-bold text-[#241E1A]">
                          {pl.totalSpent.toLocaleString('es-ES')}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#6B5B45]">
                          {pl.incomeBeforePerHour.toLocaleString('es-ES')}/h
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num font-bold text-[#3F5A36]">
                          {pl.incomeAfterPerHour.toLocaleString('es-ES')}/h
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono-num font-bold ${
                            pl.diffPerHour < 0 ? 'text-[#C2522C]' : pl.diffPerHour > 0 ? 'text-[#3F5A36]' : 'text-[#6B5B45]'
                          }`}
                        >
                          {pl.diffPerHour > 0 ? '+' : ''}
                          {pl.diffPerHour.toLocaleString('es-ES')}/h
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num">
                          {pl.roiBeforePer100k} → <strong>{pl.roiAfterPer100k}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {activeReport.properties.length > 0 && (
                <div className="max-h-64 overflow-auto rounded-xl border border-[#E7E0D3]">
                  <table className="w-full text-[11px] text-left">
                    <thead className="bg-[#FAF7F2] text-[#6B5B45] sticky top-0">
                      <tr>
                        <th className="px-3 py-1.5 font-semibold">Propiedad</th>
                        <th className="px-3 py-1.5 font-semibold">Dueño</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Nv.</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Gastado real</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Eq. catálogo</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Antes</th>
                        <th className="px-3 py-1.5 font-semibold text-right">Después</th>
                        <th className="px-3 py-1.5 font-semibold text-right">ROI/100k</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {activeReport.properties.map((pr) => (
                        <tr
                          key={pr.propertyId}
                          className={pr.boughtBeforePriceIncrease ? 'bg-[#FDF4F0]' : 'bg-white'}
                        >
                          <td className="px-3 py-1.5 font-semibold text-[#241E1A]">
                            {pr.name}
                            {pr.boughtBeforePriceIncrease && (
                              <span className="ml-1.5 text-[10px] font-bold text-[#C2522C]">
                                (Antes de subida)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-[#5C4F42]">{pr.ownerName}</td>
                          <td className="px-3 py-1.5 text-right font-mono-num">{pr.level}</td>
                          <td className="px-3 py-1.5 text-right font-mono-num font-semibold">
                            {pr.actualSpent.toLocaleString('es-ES')}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num text-[#6B5B45]">
                            {pr.catalogEquivalentInvested.toLocaleString('es-ES')}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num text-[#6B5B45]">
                            {pr.incomeBeforePerHour}/h
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num font-bold text-[#3F5A36]">
                            {pr.incomeAfterPerHour}/h
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num">
                            {pr.roiBeforePer100k} → {pr.roiAfterPer100k}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Economy config */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 space-y-4">
        <h3 className="font-display text-lg font-bold text-[#241E1A]">Economía global y salón</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label className="text-xs font-semibold text-[#5C4F42] space-y-1">
            <span>Apuesta mín.</span>
            <input
              type="number"
              value={cfg.minBet}
              onChange={(e) => setCfg({ ...cfg, minBet: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm font-mono-num"
            />
          </label>
          <label className="text-xs font-semibold text-[#5C4F42] space-y-1">
            <span>Apuesta máx.</span>
            <input
              type="number"
              value={cfg.maxBet}
              onChange={(e) => setCfg({ ...cfg, maxBet: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm font-mono-num"
            />
          </label>
          <label className="text-xs font-semibold text-[#5C4F42] space-y-1">
            <span>Inflación (x)</span>
            <input
              type="number"
              step="0.05"
              value={cfg.inflationMultiplier}
              onChange={(e) => setCfg({ ...cfg, inflationMultiplier: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm font-mono-num"
            />
          </label>
          <label className="text-xs font-semibold text-[#5C4F42] space-y-1">
            <span>Premio diario</span>
            <input
              type="number"
              value={cfg.dailyRewardBase}
              onChange={(e) => setCfg({ ...cfg, dailyRewardBase: Number(e.target.value) })}
              className="w-full rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm font-mono-num"
            />
          </label>
        </div>
        <button
          onClick={() => void saveConfig()}
          className="px-4 py-2 rounded-xl bg-[#241E1A] text-white text-xs font-semibold"
        >
          Guardar configuración
        </button>
      </div>

      {/* Create event */}
      <form
        onSubmit={(e) => void createEvent(e)}
        className="rounded-2xl bg-white border border-[#E7E0D3] p-5 space-y-3"
      >
        <h3 className="font-display text-lg font-bold text-[#241E1A]">Crear evento especial</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            required
            placeholder="Nombre (ej. Feria del pueblo)"
            value={eventForm.name}
            onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
            className="rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Frase humorística"
            value={eventForm.humorQuote}
            onChange={(e) => setEventForm({ ...eventForm, humorQuote: e.target.value })}
            className="rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm"
          />
          <input
            required
            placeholder="Descripción"
            value={eventForm.description}
            onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
            className="rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm sm:col-span-2"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-[#3F5A36] text-white text-xs font-semibold"
        >
          Publicar evento
        </button>
      </form>

      {/* Players table */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F0EAE0] font-display text-lg font-bold text-[#241E1A]">
          Jugadores registrados ({data.players.length})
        </div>
        <div className="divide-y divide-[#F0EAE0] overflow-x-auto">
          {data.players.map((p) => {
            const isOpen = auditUserId === p.userId;
            return (
              <div key={p.userId} className="px-5 py-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#241E1A]">
                      {p.nickname ?? 'Sin perfil'} · {p.email}
                    </div>
                    <div className="text-xs text-[#6B5B45] font-mono-num">
                      Nv.{p.level ?? 1} · {(p.balance ?? 0).toLocaleString('es-ES')} GZC
                      {typeof p.ownedPropertiesCount === 'number'
                        ? ` · ${p.ownedPropertiesCount} prop.`
                        : ''}
                      {p.isSuspended ? ' · SUSPENDIDO' : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => toggleAudit(p.userId)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        isOpen
                          ? 'bg-[#241E1A] text-white border-[#241E1A]'
                          : 'bg-[#F7F3EB] text-[#241E1A] border-[#DDD5C7]'
                      }`}
                    >
                      {isOpen ? 'Cerrar auditoría' : 'Auditar'}
                    </button>
                    <button
                      onClick={() => void adjustBalance(p.userId, 1000)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#EDF3EB] text-[#2B4324] text-xs font-semibold"
                    >
                      +1.000
                    </button>
                    <button
                      onClick={() => void adjustBalance(p.userId, -500)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FBECE8] text-[#7B2812] text-xs font-semibold"
                    >
                      -500
                    </button>
                    {!p.isAdmin && (
                      <button
                        onClick={() => void toggleSuspend(p.userId, p.isSuspended)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DDD5C7] text-xs font-semibold"
                      >
                        {p.isSuspended ? 'Reactivar' : 'Suspender'}
                      </button>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="rounded-xl bg-[#FAF7F0] border border-[#E7E0D3] p-4 space-y-4">
                    {auditLoading || !auditData ? (
                      <div className="text-xs text-[#6B5B45]">Cargando auditoría…</div>
                    ) : (
                      <>
                        {/* Direct set balance */}
                        <div className="flex flex-wrap items-end gap-2">
                          <label className="text-xs font-semibold text-[#5C4F42] space-y-1">
                            <span>Fijar saldo exacto (GZC)</span>
                            <input
                              type="number"
                              min={0}
                              value={setBalanceInput}
                              onChange={(e) => setSetBalanceInput(e.target.value)}
                              className="block w-36 rounded-lg border border-[#DDD5C7] bg-white px-2.5 py-1.5 text-xs font-mono-num"
                            />
                          </label>
                          <button
                            onClick={() => void setExactBalance(p.userId, Number(setBalanceInput) || 0)}
                            className="px-3 py-1.5 rounded-lg bg-[#C2522C] text-white text-xs font-semibold"
                          >
                            Aplicar saldo
                          </button>
                          <button
                            onClick={() => void setExactBalance(p.userId, 15000)}
                            className="px-3 py-1.5 rounded-lg bg-[#241E1A] text-white text-xs font-semibold"
                          >
                            Fijar en 15.000
                          </button>
                        </div>

                        {/* Casino stats */}
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-[#241E1A]">
                            Balance del Salón de Juegos
                          </div>
                          {auditData.gameStats.length === 0 ? (
                            <div className="text-xs text-[#6B5B45]">Sin partidas en el salón.</div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {auditData.gameStats.map((g) => (
                                <div
                                  key={g.gameType}
                                  className="rounded-lg bg-white border border-[#E7E0D3] px-3 py-2 text-xs"
                                >
                                  <div className="font-bold capitalize text-[#241E1A]">
                                    {g.gameType} ({g.plays} jug.)
                                  </div>
                                  <div
                                    className={`font-mono-num font-semibold ${
                                      g.net >= 0 ? 'text-[#C2522C]' : 'text-[#3F5A36]'
                                    }`}
                                  >
                                    Neto: {g.net >= 0 ? '+' : ''}
                                    {g.net.toLocaleString('es-ES')} GZC
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Owned properties */}
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-[#241E1A]">
                            Propiedades ({auditData.ownedProperties.length})
                          </div>
                          {auditData.ownedProperties.length === 0 ? (
                            <div className="text-xs text-[#6B5B45]">No tiene propiedades.</div>
                          ) : (
                            <div className="space-y-1.5">
                              {auditData.ownedProperties.map((prop) => (
                                <div
                                  key={prop.id}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#E7E0D3] px-3 py-2 text-xs"
                                >
                                  <div>
                                    <span className="font-bold text-[#241E1A]">{prop.name}</span>{' '}
                                    <span className="text-[#6B5B45] font-mono-num">
                                      (Nv.{prop.level} · {prop.totalInvested.toLocaleString('es-ES')} GZC
                                      {prop.currentIncomePerHour !== undefined
                                        ? ` · ${prop.currentIncomePerHour} GZC/h`
                                        : ''}
                                      {prop.roiPer100k !== undefined && prop.totalInvested > 0
                                        ? ` · ${prop.roiPer100k}/100k`
                                        : ''}
                                      )
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => void revokeProperty(p.userId, prop.id, prop.name)}
                                    className="px-2.5 py-1 rounded-md bg-[#FBECE8] text-[#7B2812] font-semibold"
                                  >
                                    Quitar propiedad
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Owned passive items */}
                        {auditData.ownedPassives.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-xs font-bold text-[#241E1A]">
                              Objetos pasivos ({auditData.ownedPassives.length})
                            </div>
                            <div className="space-y-1.5">
                              {auditData.ownedPassives.map((item) => (
                                <div
                                  key={item.itemId}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#E7E0D3] px-3 py-2 text-xs"
                                >
                                  <div>
                                    <span className="font-bold text-[#241E1A]">{item.name}</span>{' '}
                                    <span className="text-[#6B5B45] font-mono-num">
                                      x{item.quantity} ({item.price.toLocaleString('es-ES')} GZC c/u)
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => void revokePassive(p.userId, item.itemId, item.name)}
                                    className="px-2.5 py-1 rounded-md bg-[#FBECE8] text-[#7B2812] font-semibold"
                                  >
                                    Quitar
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Recent transactions */}
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-[#241E1A]">
                            Últimos movimientos ({auditData.transactions.length})
                          </div>
                          <div className="max-h-56 overflow-y-auto divide-y divide-[#EFEAE0] rounded-lg bg-white border border-[#E7E0D3]">
                            {auditData.transactions.map((t) => (
                              <div
                                key={t.id}
                                className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-[#241E1A]">
                                    {t.description}
                                  </div>
                                  <div className="text-[11px] text-[#6B5B45] font-mono-num">
                                    {t.type} · Saldo tras mov: {t.balanceAfter.toLocaleString('es-ES')}
                                  </div>
                                </div>
                                <div
                                  className={`font-mono-num font-bold shrink-0 ${
                                    t.amount >= 0 ? 'text-[#3F5A36]' : 'text-[#C2522C]'
                                  }`}
                                >
                                  {t.amount >= 0 ? '+' : ''}
                                  {t.amount.toLocaleString('es-ES')}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
