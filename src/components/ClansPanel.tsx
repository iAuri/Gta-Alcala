import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Coins,
  Flame,
  Landmark,
  Shield,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { ZONES } from '../shared/constants.ts';
import { authFetch } from '../lib/firebase.ts';
import type { ClanBattleEntry, ClanInfo } from '../shared/types.ts';

interface Props {
  clans: ClanInfo[];
  myClan: ClanInfo | null;
  busyKey: string | null;
  onJoinClan: (clanId: number) => void;
  onChallengeClan: (defenderId: number, zoneName: string, challengeType: 'duelo' | 'reto' | 'torneo') => Promise<string | null>;
  onRecoverClan: (clanId: number) => void;
}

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

export const ClansPanel: React.FC<Props> = ({
  clans,
  myClan,
  busyKey,
  onJoinClan,
  onChallengeClan,
  onRecoverClan,
}) => {
  const [challengeZone, setChallengeZone] = useState(ZONES[0].name);
  const [challengeType, setChallengeType] = useState<'duelo' | 'reto' | 'torneo'>('duelo');
  const [battles, setBattles] = useState<ClanBattleEntry[]>([]);
  const [battleBanner, setBattleBanner] = useState<string | null>(null);

  const loadBattles = async () => {
    try {
      const res = await authFetch('/api/clans/battles');
      if (res.ok) {
        const data = (await res.json()) as { battles: ClanBattleEntry[] };
        setBattles(data.battles);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadBattles();
  }, []);

  const handleChallenge = async (defenderId: number) => {
    const summary = await onChallengeClan(defenderId, challengeZone, challengeType);
    if (summary) {
      setBattleBanner(summary);
      void loadBattles();
    }
  };

  return (
    <div className="space-y-5">
      {/* Controls bar */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#241E1A]">Los 7 Clanes de Alcalá</h2>
          <p className="text-sm text-[#5C4F42] mt-0.5">
            {myClan
              ? `Perteneces a ${myClan.name} · ${myClan.specialty}`
              : 'Elige un clan para desbloquear ventajas pasivas y participar en batallas territoriales.'}
          </p>
        </div>

        {myClan && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={challengeZone}
              onChange={(e) => setChallengeZone(e.target.value)}
              className="rounded-xl border border-[#DDD5C7] bg-[#F7F3EB] px-3 py-2 text-xs font-semibold text-[#241E1A] min-h-[40px]"
            >
              {ZONES.map((z) => (
                <option key={z.id} value={z.name}>
                  {z.name}
                </option>
              ))}
            </select>
            <select
              value={challengeType}
              onChange={(e) => setChallengeType(e.target.value as 'duelo' | 'reto' | 'torneo')}
              className="rounded-xl border border-[#DDD5C7] bg-[#F7F3EB] px-3 py-2 text-xs font-semibold text-[#241E1A] min-h-[40px]"
            >
              <option value="duelo">Duelo (60 GZC · -15 res.)</option>
              <option value="reto">Reto (120 GZC · -30 res.)</option>
              <option value="torneo">Torneo (250 GZC · -60 res.)</option>
            </select>
          </div>
        )}
      </div>

      {battleBanner && (
        <div className="rounded-xl bg-[#241E1A] text-white px-4 py-3 text-sm font-medium">
          {battleBanner}
        </div>
      )}

      {/* Clan cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {clans.map((c) => {
          const isMine = myClan?.id === c.id;
          const resPct = Math.round((c.resistance / Math.max(1, c.maxResistance)) * 100);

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
                    Nv.{c.level} · {c.memberCount} miemb. · {c.territoriesCount} terr.
                  </div>
                </div>

                <div>
                  <h3 className="font-display text-xl font-bold text-[#241E1A]">{c.name}</h3>
                  <p className="text-xs font-semibold mt-0.5" style={{ color: c.color }}>
                    {c.specialty}
                  </p>
                </div>

                <p className="text-sm text-[#4F443A] leading-relaxed">{c.description}</p>

                {/* Resistance bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[#5C4F42] font-semibold">Resistencia</span>
                    <span className="font-bold text-[#241E1A]">
                      {c.resistance}/{c.maxResistance}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#EDE6D8] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, resPct)}%`, backgroundColor: c.color }}
                    />
                  </div>
                  <div className="text-[11px] text-[#6B5B45]">
                    Victorias: {c.winsCount} · Derrotas: {c.lossesCount}
                    {c.isRecovering ? ' · Recuperándose' : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[#F0EAE0]">
                {isMine ? (
                  <button
                    onClick={() => onRecoverClan(c.id)}
                    disabled={c.resistance >= c.maxResistance || busyKey === `rec-${c.id}`}
                    className="w-full py-2.5 rounded-xl bg-[#3F5A36] text-white text-xs font-semibold hover:bg-[#32492B] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition min-h-[40px]"
                  >
                    {c.resistance >= c.maxResistance ? 'Resistencia al máximo' : 'Recuperar energía'}
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => onJoinClan(c.id)}
                      disabled={busyKey === `join-${c.id}`}
                      className="px-3 py-2.5 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#241E1A] hover:bg-[#F7F3EB] transition min-h-[40px] whitespace-nowrap"
                    >
                      Unirse
                    </button>
                    {myClan && (
                      <button
                        onClick={() => void handleChallenge(c.id)}
                        disabled={busyKey === `chal-${c.id}`}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#C2522C] text-white text-xs font-semibold hover:bg-[#A64220] disabled:opacity-50 transition flex items-center justify-center gap-1.5 min-h-[40px] whitespace-nowrap"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>{busyKey === `chal-${c.id}` ? 'Retando…' : 'Retar'}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent battles */}
      <div className="rounded-2xl bg-white border border-[#E7E0D3] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F0EAE0] font-display text-lg font-bold text-[#241E1A]">
          Últimos enfrentamientos
        </div>
        {battles.length === 0 ? (
          <div className="p-6 text-sm text-[#6B5B45] text-center">
            Todavía no hay batallas registradas. ¡Sé el primero en lanzar un desafío!
          </div>
        ) : (
          <div className="divide-y divide-[#F0EAE0]">
            {battles.map((b) => (
              <div key={b.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="text-sm text-[#241E1A]">
                  <span className="font-semibold">{b.summary}</span>
                  <div className="text-xs text-[#6B5B45]">
                    {b.zoneName} · {b.challengeType}
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-[#C2522C] whitespace-nowrap">
                  {b.damage > 0 ? `-${b.damage} res.` : 'Defendido'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
