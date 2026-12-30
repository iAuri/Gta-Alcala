import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Music } from 'lucide-react';
import {
  CAR_MODELS,
  CONCESIONARIO_SPOT,
  FAIRGROUND_SPOT,
  HIGHWAY_SPOT,
  HUNTING_CABIN_SPOT,
  LAKE_CENTER,
  MINE_SPOT,
  MUSIC_VENUE_SPOT,
  OCEAN_PIER_TIP,
  SOUTH_PINE_SPOT,
  SUPERMARKET_SPOT,
} from '../shared/constants.ts';
import {
  BACKDOOMS_ENTRANCE_SPOT,
  BACKDOOMS_ESCAPE_BONUS_GZC,
  BACKDOOMS_NAME,
  BACKDOOMS_NORMAL_CHEST_GZC,
} from '../shared/backdooms.ts';
import { PLATFORMER_LEVELS, PLATFORMER_PORTAL } from '../shared/platformer.ts';
import { countDungeonRelics, LOST_FOREST_ENTRANCE_SPOT } from '../shared/lostForest.ts';
import { authFetch } from '../lib/firebase.ts';
import { sfx } from '../lib/audio.ts';
import type { PlatformerLevelProgressInfo, PlayerCarInfo } from '../shared/types.ts';

interface ActivitiesMenuPanelProps {
  open: boolean;
  cars: PlayerCarInfo[];
  platformerProgress: PlatformerLevelProgressInfo[];
  onFocusCoords: (x: number, y: number) => void;
}

interface CapProgress {
  earned: number;
  cap: number;
  extraNote?: string;
}

interface LiveActivityCaps {
  fishing?: CapProgress;
  hunting?: CapProgress;
  fairground?: CapProgress;
  highway?: CapProgress;
  mine?: CapProgress;
  sea?: CapProgress;
  submarine?: CapProgress;
  supermarket?: CapProgress;
  pineTemple?: CapProgress;
  rhythm?: CapProgress;
  lostForest?: CapProgress;
  backdooms?: CapProgress;
}

interface ActivityEntry {
  key: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  current?: number;
  target?: number;
  unit?: 'GZC' | 'niveles' | 'coches' | 'pasos';
  extraNote?: string;
  requiresCar?: boolean;
}

export const ActivitiesMenuPanel: React.FC<ActivitiesMenuPanelProps> = ({
  open,
  cars,
  platformerProgress,
  onFocusCoords,
}) => {
  const [caps, setCaps] = useState<LiveActivityCaps>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);

    const fetchJson = async (url: string) => {
      const res = await authFetch(url);
      if (!res.ok) return null;
      return res.json();
    };

    void Promise.allSettled([
      fetchJson('/api/fishing/sell-status'),
      fetchJson('/api/hunting/sell-status'),
      fetchJson('/api/fairground/status'),
      fetchJson('/api/highway/leaderboard'),
      fetchJson('/api/mine/state'),
      fetchJson('/api/sea/state'),
      fetchJson('/api/submarine/state'),
      fetchJson('/api/supermarket/state'),
      fetchJson('/api/pine-temple/state'),
      fetchJson('/api/rhythm/status'),
      fetchJson('/api/lost-forest/state'),
      fetchJson('/api/backdooms/state'),
    ]).then(([fish, hunt, fair, hwy, mine, sea, sub, market, temple, rhythm, forest, backdooms]) => {
      if (cancelled) return;
      const next: LiveActivityCaps = {};

      if (fish.status === 'fulfilled' && fish.value) {
        const inv = Number(fish.value.inventoryValue ?? 0);
        next.fishing = {
          earned: Number(fish.value.earnedToday ?? 0),
          cap: Number(fish.value.dailyCap ?? 0),
          extraNote: inv > 0 ? `+${inv.toLocaleString('es-ES')} en cesta` : undefined,
        };
      }
      if (hunt.status === 'fulfilled' && hunt.value) {
        const inv = Number(hunt.value.inventoryValue ?? 0);
        next.hunting = {
          earned: Number(hunt.value.earnedToday ?? 0),
          cap: Number(hunt.value.dailyCap ?? 0),
          extraNote: inv > 0 ? `+${inv.toLocaleString('es-ES')} en bolsa` : undefined,
        };
      }
      if (fair.status === 'fulfilled' && fair.value) {
        next.fairground = {
          earned: Number(fair.value.earnedToday ?? 0),
          cap: Number(fair.value.dailyCap ?? 0),
        };
      }
      if (hwy.status === 'fulfilled' && hwy.value) {
        next.highway = {
          earned: Number(hwy.value.earnedToday ?? 0),
          cap: Number(hwy.value.dailyCap ?? 0),
        };
      }
      if (mine.status === 'fulfilled' && mine.value) {
        const inv = Number(mine.value.inventoryValue ?? 0);
        next.mine = {
          earned: Number(mine.value.soldToday ?? 0),
          cap: Number(mine.value.dailyCap ?? 0),
          extraNote: inv > 0 ? `+${inv.toLocaleString('es-ES')} sin vender` : undefined,
        };
      }
      if (sea.status === 'fulfilled' && sea.value) {
        next.sea = {
          earned: Number(sea.value.earnedToday ?? 0),
          cap: Number(sea.value.dailyCap ?? 0),
        };
      }
      if (sub.status === 'fulfilled' && sub.value) {
        next.submarine = {
          earned: Number(sub.value.earnedToday ?? 0),
          cap: Number(sub.value.dailyCap ?? 0),
        };
      }
      if (market.status === 'fulfilled' && market.value) {
        next.supermarket = {
          earned: Number(market.value.earnedToday ?? 0),
          cap: Number(market.value.dailyCap ?? 0),
        };
      }
      if (temple.status === 'fulfilled' && temple.value) {
        const bestDist = Number(temple.value.bestDistanceM ?? 0);
        next.pineTemple = {
          earned: Number(temple.value.earnedToday ?? 0),
          cap: Number(temple.value.dailyCap ?? 0),
          extraNote: bestDist > 0 ? `Récord: ${bestDist.toLocaleString('es-ES')} m` : undefined,
        };
      }
      if (rhythm.status === 'fulfilled' && rhythm.value) {
        const cap = Number(rhythm.value.rewardGzc ?? 3000);
        const claimed = Boolean(rhythm.value.claimedToday);
        const earned = claimed ? Number(rhythm.value.claimedAmount ?? cap) : 0;
        const trackTitle =
          typeof rhythm.value.dailyTrackTitle === 'string' && rhythm.value.dailyTrackTitle.trim()
            ? rhythm.value.dailyTrackTitle.trim()
            : '';
        next.rhythm = {
          earned,
          cap,
          extraNote: trackTitle ? `Hoy: ${trackTitle}` : undefined,
        };
      }
      if (forest.status === 'fulfilled' && forest.value?.forestState) {
        const fs = forest.value.forestState as {
          inventory?: Record<string, number>;
          altarUnlocked?: boolean;
          weeklyCompletedAt?: string | null;
        };
        const seals = countDungeonRelics(fs.inventory ?? {});
        const completed = Boolean(fs.weeklyCompletedAt);
        const steps = completed ? 5 : Math.min(3, seals) + (fs.altarUnlocked ? 1 : 0);
        next.lostForest = {
          earned: steps,
          cap: 5,
          extraNote: `${seals}/3 sellos · Reinicio semanal`,
        };
      }
      if (backdooms.status === 'fulfilled' && backdooms.value) {
        const openedCount = Array.isArray(backdooms.value.openedChestIds)
          ? backdooms.value.openedChestIds.length
          : 0;
        const totalChests = Number(backdooms.value.totalChests ?? 19);
        const normalChestGzc = Number(backdooms.value.normalChestGzc ?? BACKDOOMS_NORMAL_CHEST_GZC);
        const escapeBonusGzc = Number(backdooms.value.escapeBonusGzc ?? BACKDOOMS_ESCAPE_BONUS_GZC);
        const escapedToday = Boolean(backdooms.value.escapedToday);
        const hasKey = Boolean(backdooms.value.hasKey);
        const dailyCap = totalChests * normalChestGzc + escapeBonusGzc;
        next.backdooms = {
          earned: Number(backdooms.value.earnedToday ?? 0),
          cap: dailyCap,
          extraNote: `${openedCount}/${totalChests} cofres${escapedToday ? ' · Escape hecho' : hasKey ? ' · Llave encontrada' : ''}`,
        };
      }

      setCaps(next);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const entries = useMemo<ActivityEntry[]>(() => {
    const completedWorlds = platformerProgress.filter((p) => p.completed).length;
    const totalWorlds = PLATFORMER_LEVELS.length;
    const ownedUniqueCars = new Set(cars.map((c) => c.modelSlug)).size;
    const totalCars = CAR_MODELS.length;

    const list: ActivityEntry[] = [
      {
        key: 'pasos-al-ritmo',
        name: 'Pasos al Ritmo',
        subtitle: 'La Granja · Sala Musical',
        x: MUSIC_VENUE_SPOT.x,
        y: MUSIC_VENUE_SPOT.y,
        current: caps.rhythm?.earned,
        target: caps.rhythm?.cap,
        unit: 'GZC',
        extraNote: caps.rhythm?.extraNote,
      },
      {
        key: 'caza',
        name: 'Cazar en el bosque',
        subtitle: 'Pinar / Cabaña',
        x: HUNTING_CABIN_SPOT.x,
        y: HUNTING_CABIN_SPOT.y,
        current: caps.hunting?.earned,
        target: caps.hunting?.cap,
        unit: 'GZC',
        extraNote: caps.hunting?.extraNote,
      },
      {
        key: 'pesca',
        name: 'Pesca',
        subtitle: 'Lago',
        x: LAKE_CENTER.x,
        y: LAKE_CENTER.y,
        current: caps.fishing?.earned,
        target: caps.fishing?.cap,
        unit: 'GZC',
        extraNote: caps.fishing?.extraNote,
      },
      {
        key: 'mina',
        name: 'Mina de la Sierra',
        subtitle: 'Cueva 3D',
        x: MINE_SPOT.x,
        y: MINE_SPOT.y + 20,
        current: caps.mine?.earned,
        target: caps.mine?.cap,
        unit: 'GZC',
        extraNote: caps.mine?.extraNote,
      },
      {
        key: 'submarino',
        name: 'Submarino Abisal',
        subtitle: 'Puerto · Arpón 3D',
        x: OCEAN_PIER_TIP.x,
        y: OCEAN_PIER_TIP.y,
        current: caps.submarine?.earned,
        target: caps.submarine?.cap,
        unit: 'GZC',
      },
      {
        key: 'sendero-pinar',
        name: 'El Sendero del Ídolo',
        subtitle: 'Gran Pinar · Ruinas 3D',
        x: SOUTH_PINE_SPOT.x,
        y: SOUTH_PINE_SPOT.y,
        current: caps.pineTemple?.earned,
        target: caps.pineTemple?.cap,
        unit: 'GZC',
        extraNote: caps.pineTemple?.extraNote,
      },
      {
        key: 'autovia',
        name: 'Carrera Online',
        subtitle: 'Solo / Multi · Coche propio',
        x: HIGHWAY_SPOT.x,
        y: HIGHWAY_SPOT.y,
        current: caps.highway?.earned,
        target: caps.highway?.cap,
        unit: 'GZC',
        requiresCar: cars.length === 0,
      },
      {
        key: 'supermercado',
        name: 'Supermercado Mercadona',
        subtitle: 'El Prado · Caja 1 3D',
        x: SUPERMARKET_SPOT.x,
        y: SUPERMARKET_SPOT.y,
        current: caps.supermarket?.earned,
        target: caps.supermarket?.cap,
        unit: 'GZC',
      },
      {
        key: 'surf-barcos',
        name: 'Surf y Barcos 3D',
        subtitle: 'Playa y Muelle',
        x: OCEAN_PIER_TIP.x,
        y: OCEAN_PIER_TIP.y,
        current: caps.sea?.earned,
        target: caps.sea?.cap,
        unit: 'GZC',
        extraNote: 'Límite según tu barco/tabla',
      },
      {
        key: 'atracciones',
        name: 'Atracciones',
        subtitle: 'Parque',
        x: FAIRGROUND_SPOT.x,
        y: FAIRGROUND_SPOT.y,
        current: caps.fairground?.earned,
        target: caps.fairground?.cap,
        unit: 'GZC',
      },
      {
        key: 'backdooms',
        name: BACKDOOMS_NAME,
        subtitle: 'Playa Sur · Terror 3D',
        x: BACKDOOMS_ENTRANCE_SPOT.x,
        y: BACKDOOMS_ENTRANCE_SPOT.y,
        current: caps.backdooms?.earned,
        target: caps.backdooms?.cap,
        unit: 'GZC',
        extraNote: caps.backdooms?.extraNote,
      },
      {
        key: 'bosque-perdido',
        name: 'El Bosque Perdido 3D',
        subtitle: 'Jerez Norte · Aventura',
        x: LOST_FOREST_ENTRANCE_SPOT.x,
        y: LOST_FOREST_ENTRANCE_SPOT.y,
        current: caps.lostForest?.earned,
        target: caps.lostForest?.cap,
        unit: 'pasos',
        extraNote: caps.lostForest?.extraNote ?? 'Rodea Área Sur por el oeste ↑',
      },
      {
        key: 'mundos',
        name: 'Mundos',
        subtitle: 'Mundo Saltarín',
        x: PLATFORMER_PORTAL.x,
        y: PLATFORMER_PORTAL.y,
        current: completedWorlds,
        target: totalWorlds,
        unit: 'niveles',
      },
      {
        key: 'concesionario',
        name: 'Concesionario',
        subtitle: 'Coches de lujo',
        x: CONCESIONARIO_SPOT.x,
        y: CONCESIONARIO_SPOT.y,
        current: ownedUniqueCars,
        target: totalCars,
        unit: 'coches',
      },
    ];
    return list.sort((a, b) => {
      // "Pasos al Ritmo" always stays first even if new activities are added later.
      if (a.key === 'pasos-al-ritmo') return -1;
      if (b.key === 'pasos-al-ritmo') return 1;
      return 0;
    });
  }, [caps, cars, platformerProgress]);

  if (!open) return null;

  return (
    <div className="mt-1.5 pl-1 space-y-1.5">
      {entries.map((act) => {
        const hasNumbers =
          typeof act.current === 'number' && typeof act.target === 'number' && act.target > 0;
        const pct = hasNumbers
          ? Math.min(100, Math.round((act.current! / act.target!) * 100))
          : 0;
        const remaining = hasNumbers ? Math.max(0, act.target! - act.current!) : 0;
        const done = hasNumbers && remaining <= 0;

        let statusText = loading ? 'Cargando progreso…' : 'Sin datos';
        if (act.requiresCar && !done) {
          statusText = 'Compra un coche para jugar';
        } else if (hasNumbers) {
          if (done) {
            statusText = `Completado · 100% (${act.target!.toLocaleString('es-ES')} ${act.unit})`;
          } else {
            const faltanWord = remaining === 1 && act.unit === 'niveles'
              ? 'Falta 1 nivel'
              : remaining === 1 && act.unit === 'coches'
                ? 'Falta 1 coche'
                : remaining === 1 && act.unit === 'pasos'
                  ? 'Falta 1 paso'
                  : `Faltan ${remaining.toLocaleString('es-ES')} ${act.unit}`;
            statusText = `${pct}% · ${faltanWord}`;
          }
        }

        return (
          <button
            key={act.key}
            type="button"
            onClick={() => {
              sfx.tap();
              onFocusCoords(act.x, act.y);
            }}
            className={`w-full text-left px-2.5 py-2 rounded-xl border transition space-y-1 ${
              done
                ? 'bg-emerald-50/90 border-emerald-200 hover:bg-emerald-100/80'
                : 'bg-[#FAF8F4] border-[#ECE5D8] hover:bg-[#F3EDE1]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#241E1A] flex items-center gap-1 min-w-0">
                {done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : act.key === 'pasos-al-ritmo' ? (
                  <Music className="w-3.5 h-3.5 text-[#C2522C] shrink-0" />
                ) : null}
                <span className="truncate">{act.name}</span>
              </span>
              <span className="text-[10px] text-[#8C7B6B] font-medium shrink-0">
                {act.subtitle}
              </span>
            </div>

            {hasNumbers && (
              <div className="h-1.5 rounded-full bg-[#E6DED0] overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    done ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-[#C2522C]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-1 text-[10px] leading-tight">
              <span
                className={`font-semibold ${
                  done
                    ? 'text-emerald-700'
                    : act.requiresCar
                      ? 'text-amber-700'
                      : 'text-[#5C5147]'
                }`}
              >
                {statusText}
              </span>
              {act.extraNote && !done && (
                <span className="text-[9px] text-[#8C7B6B] font-medium truncate">
                  {act.extraNote}
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};
