import React, { useMemo, useState } from 'react';
import { Car, Check, Coins, Gauge, Sparkles, TrendingUp, X } from 'lucide-react';
import { CAR_MODELS, getCarHighwayBonus } from '../shared/constants.ts';
import type { PlayerCarInfo } from '../shared/types.ts';
import { sfx } from '../lib/audio.ts';
import { CarIllustration } from './CarIllustration.tsx';
import { CarShowroom3D } from './CarShowroom3D.tsx';

interface DealershipModalProps {
  open: boolean;
  balance: number;
  ownedCars: PlayerCarInfo[];
  busyKey: string | null;
  onBuyCar: (modelSlug: string) => Promise<void>;
  onSelectCar: (carId: number) => Promise<void>;
  onSpawnCar: (car: PlayerCarInfo) => void;
  onClose: () => void;
}

export const DealershipModal: React.FC<DealershipModalProps> = ({
  open,
  balance,
  ownedCars,
  busyKey,
  onBuyCar,
  onSelectCar,
  onSpawnCar,
  onClose,
}) => {
  const [selectedSlug, setSelectedSlug] = useState<string>(CAR_MODELS[0].slug);

  const ownedBySlug = useMemo(
    () => new Map(ownedCars.map((c) => [c.modelSlug, c])),
    [ownedCars],
  );

  if (!open) return null;

  const model = CAR_MODELS.find((m) => m.slug === selectedSlug) ?? CAR_MODELS[0];
  const ownedEntry = ownedBySlug.get(model.slug) ?? null;
  const highwayBonus = getCarHighwayBonus(model.slug);
  const canAfford = balance >= model.price;
  const isBuying = busyKey === `buy-car-${model.slug}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4 select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl border border-cyan-400/25 bg-[#12161E] text-white shadow-2xl overflow-hidden">
        {/* Glass Showroom Header */}
        <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#18202B] border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
              <Car className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight truncate text-white">
                Concesionario de Alcalá
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Escaparate de vehículos · Compra tu coche, genéralo desde la mochila y tunéalo en casa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/10 px-3 py-1.5 text-xs font-mono-num font-bold text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              <span>{balance.toLocaleString('es-ES')} GZC</span>
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.tap();
                onClose();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition"
              aria-label="Cerrar concesionario"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Mobile balance strip */}
          <div className="sm:hidden flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs font-mono-num">
            <span className="text-slate-300">Tu saldo disponible</span>
            <span className="font-bold text-amber-300">{balance.toLocaleString('es-ES')} GZC</span>
          </div>

          {/* Spotlight Showroom Stage */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-[#1C2432] via-[#151B25] to-[#0E131B] p-4 sm:p-5">
            <div className="lg:col-span-7 relative rounded-xl bg-[#090d14] border border-cyan-400/20 overflow-hidden h-[240px] sm:h-[290px] lg:h-[315px]">
              <CarShowroom3D
                mode="dealership"
                modelSlug={model.slug}
                style={model.style}
                paintColor={ownedEntry ? ownedEntry.paintColor : model.defaultColor}
                wheelStyle={ownedEntry ? ownedEntry.wheelStyle : 'steel'}
                rimColor={ownedEntry ? ownedEntry.rimColor : '#D6D3D1'}
                spoilerLevel={ownedEntry ? ownedEntry.spoilerLevel : 0}
                neonColor={ownedEntry ? ownedEntry.neonColor : null}
                tintLevel={ownedEntry ? ownedEntry.tintLevel : 0}
                suspensionLevel={ownedEntry ? ownedEntry.suspensionLevel : 1}
                exhaustLevel={ownedEntry ? ownedEntry.exhaustLevel : 1}
              />
              <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-lg bg-[#090d14]/85 border border-cyan-400/25 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                {ownedEntry ? 'Tu configuración en garaje' : 'Exposición 3D · De serie'}
              </div>
              <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-lg bg-[#090d14]/85 border border-white/10 px-2.5 py-1 text-[10px] text-slate-300">
                Arrastra para girar · Zoom con rueda o pellizco
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                    {model.brand}
                  </span>
                  {ownedEntry && (
                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span
                        className={`font-mono-num ${
                          (ownedEntry.conditionPct ?? 100) <= 20 || (ownedEntry.fuelPct ?? 100) <= 20
                            ? 'text-amber-300'
                            : 'text-slate-300'
                        }`}
                      >
                        Estado {ownedEntry.conditionPct ?? 100}% · Gasolina {ownedEntry.fuelPct ?? 100}%
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <Check className="h-3.5 w-3.5" />
                        En tu garaje
                      </span>
                    </div>
                  )}
                </div>
                <h3 className="font-display text-2xl font-bold text-white leading-tight">
                  {model.name}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {model.tagline}
                </p>

                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                    <div className="text-slate-400 flex items-center gap-1 text-[11px]">
                      <Gauge className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                      <span>Punta</span>
                    </div>
                    <div className="font-mono-num font-bold text-sm text-white mt-0.5">
                      {model.displayKmh} km/h
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                    <div className="text-slate-400 flex items-center gap-1 text-[11px]">
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                      <span>Carrera Online</span>
                    </div>
                    <div
                      className={`font-mono-num font-bold text-xs sm:text-sm mt-0.5 ${
                        highwayBonus.multiplier > 1
                          ? 'text-emerald-300'
                          : highwayBonus.multiplier < 1
                            ? 'text-amber-300'
                            : 'text-white'
                      }`}
                    >
                      {highwayBonus.bonusPctLabel}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                    <div className="text-slate-400 flex items-center gap-1 text-[11px]">
                      <Coins className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      <span>Tope/día</span>
                    </div>
                    <div className="font-mono-num font-bold text-sm text-amber-300 mt-0.5">
                      {highwayBonus.dailyCap.toLocaleString('es-ES')}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row lg:flex-col gap-2.5">
                {ownedEntry ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        sfx.tap();
                        onSpawnCar(ownedEntry);
                        onClose();
                      }}
                      className="flex-1 h-11 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-[#18120B] text-sm font-extrabold flex items-center justify-center gap-2 transition whitespace-nowrap px-4"
                    >
                      <Car className="h-4 w-4" />
                      <span>Generar coche aquí</span>
                    </button>
                    {!ownedEntry.isActive && (
                      <button
                        type="button"
                        disabled={busyKey === `select-car-${ownedEntry.id}`}
                        onClick={() => void onSelectCar(ownedEntry.id)}
                        className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition whitespace-nowrap"
                      >
                        Fijar principal
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford || isBuying}
                    onClick={() => void onBuyCar(model.slug)}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-400 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition px-4"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {isBuying
                        ? 'Matriculando coche…'
                        : canAfford
                          ? `Comprar por ${model.price.toLocaleString('es-ES')} GZC`
                          : `Faltan ${(model.price - balance).toLocaleString('es-ES')} GZC`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 7-Car Catalog Grid */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                Catálogo del Concesionario ({CAR_MODELS.length} modelos)
              </h4>
              <span className="text-[11px] text-slate-400">
                Tienes {ownedCars.length}/{CAR_MODELS.length} en propiedad
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {CAR_MODELS.map((item) => {
                const owned = ownedBySlug.get(item.slug);
                const selected = item.slug === model.slug;
                const itemBonus = getCarHighwayBonus(item.slug);
                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      setSelectedSlug(item.slug);
                    }}
                    className={`text-left rounded-2xl border p-3 transition flex flex-col gap-2 ${
                      selected
                        ? 'bg-[#1D283A] border-cyan-400 ring-1 ring-cyan-400/60'
                        : 'bg-[#161C26] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        {item.brand}
                      </span>
                      {owned ? (
                        <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-0.5">
                          <Check className="h-3 w-3" /> Tuyo
                        </span>
                      ) : (
                        <span className="font-mono-num text-xs font-bold text-amber-300">
                          {item.price.toLocaleString('es-ES')} GZC
                        </span>
                      )}
                    </div>

                    <div className="w-full h-24 flex items-center justify-center rounded-xl bg-[#0D1118]/80 px-2">
                      <CarIllustration
                        modelSlug={item.slug}
                        paintColor={owned ? owned.paintColor : item.defaultColor}
                        wheelStyle={owned ? owned.wheelStyle : 'steel'}
                        rimColor={owned ? owned.rimColor : '#D6D3D1'}
                        spoilerLevel={owned ? owned.spoilerLevel : 0}
                        neonColor={owned ? owned.neonColor : null}
                        tintLevel={owned ? owned.tintLevel : 0}
                        suspensionLevel={owned ? owned.suspensionLevel : 1}
                        exhaustLevel={owned ? owned.exhaustLevel : 1}
                        showFloorShadow={false}
                        className="w-full h-20"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-white truncate">
                        {item.name}
                      </span>
                      <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                        {item.displayKmh} km/h
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-num pt-0.5 border-t border-white/5">
                      <span
                        className={
                          itemBonus.multiplier > 1
                            ? 'text-emerald-300 font-bold'
                            : itemBonus.multiplier < 1
                              ? 'text-amber-300 font-bold'
                              : 'text-slate-300 font-bold'
                        }
                      >
                        Carrera Online: {itemBonus.bonusPctLabel}
                      </span>
                      <span>Tope {itemBonus.dailyCap.toLocaleString('es-ES')}/día</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
