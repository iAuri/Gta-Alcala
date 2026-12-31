import React, { useEffect, useState } from 'react';
import { Banknote, ChevronDown, Gauge, Home, ReceiptText, Send, ShieldCheck, TrendingUp, Trophy, Users } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { CAR_MODELS_BY_SLUG, getWorldAreaActivityLabel } from '../shared/constants.ts';
import { getClanDisplayName } from '../shared/clans.ts';
import type {
  ChatMessage,
  ClanInfo,
  HighwayLeaderboardEntry,
  OnlinePlayer,
  PlayerProfile,
  RankingEntry,
  TransactionEntry,
} from '../shared/types.ts';

interface Props {
  profile: PlayerProfile;
  onlinePlayers: OnlinePlayer[];
  chatMessages: ChatMessage[];
  onSendMessage: (body: string) => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  onCreateRoom: (name: string) => Promise<string | null>;
  onVisitHouse?: (userId: number) => void;
}

interface RankingsPayload {
  richest: RankingEntry[];
  mostProps: RankingEntry[];
  topClans: ClanInfo[];
  highestLevel: RankingEntry[];
  mostBetWins: RankingEntry[];
  bestBusiness: RankingEntry[];
  mostPrestige: RankingEntry[];
  mostVeteran: RankingEntry[];
  highwayTop?: HighwayLeaderboardEntry[];
}

type RankTab =
  | 'richest'
  | 'mostProps'
  | 'topClans'
  | 'highwayTop'
  | 'highestLevel'
  | 'mostBetWins'
  | 'bestBusiness'
  | 'mostPrestige'
  | 'mostVeteran';

export const SocialRankingPanel: React.FC<Props> = ({
  profile,
  onlinePlayers,
  chatMessages,
  onSendMessage,
  onJoinRoom,
  onCreateRoom,
  onVisitHouse,
}) => {
  const [section, setSection] = useState<'ranking' | 'amigos' | 'movimientos'>('ranking');
  const [rankTab, setRankTab] = useState<RankTab>('richest');
  const [rankings, setRankings] = useState<RankingsPayload | null>(null);
  const [expandedIncomeUserId, setExpandedIncomeUserId] = useState<number | null>(null);
  const [txs, setTxs] = useState<TransactionEntry[]>([]);
  const [chatText, setChatText] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [roomMsg, setRoomMsg] = useState<string | null>(null);

  useEffect(() => {
    if (section === 'ranking') {
      void (async () => {
        const res = await authFetch('/api/rankings');
        if (res.ok) setRankings((await res.json()) as RankingsPayload);
      })();
    } else if (section === 'movimientos') {
      void (async () => {
        const res = await authFetch('/api/transactions');
        if (res.ok) {
          const data = (await res.json()) as { transactions: TransactionEntry[] };
          setTxs(data.transactions);
        }
      })();
    }
  }, [section]);

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    setChatText('');
    await onSendMessage(trimmed);
  };

  const handleCreateRoom = async () => {
    if (!newRoomName.trim()) return;
    const code = await onCreateRoom(newRoomName.trim());
    if (code) {
      setNewRoomName('');
      setRoomMsg(`Sala creada. Comparte este código con tus amigos: ${code}`);
    }
  };

  const handleJoinRoom = async () => {
    if (!joinCode.trim()) return;
    await onJoinRoom(joinCode.trim());
    setJoinCode('');
    setRoomMsg(`Te has cambiado a la sala ${joinCode.trim().toUpperCase()}.`);
  };

  const rankTabs: { id: RankTab; label: string }[] = [
    { id: 'richest', label: 'Más rico' },
    { id: 'highwayTop', label: 'Carrera Online' },
    { id: 'mostProps', label: 'Propiedades' },
    { id: 'topClans', label: 'Clanes' },
    { id: 'highestLevel', label: 'Nivel' },
    { id: 'mostBetWins', label: 'Apuestas' },
    { id: 'bestBusiness', label: 'Mejor negocio' },
    { id: 'mostPrestige', label: 'Prestigio' },
    { id: 'mostVeteran', label: 'Veterano' },
  ];

  const activeRows =
    rankings && rankTab !== 'topClans' && rankTab !== 'highwayTop' ? rankings[rankTab] : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 bg-[#EDE6D8] rounded-xl w-fit">
        <button
          onClick={() => setSection('ranking')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap ${
            section === 'ranking' ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Rankings</span>
        </button>
        <button
          onClick={() => setSection('amigos')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap ${
            section === 'amigos' ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Amigos y chat ({onlinePlayers.length})</span>
        </button>
        <button
          onClick={() => setSection('movimientos')}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap ${
            section === 'movimientos' ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
          }`}
        >
          <ReceiptText className="w-4 h-4" />
          <span>Historial GZC</span>
        </button>
      </div>

      {section === 'ranking' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {rankTabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setRankTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                  rankTab === t.id
                    ? 'bg-[#241E1A] text-white'
                    : 'bg-white border border-[#E7E0D3] text-[#5C4F42]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white border border-[#E7E0D3] overflow-hidden">
            {!rankings ? (
              <div className="p-8 text-center text-sm text-[#6B5B45]">Cargando clasificaciones…</div>
            ) : rankTab === 'topClans' ? (
              <div className="divide-y divide-[#F0EAE0]">
                {rankings.topClans.map((c, idx) => (
                  <div key={c.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num w-6 text-sm font-bold text-[#6B5B45]">
                        #{idx + 1}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <div>
                        <div className="text-sm font-bold text-[#241E1A]">{c.name}</div>
                        <div className="text-xs text-[#6B5B45]">
                          {c.memberCount} miembros · {c.territoriesCount} territorios · {c.winsCount} victorias
                        </div>
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-[#241E1A]">
                      {c.xp} XP
                    </div>
                  </div>
                ))}
              </div>
            ) : rankTab === 'highwayTop' ? (
              <div className="divide-y divide-[#F0EAE0]">
                {(!rankings.highwayTop || rankings.highwayTop.length === 0) ? (
                  <div className="p-8 text-center text-sm text-[#6B5B45]">
                    Todavía nadie ha marcado distancia en Carrera Online. ¡Conduce tu coche propio por la rotonda de entrada!
                  </div>
                ) : (
                  rankings.highwayTop.map((row) => {
                    const modelDef = CAR_MODELS_BY_SLUG.get(row.carModelSlug);
                    return (
                      <div
                        key={row.userId}
                        className={`px-5 py-3.5 flex items-center justify-between gap-3 ${
                          row.userId === profile.userId ? 'bg-[#EDF3EB]/60' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono-num w-7 text-sm font-bold text-[#6B5B45] shrink-0">
                            #{row.rank}
                          </span>
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-[#241E1A]/20 shrink-0"
                            style={{ backgroundColor: row.carPaintColor }}
                            title={modelDef?.name ?? row.carModelSlug}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#241E1A] flex items-center gap-2 leading-tight">
                              <span className="truncate">{row.name}</span>
                              {row.userId === profile.userId && (
                                <span className="text-[11px] font-medium text-[#3F5A36] shrink-0">
                                  (Tú)
                                </span>
                              )}
                            </div>
                            {row.clanSlug && (
                              <div
                                className="text-[11px] font-semibold truncate leading-tight mt-0.5"
                                style={{ color: row.clanColor ?? '#6B5B45' }}
                              >
                                {getClanDisplayName(row.clanSlug)}
                              </div>
                            )}
                            <div className="text-xs text-[#6B5B45] truncate mt-0.5">
                              {modelDef?.name ?? row.carModelSlug} · Punta {row.bestTopSpeedKmh} km/h
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-sm font-bold text-[#241E1A] flex items-center justify-end gap-1 whitespace-nowrap">
                            <Gauge className="w-3.5 h-3.5 text-[#C2522C]" />
                            <span>{row.bestDistanceMeters.toLocaleString('es-ES')} m</span>
                          </div>
                          <div className="text-[11px] text-[#6B5B45] font-mono-num">
                            {row.totalRuns} {row.totalRuns === 1 ? 'carrera' : 'carreras'} · {row.totalDodged} esquivados
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#F0EAE0]">
                {activeRows.map((row) => {
                  const isExpanded = expandedIncomeUserId === row.userId;
                  const bd = row.incomeBreakdown;
                  const gzcPerHour = row.incomePerHour ?? 0;
                  return (
                    <div
                      key={row.userId}
                      className={`px-5 py-3.5 transition ${
                        row.userId === profile.userId ? 'bg-[#EDF3EB]/60' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono-num w-7 text-sm font-bold text-[#6B5B45] shrink-0">
                            #{row.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#241E1A] flex items-center gap-2 leading-tight">
                              <span className="truncate">{row.name}</span>
                              {row.userId === profile.userId && (
                                <span className="text-[11px] font-medium text-[#3F5A36] shrink-0">(Tú)</span>
                              )}
                            </div>
                            {row.clanSlug && (
                              <div
                                className="text-[11px] font-semibold truncate leading-tight mt-0.5"
                                style={{ color: row.clanColor ?? '#6B5B45' }}
                              >
                                {getClanDisplayName(row.clanSlug)}
                              </div>
                            )}
                            <div className="text-xs text-[#6B5B45] truncate mt-0.5">
                              {row.title}
                              {row.extra && rankTab === 'bestBusiness' ? ` · ${row.extra}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end shrink-0">
                          <div className="font-mono-num text-sm font-bold text-[#241E1A] whitespace-nowrap">
                            {row.value.toLocaleString('es-ES')}{' '}
                            <span className="text-xs font-normal text-[#6B5B45]">
                              {rankTab === 'bestBusiness' ? 'GZC/h' : row.extra ?? ''}
                            </span>
                          </div>
                          {bd && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedIncomeUserId((prev) =>
                                  prev === row.userId ? null : row.userId,
                                )
                              }
                              className="mt-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mr-1.5 text-[11px] font-mono-num font-semibold text-[#3F5A36] hover:bg-[#EDF3EB] transition whitespace-nowrap"
                              title="Ver de dónde genera sus GazulCoins por hora"
                            >
                              <TrendingUp className="w-3 h-3 shrink-0" />
                              <span>+{gzcPerHour.toLocaleString('es-ES')} GZC/h</span>
                              <ChevronDown
                                className={`w-3 h-3 transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          )}
                          {onVisitHouse && row.hasSafehouse && row.userId !== profile.userId && (
                            <button
                              type="button"
                              onClick={() => onVisitHouse(row.userId)}
                              className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#1D271B] hover:bg-[#2A3927] text-[#D8F8B0] border border-[#44623B] px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap"
                              title={`Visitar la casa de ${row.name} como invitado`}
                            >
                              <Home className="w-3 h-3 shrink-0" />
                              <span>Visitar casa</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {rankTab === 'richest' && (
                        <div className="mt-2 ml-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-num font-semibold">
                          <span
                            className="inline-flex items-center gap-1 text-[#92400E]"
                            title="Dinero en efectivo (fuera de la caja fuerte)"
                          >
                            <Banknote className="w-3.5 h-3.5 shrink-0" />
                            Efectivo: {Number(row.cashBalance ?? 0).toLocaleString('es-ES')} GZC
                          </span>
                          <span
                            className="inline-flex items-center gap-1 text-[#166534]"
                            title="Dinero protegido dentro de la caja fuerte"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            Caja fuerte: {Number(row.vaultBalance ?? 0).toLocaleString('es-ES')} GZC
                          </span>
                        </div>
                      )}

                      {isExpanded && bd && (
                        <div className="mt-3 ml-0 sm:ml-10 rounded-xl bg-[#FAF7F0] border border-[#E7E0D3] p-3.5 space-y-3 text-xs">
                          {bd.totalPerHour === 0 ? (
                            <div className="text-[#6B5B45]">
                              No tiene ingresos pasivos activos todavía.
                            </div>
                          ) : (
                            <>
                              {bd.properties.length > 0 && (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between font-bold text-[#241E1A]">
                                    <span>Propiedades ({bd.properties.length})</span>
                                    <span className="font-mono-num text-[#3F5A36]">
                                      +{bd.propertiesBasePerHour.toLocaleString('es-ES')} GZC/h
                                      {bd.propertiesBonusPct > 0 ? ` (+${bd.propertiesBonusPct}%)` : ''}
                                    </span>
                                  </div>
                                  <div className="space-y-1 pl-2 border-l-2 border-[#3F5A36]/25">
                                    {bd.properties.map((prop, i) => (
                                      <div
                                        key={`${prop.name}-${i}`}
                                        className="flex items-center justify-between gap-2 text-[#4F443A]"
                                      >
                                        <span className="truncate">
                                          {prop.name}{' '}
                                          <span className="text-[#8A7B68]">Nv.{prop.level}</span>
                                        </span>
                                        <span className="font-mono-num font-semibold shrink-0">
                                          +{prop.incomePerHour.toLocaleString('es-ES')}/h
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {bd.passiveItems.length > 0 && (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between font-bold text-[#241E1A]">
                                    <span>Objetos pasivos</span>
                                    <span className="font-mono-num text-[#B88414]">
                                      +{bd.passiveItemsBasePerHour.toLocaleString('es-ES')} GZC/h
                                    </span>
                                  </div>
                                  <div className="space-y-1 pl-2 border-l-2 border-[#B88414]/35">
                                    {bd.passiveItems.map((it, i) => (
                                      <div
                                        key={`${it.name}-${i}`}
                                        className="flex items-center justify-between gap-2 text-[#4F443A]"
                                      >
                                        <span className="truncate">
                                          {it.name}{' '}
                                          {it.qty > 1 && (
                                            <span className="text-[#8A7B68]">x{it.qty}</span>
                                          )}
                                        </span>
                                        <span className="font-mono-num font-semibold shrink-0">
                                          +{it.incomePerHour.toLocaleString('es-ES')}/h
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {bd.clanCosmetics.length > 0 && (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between font-bold text-[#241E1A]">
                                    <span>Cosméticos de clan</span>
                                    <span className="font-mono-num text-[#6D28D9]">
                                      +{bd.clanCosmeticsBasePerHour.toLocaleString('es-ES')} GZC/h
                                    </span>
                                  </div>
                                  <div className="space-y-1 pl-2 border-l-2 border-[#6D28D9]/30">
                                    {bd.clanCosmetics.map((cos, i) => (
                                      <div
                                        key={`${cos.name}-${i}`}
                                        className="flex items-center justify-between gap-2 text-[#4F443A]"
                                      >
                                        <span className="truncate">
                                          {cos.name}{' '}
                                          {cos.qty > 1 && (
                                            <span className="text-[#8A7B68]">x{cos.qty}</span>
                                          )}
                                        </span>
                                        <span className="font-mono-num font-semibold shrink-0">
                                          +{cos.incomePerHour.toLocaleString('es-ES')}/h
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {(bd.clanPassiveBasePerHour ?? 0) > 0 && (
                                <div className="flex items-center justify-between font-bold text-[#241E1A]">
                                  <span>Beneficio del clan</span>
                                  <span className="font-mono-num text-[#1E4E79]">
                                    +{(bd.clanPassiveBasePerHour ?? 0).toLocaleString('es-ES')} GZC/h
                                  </span>
                                </div>
                              )}

                              {(bd.churchBasePerHour > 0 || bd.churchRankBonusPerHour > 0) && (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between font-bold text-[#241E1A]">
                                    <span>
                                      Iglesias (Victoria · San Jorge)
                                      {bd.churchRank ? ` (#${bd.churchRank})` : ''}
                                    </span>
                                    <span className="font-mono-num text-[#9A631A]">
                                      +{(bd.churchBasePerHour + bd.churchRankBonusPerHour).toLocaleString('es-ES', {
                                        maximumFractionDigits: 2,
                                      })}{' '}
                                      GZC/h
                                    </span>
                                  </div>
                                  <div className="space-y-1 pl-2 border-l-2 border-[#9A631A]/35">
                                    <div className="flex items-center justify-between gap-2 text-[#4F443A]">
                                      <span>Devoción personal</span>
                                      <span className="font-mono-num font-semibold shrink-0">
                                        +{bd.churchBasePerHour.toLocaleString('es-ES', {
                                          maximumFractionDigits: 2,
                                        })}
                                        /h
                                      </span>
                                    </div>
                                    {bd.churchRankBonusPerHour > 0 && (
                                      <div className="flex items-center justify-between gap-2 text-[#4F443A]">
                                        <span>Bendición de rango</span>
                                        <span className="font-mono-num font-semibold shrink-0">
                                          +{bd.churchRankBonusPerHour.toLocaleString('es-ES')}/h
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              <div className="pt-2 border-t border-[#E7E0D3] flex items-center justify-between font-bold text-[#241E1A]">
                                <span>
                                  Total real
                                  {bd.eventBonusPct > 0
                                    ? ` (evento +${bd.eventBonusPct}% en pasivos)`
                                    : ''}
                                </span>
                                <span className="font-mono-num text-[#3F5A36]">
                                  +{bd.totalPerHour.toLocaleString('es-ES', {
                                    maximumFractionDigits: 2,
                                  })}{' '}
                                  GZC/h
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'amigos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Private rooms & online players */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#241E1A]">Partidas privadas</h3>
                <p className="text-xs text-[#6B5B45] mt-0.5">
                  Sala actual: <strong className="font-mono-num">{profile.roomCode}</strong>
                </p>
              </div>
              {roomMsg && (
                <div className="rounded-xl bg-[#EDF3EB] px-3 py-2 text-xs font-semibold text-[#2B4324]">
                  {roomMsg}
                </div>
              )}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="Nombre de tu grupo..."
                    className="flex-1 rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm"
                  />
                  <button
                    onClick={() => void handleCreateRoom()}
                    className="px-4 py-2 rounded-xl bg-[#3F5A36] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Crear
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Código (o global)"
                    className="flex-1 rounded-xl border border-[#DDD5C7] px-3 py-2 text-sm uppercase font-mono-num"
                  />
                  <button
                    onClick={() => void handleJoinRoom()}
                    className="px-4 py-2 rounded-xl bg-[#C2522C] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Entrar
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E7E0D3] p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#241E1A]">
                Jugadores conectados ({onlinePlayers.length})
              </h3>
              <div className="space-y-2">
                {onlinePlayers.length === 0 ? (
                  <p className="text-xs text-[#6B5B45]">Solo tú en este momento.</p>
                ) : (
                  onlinePlayers.map((op) => (
                    <div
                      key={op.uid}
                      className="flex items-center justify-between gap-2 text-sm py-1.5 border-b border-[#F0EAE0] last:border-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#241E1A] truncate">{op.nickname}</span>
                          <span
                            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              op.activity
                                ? 'bg-[#FEF3C7] text-[#92400E] border border-[#E7D4A3]'
                                : 'bg-[#EDF3EB] text-[#3F5A36]'
                            }`}
                          >
                            {op.activity || getWorldAreaActivityLabel(op.posX, op.posY)}
                          </span>
                        </div>
                        {op.clanSlug && (
                          <div
                            className="text-[11px] font-semibold truncate leading-tight mt-0.5"
                            style={{ color: op.clanColor ?? '#6B5B45' }}
                          >
                            {getClanDisplayName(op.clanSlug)}
                          </div>
                        )}
                      </div>
                      <span className="text-xs text-[#6B5B45] shrink-0">
                        Sala {op.roomCode}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Live chat */}
          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E7E0D3] flex flex-col h-[460px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F0EAE0] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#241E1A]">
                Plaza del chat · {profile.roomCode}
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chatMessages.length === 0 ? (
                <p className="text-center text-sm text-[#6B5B45] mt-8">
                  Nadie ha dicho nada todavía. ¡Lanza un saludo gazuleño!
                </p>
              ) : (
                chatMessages.map((m) => (
                  <div key={m.id} className="space-y-0.5">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div className="leading-tight">
                        <div className="font-bold text-[#241E1A]">{m.senderName}</div>
                        {m.clanSlug && (
                          <div
                            className="text-[10px] font-semibold mt-0.5"
                            style={{ color: m.clanColor ?? '#6B5B45' }}
                          >
                            {getClanDisplayName(m.clanSlug)}
                          </div>
                        )}
                      </div>
                      <span className="text-[#9E9181] font-mono-num shrink-0">
                        {new Date(m.createdAt).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-[#3F362E] bg-[#F7F3EB] rounded-xl px-3.5 py-2 w-fit max-w-full">
                      {m.body}
                    </p>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => void handleChatSubmit(e)}
              className="p-3 border-t border-[#F0EAE0] flex items-center gap-2"
            >
              <input
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Escribe un mensaje..."
                maxLength={240}
                className="flex-1 rounded-xl border border-[#DDD5C7] px-3.5 py-2.5 text-sm min-h-[44px]"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#C2522C] text-white hover:bg-[#A64220] transition min-h-[44px] flex items-center justify-center"
                aria-label="Enviar mensaje"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {section === 'movimientos' && (
        <div className="rounded-2xl bg-white border border-[#E7E0D3] overflow-hidden">
          {txs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B5B45]">Sin movimientos todavía.</div>
          ) : (
            <div className="divide-y divide-[#F0EAE0]">
              {txs.map((t) => (
                <div key={t.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#241E1A]">{t.description}</div>
                    <div className="text-xs text-[#6B5B45] font-mono-num">
                      Saldo tras operación: {t.balanceAfter.toLocaleString('es-ES')} GZC
                    </div>
                  </div>
                  <div
                    className={`font-mono-num text-sm font-bold whitespace-nowrap ${
                      t.amount >= 0 ? 'text-[#3F5A36]' : 'text-[#C2522C]'
                    }`}
                  >
                    {t.amount >= 0 ? '+' : ''}
                    {t.amount.toLocaleString('es-ES')} GZC
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
