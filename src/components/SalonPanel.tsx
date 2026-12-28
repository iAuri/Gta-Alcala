import React, { useEffect, useState } from 'react';
import { ChevronDown, Coins, Dices, History, Music, Sparkles, Ticket, Trophy } from 'lucide-react';
import { GAME_ASSETS } from '../lib/assets.ts';
import { authFetch } from '../lib/firebase.ts';
import { RhythmBeatModal } from './RhythmBeatModal.tsx';
import type {
  GameConfig,
  GameHistoryEntry,
  PredictionInfo,
  WalletInfo,
} from '../shared/types.ts';

type GameType = 'ruleta' | 'moneda' | 'tombola' | 'dados' | 'galgos' | 'rasca' | 'poquer';

interface Props {
  wallet: WalletInfo;
  gameConfig: GameConfig;
  onResult: (
    gameType: GameType,
    betAmount: number,
    choice: string,
  ) => Promise<{ resultText: string; payout: number; won: boolean; multiplierPct: number } | null>;
  onRefreshState: () => void;
}

const GAME_META: { id: GameType; label: string; odds: string; maxMult: string }[] = [
  { id: 'ruleta', label: 'Ruleta Gazuleña', odds: 'Rojo/Negro 48,6% · Cero siempre activo', maxMult: '18x' },
  { id: 'moneda', label: 'Moneda del Pueblo', odds: 'Cara o Cruz · 50% (paga 1,8x)', maxMult: '1,8x' },
  { id: 'tombola', label: 'Tómbola de la Plaza', odds: 'Alto riesgo · 62% sin premio · 0,1% legendario', maxMult: '50x' },
  { id: 'dados', label: 'Dados del Castillo', odds: 'Mayor suma (empate banca) · 7 o Dobles', maxMult: '5x' },
  { id: 'galgos', label: 'Carrera de Galgos', odds: '5 galgos ficticios con cuota visible', maxMult: '7,5x' },
  { id: 'rasca', label: 'Rasca de la Coracha', odds: 'Alto riesgo · 62% sin premio · 0,8% Castillo', maxMult: '15x' },
  { id: 'poquer', label: 'Póquer Gazuleño', odds: 'Mano de 5 cartas (J+ cobra)', maxMult: '20x' },
];

const GALGOS = [
  { id: '1', name: 'Relámpago', prob: '30%', mult: '2,6x' },
  { id: '2', name: 'Levante', prob: '25%', mult: '3,2x' },
  { id: '3', name: 'Aceituna', prob: '20%', mult: '4,0x' },
  { id: '4', name: 'Gazulillo', prob: '15%', mult: '5,2x' },
  { id: '5', name: 'Alcornoque', prob: '10%', mult: '7,5x' },
];

export const SalonPanel: React.FC<Props> = ({
  wallet,
  gameConfig,
  onResult,
  onRefreshState,
}) => {
  const [section, setSection] = useState<'juegos' | 'predicciones' | 'historial'>('juegos');
  const [activeGame, setActiveGame] = useState<GameType>('ruleta');
  const [mobileOpenGame, setMobileOpenGame] = useState<GameType | null>(null);
  const [rhythmOpen, setRhythmOpen] = useState(false);
  const [betInput, setBetInput] = useState<string>('100');
  const [choice, setChoice] = useState<string>('rojo');
  const [playing, setPlaying] = useState(false);
  const totalFunds = Math.max(0, Number(wallet.balance ?? 0) + Number(wallet.vaultBalance ?? 0));
  const betAmount = Math.max(0, Math.floor(Number(betInput.replace(/[^0-9]/g, '')) || 0));
  const [lastOutcome, setLastOutcome] = useState<{
    resultText: string;
    payout: number;
    won: boolean;
    multiplierPct: number;
  } | null>(null);

  const [history, setHistory] = useState<GameHistoryEntry[]>([]);
  const [predictions, setPredictions] = useState<PredictionInfo[]>([]);
  const [predError, setPredError] = useState<string | null>(null);
  const [predBusy, setPredBusy] = useState<number | null>(null);

  const loadHistory = async () => {
    try {
      const res = await authFetch('/api/salon/history');
      if (res.ok) {
        const data = (await res.json()) as { history: GameHistoryEntry[] };
        setHistory(data.history);
      }
    } catch {
      // ignore
    }
  };

  const loadPredictions = async () => {
    try {
      const res = await authFetch('/api/salon/predictions');
      if (res.ok) {
        const data = (await res.json()) as { predictions: PredictionInfo[] };
        setPredictions(data.predictions);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (section === 'historial') void loadHistory();
    if (section === 'predicciones') void loadPredictions();
  }, [section]);

  const selectGame = (id: GameType) => {
    setMobileOpenGame((prev) => (prev === id ? null : id));
    setActiveGame(id);
    setLastOutcome(null);
    if (id === 'ruleta') setChoice('rojo');
    else if (id === 'moneda') setChoice('cara');
    else if (id === 'dados') setChoice('banca');
    else if (id === 'galgos') setChoice('1');
    else setChoice('jugar');
  };

  const handlePlay = async () => {
    if (playing || betAmount < 1) return;
    setPlaying(true);
    const out = await onResult(activeGame, betAmount, choice);
    if (out) {
      setLastOutcome(out);
      void loadHistory();
    }
    setPlaying(false);
  };

  const handleBetPrediction = async (predId: number, option: string) => {
    if (betAmount < 1) {
      setPredError('Introduce una cantidad mínima de 1 GZC para apostar.');
      return;
    }
    setPredBusy(predId);
    setPredError(null);
    try {
      const res = await authFetch(`/api/salon/predictions/${predId}/bet`, {
        method: 'POST',
        body: JSON.stringify({ option, amount: betAmount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPredError(data.error ?? 'No se pudo registrar la predicción.');
      } else {
        await loadPredictions();
        onRefreshState();
      }
    } catch {
      setPredError('Error de conexión.');
    } finally {
      setPredBusy(null);
    }
  };

  const meta = GAME_META.find((g) => g.id === activeGame)!;

  return (
    <div className="space-y-5">
      {/* Header banner */}
      <div className="relative rounded-2xl overflow-hidden h-44 bg-[#241E1A]">
        <img
          src={GAME_ASSETS.salon}
          alt="Salón de Juegos de Alcalá"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
        <div className="absolute bottom-4 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-white">
          <div>
            <div className="text-xs text-amber-200 font-medium">
              Solo GazulCoins ficticios · Resultados calculados en servidor
            </div>
            <h2 className="font-display text-2xl font-bold">El Salón de Juegos de Alcalá</h2>
          </div>
          <div className="font-mono-num text-sm bg-black/45 px-3 py-1.5 rounded-lg">
            Apuesta libre: desde 1 GZC hasta tu saldo ({totalFunds.toLocaleString('es-ES')} GZC)
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-[#EDE6D8] rounded-xl w-fit">
          <button
            onClick={() => setSection('juegos')}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap ${
              section === 'juegos' ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
            }`}
          >
            <Dices className="w-4 h-4" />
            <span>Minijuegos</span>
          </button>
          <button
            onClick={() => setSection('predicciones')}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap ${
              section === 'predicciones' ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Predicciones</span>
          </button>
          <button
            onClick={() => setSection('historial')}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition whitespace-nowrap ${
              section === 'historial' ? 'bg-white text-[#241E1A] shadow-xs' : 'text-[#6B5B45]'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Historial</span>
          </button>
        </div>

        <button
          type="button"
          disabled
          aria-disabled="true"
          title="Próximamente"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-200 border border-slate-300 text-slate-500 text-sm font-bold cursor-not-allowed opacity-85 whitespace-nowrap"
        >
          <Music className="w-4 h-4 shrink-0" />
          <span>Pasos al Ritmo</span>
          <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-slate-300/80 text-slate-600">
            Próximamente
          </span>
        </button>
      </div>

      {section === 'juegos' && (() => {
        const renderGameTable = (compact = false) => (
          <div className={compact ? 'p-4 space-y-4 bg-white border-t border-[#E7E0D3]' : 'rounded-2xl bg-white border border-[#E7E0D3] p-6 space-y-5'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {!compact && (
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#241E1A]">{meta.label}</h3>
                  <div className="text-xs text-[#6B5B45] mt-0.5">{meta.odds}</div>
                </div>
              )}
              <div className="font-mono-num text-xs sm:text-sm font-bold text-[#3F5A36]">
                Saldo: {totalFunds.toLocaleString('es-ES')} GZC
              </div>
            </div>

            {/* Bet selector (free input: type any exact amount like 3580 without snapping) */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#5C4F42] block">
                Cantidad a apostar (GZC ficticios)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {[50, 100, 250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setBetInput(String(amt))}
                    className={`px-3.5 py-2 rounded-lg text-xs font-mono-num font-bold transition min-h-[40px] ${
                      betAmount === amt
                        ? 'bg-[#C2522C] text-white'
                        : 'bg-[#F7F3EB] text-[#241E1A] hover:bg-[#EDE6D8]'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
                {totalFunds > 0 && (
                  <button
                    type="button"
                    onClick={() => setBetInput(String(totalFunds))}
                    className={`px-3.5 py-2 rounded-lg text-xs font-mono-num font-bold transition min-h-[40px] ${
                      betAmount === totalFunds
                        ? 'bg-[#3F5A36] text-white'
                        : 'bg-[#F7F3EB] text-[#3F5A36] hover:bg-[#EDE6D8]'
                    }`}
                  >
                    Todo
                  </button>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={betInput}
                  placeholder="Ej: 3580"
                  onChange={(e) => setBetInput(e.target.value.replace(/[^0-9]/g, ''))}
                  className="w-32 rounded-lg border border-[#DDD5C7] bg-white px-3 py-2 text-sm font-mono-num font-semibold text-[#241E1A] focus:outline-none focus:border-[#C2522C]"
                />
              </div>
            </div>

            {/* Game specific choices */}
            {activeGame === 'ruleta' && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#5C4F42]">Elige tu apuesta</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { id: 'rojo', label: 'Rojo (2x)' },
                    { id: 'negro', label: 'Negro (2x)' },
                    { id: 'par', label: 'Par (2x)' },
                    { id: 'impar', label: 'Impar (2x)' },
                    { id: 'verde', label: 'Cero (18x)' },
                  ].map((o) => (
                    <button
                      key={o.id}
                      onClick={() => setChoice(o.id)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition min-h-[44px] ${
                        choice === o.id
                          ? 'bg-[#241E1A] text-white border-[#241E1A]'
                          : 'bg-[#F7F3EB] text-[#241E1A] border-[#E7E0D3]'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeGame === 'moneda' && (
              <div className="grid grid-cols-2 gap-3">
                {['cara', 'cruz'].map((side) => (
                  <button
                    key={side}
                    onClick={() => setChoice(side)}
                    className={`py-4 rounded-xl text-sm font-bold border uppercase tracking-wide transition ${
                      choice === side
                        ? 'bg-[#B88414] text-white border-[#B88414]'
                        : 'bg-[#F7F3EB] text-[#241E1A] border-[#E7E0D3]'
                    }`}
                  >
                    {side} (1,8x)
                  </button>
                ))}
              </div>
            )}

            {activeGame === 'dados' && (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'banca', label: 'Vs Banca (2x · empate banca)' },
                  { id: 'siete', label: 'Sacar 7 (4,5x)' },
                  { id: 'dobles', label: 'Dobles (5x)' },
                ].map((o) => (
                  <button
                    key={o.id}
                    onClick={() => setChoice(o.id)}
                    className={`py-3 rounded-xl text-xs font-semibold border transition min-h-[44px] ${
                      choice === o.id
                        ? 'bg-[#241E1A] text-white border-[#241E1A]'
                        : 'bg-[#F7F3EB] text-[#241E1A] border-[#E7E0D3]'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            )}

            {activeGame === 'galgos' && (
              <div className="space-y-2">
                {GALGOS.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setChoice(g.id)}
                    className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm transition min-h-[44px] ${
                      choice === g.id
                        ? 'bg-[#3F5A36] text-white border-[#3F5A36]'
                        : 'bg-[#F7F3EB] text-[#241E1A] border-[#E7E0D3]'
                    }`}
                  >
                    <span className="font-semibold">
                      #{g.id} {g.name}
                    </span>
                    <span className="font-mono-num text-xs">
                      Prob. {g.prob} · Premio {g.mult}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {(activeGame === 'tombola' || activeGame === 'rasca' || activeGame === 'poquer') && (
              <div className="rounded-xl bg-[#F7F3EB] p-4 text-sm text-[#4F443A] flex items-center gap-3">
                {activeGame === 'tombola' ? (
                  <Ticket className="w-5 h-5 text-[#C2522C] shrink-0" />
                ) : activeGame === 'rasca' ? (
                  <Sparkles className="w-5 h-5 text-[#B88414] shrink-0" />
                ) : (
                  <Coins className="w-5 h-5 text-[#3F5A36] shrink-0" />
                )}
                <span>
                  {activeGame === 'tombola'
                    ? 'Alto riesgo: 62% pierdes todo. Premios posibles: 0,5x, 1x, 2x, 5x, 10x, 25x y Legendario 50x (0,1%).'
                    : activeGame === 'rasca'
                      ? 'Alto riesgo (62% sin premio). Tres iguales cobran: 🌿 1x · 🍊 1,5x · 🪙 2,5x · 👑 5x · 🏰 15x (0,8%).'
                      : 'Recibes 5 cartas al instante. Pareja alta (J+) paga 1,2x hasta Escalera de color 20x.'}
                </span>
              </div>
            )}

            {/* Play button */}
            <button
              onClick={() => void handlePlay()}
              disabled={playing || betAmount < 1 || totalFunds < betAmount}
              className="w-full py-3.5 rounded-xl bg-[#C2522C] text-white text-base font-bold hover:bg-[#A64220] disabled:bg-[#DDD5C7] disabled:text-[#6B5B45] transition min-h-[48px]"
            >
              {playing
                ? 'Calculando en servidor…'
                : betAmount < 1
                  ? 'Introduce una cantidad para apostar'
                  : totalFunds < betAmount
                    ? `Saldo insuficiente (tienes ${totalFunds.toLocaleString('es-ES')} GZC)`
                    : `Apostar ${betAmount.toLocaleString('es-ES')} GZC`}
            </button>

            {lastOutcome && (
              <div
                className={`rounded-xl p-4 border text-center space-y-1 ${
                  lastOutcome.won
                    ? 'bg-[#EDF3EB] border-[#3F5A36]/40 text-[#23361D]'
                    : 'bg-[#FBECE8] border-[#C2522C]/35 text-[#6F2510]'
                }`}
              >
                <div className="font-display text-xl font-bold">
                  {lastOutcome.won
                    ? `¡Premio de ${lastOutcome.payout.toLocaleString('es-ES')} GZC!`
                    : lastOutcome.payout > 0
                      ? `Recuperas ${lastOutcome.payout.toLocaleString('es-ES')} GZC (${lastOutcome.multiplierPct / 100}x)`
                      : 'No hubo suerte esta vez'}
                </div>
                <div className="text-sm font-medium">{lastOutcome.resultText}</div>
              </div>
            )}
          </div>
        );

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Game selector (accordion inline right underneath on mobile/tablet) */}
            <div className="lg:col-span-4 space-y-2.5">
              {GAME_META.map((g) => {
                const isActive = activeGame === g.id;
                const isMobileExpanded = mobileOpenGame === g.id;
                return (
                  <div
                    key={g.id}
                    className={`rounded-xl border overflow-hidden transition ${
                      isActive || isMobileExpanded
                        ? 'border-[#241E1A]'
                        : 'border-[#E7E0D3] hover:border-[#C2522C]/50'
                    }`}
                  >
                    <button
                      onClick={() => selectGame(g.id)}
                      className={`w-full text-left p-3.5 transition ${
                        isActive
                          ? 'bg-[#241E1A] text-white'
                          : 'bg-white text-[#241E1A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm">{g.label}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono-num text-xs font-bold ${
                              isActive ? 'text-amber-300' : 'text-[#C2522C]'
                            }`}
                          >
                            hasta {g.maxMult}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 lg:hidden transition-transform ${
                              isMobileExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </div>
                      <div
                        className={`text-xs mt-1 ${
                          isActive ? 'text-white/75' : 'text-[#6B5B45]'
                        }`}
                      >
                        {g.odds}
                      </div>
                    </button>

                    {/* Mobile/tablet inline dropdown directly below clicked game */}
                    {isMobileExpanded && (
                      <div className="lg:hidden">{renderGameTable(true)}</div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop side-by-side active table */}
            <div className="hidden lg:block lg:col-span-8">{renderGameTable(false)}</div>
          </div>
        );
      })()}

      {section === 'predicciones' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white border border-[#E7E0D3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#5C4F42]">
                Cantidad a apostar en predicciones
              </div>
              <div className="text-[11px] text-[#6B5B45] font-mono-num">
                Saldo: {totalFunds.toLocaleString('es-ES')} GZC
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[50, 100, 250, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBetInput(String(amt))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold transition ${
                    betAmount === amt
                      ? 'bg-[#C2522C] text-white'
                      : 'bg-[#F7F3EB] text-[#241E1A] hover:bg-[#EDE6D8]'
                  }`}
                >
                  {amt}
                </button>
              ))}
              {totalFunds > 0 && (
                <button
                  type="button"
                  onClick={() => setBetInput(String(totalFunds))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono-num font-bold transition ${
                    betAmount === totalFunds
                      ? 'bg-[#3F5A36] text-white'
                      : 'bg-[#F7F3EB] text-[#3F5A36] hover:bg-[#EDE6D8]'
                  }`}
                >
                  Todo
                </button>
              )}
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={betInput}
                placeholder="Ej: 3580"
                onChange={(e) => setBetInput(e.target.value.replace(/[^0-9]/g, ''))}
                className="w-32 rounded-lg border border-[#DDD5C7] bg-white px-3 py-1.5 text-sm font-mono-num font-semibold text-[#241E1A] focus:outline-none focus:border-[#C2522C]"
              />
            </div>
          </div>

          {predError && (
            <div className="rounded-xl bg-[#FBECE8] text-[#7B2812] px-4 py-3 text-sm font-medium">
              {predError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {predictions.map((p) => (
              <div key={p.id} className="rounded-2xl bg-white border border-[#E7E0D3] p-5 space-y-3">
                <div>
                  <div className="text-xs text-[#6B5B45] font-mono-num">
                    Cuota {p.multiplierPct / 100}x · Estado: {p.status === 'open' ? 'Abierta' : 'Resuelta'}
                  </div>
                  <h4 className="font-display text-lg font-bold text-[#241E1A] mt-0.5">{p.title}</h4>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {p.options.map((opt) => (
                    <button
                      key={opt}
                      disabled={p.status !== 'open' || predBusy === p.id}
                      onClick={() => void handleBetPrediction(p.id, opt)}
                      className="px-3 py-2.5 rounded-xl border border-[#DDD5C7] bg-[#F7F3EB] hover:bg-[#EDE6D8] text-xs font-semibold text-[#241E1A] transition min-h-[42px]"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {p.myBets.length > 0 && (
                  <div className="text-xs text-[#3F5A36] font-medium pt-2 border-t border-[#F0EAE0]">
                    Tus predicciones:{' '}
                    {p.myBets.map((b) => `${b.option} (${b.amount} GZC)`).join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'historial' && (
        <div className="rounded-2xl bg-white border border-[#E7E0D3] overflow-hidden">
          {history.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B5B45]">
              Aún no has jugado ninguna partida en el Salón de Juegos.
            </div>
          ) : (
            <div className="divide-y divide-[#F0EAE0]">
              {history.map((h) => (
                <div key={h.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#241E1A] capitalize">
                      {h.gameType} · {h.resultText}
                    </div>
                    <div className="text-xs text-[#6B5B45]">
                      Apuesta: {h.betAmount.toLocaleString('es-ES')} GZC · Elección: {h.choice}
                    </div>
                  </div>
                  <div
                    className={`font-mono-num text-sm font-bold whitespace-nowrap ${
                      h.payout > h.betAmount
                        ? 'text-[#3F5A36]'
                        : h.payout === h.betAmount
                          ? 'text-[#B88414]'
                          : 'text-[#C2522C]'
                    }`}
                  >
                    {h.payout > 0 ? `+${h.payout.toLocaleString('es-ES')}` : `-${h.betAmount.toLocaleString('es-ES')}`} GZC
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {rhythmOpen && <RhythmBeatModal onClose={() => setRhythmOpen(false)} />}
    </div>
  );
};
