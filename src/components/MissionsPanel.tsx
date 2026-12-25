import React, { useState } from 'react';
import { CalendarDays, CheckCircle2, Gift, Sparkles, Star } from 'lucide-react';
import { GAME_ASSETS } from '../lib/assets.ts';
import type { GameEventInfo, MissionInfo } from '../shared/types.ts';

interface Props {
  missions: MissionInfo[];
  events: GameEventInfo[];
  dailyAvailable: boolean;
  busyKey: string | null;
  onClaimMission: (missionId: number) => void;
  onClaimDaily: () => void;
}

export const MissionsPanel: React.FC<Props> = ({
  missions,
  events,
  dailyAvailable,
  busyKey,
  onClaimMission,
  onClaimDaily,
}) => {
  const [period, setPeriod] = useState<'todas' | 'daily' | 'weekly' | 'legendary'>('todas');
  const filtered = period === 'todas' ? missions : missions.filter((m) => m.period === period);

  return (
    <div className="space-y-5">
      {/* Daily reward banner */}
      <div className="rounded-2xl bg-[#241E1A] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#B88414] flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold">Recompensa diaria del pueblo</h2>
            <p className="text-xs text-white/75 mt-0.5">
              Entra cada día para recibir GazulCoins y prestigio extra (bonus si perteneces al Clan Zanona).
            </p>
          </div>
        </div>
        <button
          onClick={onClaimDaily}
          disabled={!dailyAvailable || busyKey === 'daily'}
          className="px-5 py-2.5 rounded-xl bg-[#E3B341] text-[#241E1A] text-sm font-bold hover:bg-[#D4A433] disabled:opacity-45 disabled:cursor-not-allowed transition whitespace-nowrap shrink-0 min-h-[44px]"
        >
          {dailyAvailable ? (busyKey === 'daily' ? 'Cobrando…' : 'Reclamar premio') : 'Ya cobrada hoy'}
        </button>
      </div>

      {/* Active events */}
      {events.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => (
            <div key={ev.id} className="relative rounded-2xl overflow-hidden border border-[#E7E0D3] bg-white">
              <div className="relative h-28 bg-[#3F5A36]">
                <img
                  src={ev.zone === 'zona-natural' ? GAME_ASSETS.coracha : GAME_ASSETS.castle}
                  alt={ev.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <div className="text-[11px] font-semibold text-amber-200 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> Evento activo · +{ev.bonusPct}%
                  </div>
                  <h3 className="font-display text-lg font-bold">{ev.name}</h3>
                </div>
              </div>
              <div className="p-4 text-sm text-[#4F443A]">
                <p>{ev.description}</p>
                <p className="text-xs italic text-[#7B6956] mt-1.5">«{ev.humorQuote}»</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EDE6D8] rounded-xl w-fit max-w-full overflow-x-auto">
        {[
          { id: 'todas', label: 'Todas' },
          { id: 'daily', label: 'Diarias' },
          { id: 'weekly', label: 'Semanales' },
          { id: 'legendary', label: 'Legendarias' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setPeriod(t.id as typeof period)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
              period === t.id ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Missions list */}
      <div className="space-y-3">
        {filtered.map((m) => {
          const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));
          return (
            <div
              key={m.id}
              className={`rounded-2xl bg-white border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                m.period === 'legendary' ? 'border-[#B88414]/60' : 'border-[#E7E0D3]'
              }`}
            >
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2 text-xs text-[#6B5B45]">
                  {m.period === 'legendary' ? (
                    <Star className="w-3.5 h-3.5 text-[#B88414]" />
                  ) : (
                    <CalendarDays className="w-3.5 h-3.5 text-[#C2522C]" />
                  )}
                  <span className="capitalize font-medium">
                    {m.period === 'daily'
                      ? 'Diaria'
                      : m.period === 'weekly'
                        ? 'Semanal'
                        : 'Legendaria'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-[#3F5A36]">
                    +{m.rewardGzc.toLocaleString('es-ES')} GZC
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>+{m.rewardPrestige} prestigio</span>
                </div>
                <h3 className="font-display text-lg font-bold text-[#241E1A]">{m.title}</h3>
                <p className="text-sm text-[#4F443A]">{m.description}</p>
                {m.rewardTitle && (
                  <p className="text-xs font-semibold text-[#B88414]">
                    Desbloquea el título: {m.rewardTitle}
                  </p>
                )}

                <div className="space-y-1 max-w-md pt-1">
                  <div className="flex justify-between text-xs font-mono-num text-[#6B5B45]">
                    <span>Progreso</span>
                    <span>
                      {m.progress.toLocaleString('es-ES')} / {m.target.toLocaleString('es-ES')}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#EDE6D8] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: m.period === 'legendary' ? '#B88414' : '#3F5A36',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                {m.claimed ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F5A36]">
                    <CheckCircle2 className="w-4 h-4" /> Reclamada
                  </span>
                ) : m.completed ? (
                  <button
                    onClick={() => onClaimMission(m.id)}
                    disabled={busyKey === `miss-${m.id}`}
                    className="px-5 py-2.5 rounded-xl bg-[#C2522C] text-white text-xs font-bold hover:bg-[#A64220] transition min-h-[42px] whitespace-nowrap"
                  >
                    {busyKey === `miss-${m.id}` ? 'Cobrando…' : 'Reclamar'}
                  </button>
                ) : (
                  <span className="text-xs font-mono-num text-[#6B5B45]">{pct}%</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
