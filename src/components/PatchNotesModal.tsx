import React from 'react';
import {
  Sparkles,
  X,
  CheckCircle2,
  Zap,
  Car,
  Shield,
  Gauge,
  Flag,
  TrendingUp,
  Clock,
  Wallet,
  Lock,
  Bell,
} from 'lucide-react';
import { sfx } from '../lib/audio.ts';

export interface PatchItem {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}

export interface PatchRelease {
  version: string;
  label: string;
  tag: string;
  summary: string;
  items: PatchItem[];
}

/**
 * Orden estricto del más reciente (arriba) al más antiguo (abajo).
 * Al añadir una nueva entrada arriba del todo, `LATEST_PATCH_VERSION` cambia
 * automáticamente y la pestaña "Actualización" vuelve a aparecer a todos los jugadores.
 */
export const PATCH_RELEASES: PatchRelease[] = [
  {
    version: 'v3.7-topes-economia',
    label: 'Economía Blindada: Topes Diarios y Sin Brechas',
    tag: 'Última actualización',
    summary: 'Auditoría completa contra bugs y brechas: todas las actividades del juego cuentan con límites diarios seguros que se restablecen a las 10:00 h.',
    items: [
      {
        icon: Wallet,
        title: 'Topes diarios en todas las actividades',
        description: 'Pesca (10.000 GZC), Caza (10.000 GZC), Venta de polen (4.000 GZC), Autovía (3.000 GZC), Mundo Saltarín (3.000 GZC), Retos de clanes (2.500 GZC), Feria (1.500 GZC) y Paseo (1.000 GZC).',
      },
      {
        icon: Shield,
        title: 'Blindaje contra abusos y recuperación de clanes',
        description: 'Impedidos bucles infinitos en plataformas, paseo o venta masiva de cosechas. Los clanes derrotados entran en reposo y no pueden ser atacados repetidamente.',
      },
      {
        icon: TrendingUp,
        title: 'Modo práctica garantizado a coste cero',
        description: 'Al alcanzar el cupo diario en caza o pesca puedes seguir practicando gratis sin gastar cañas ni balas y sin guardar piezas en la cesta.',
      },
    ],
  },
  {
    version: 'v3.6-cabanas-colisiones',
    label: 'Cabañas Comprables en Pinar y Sierra y Colisiones Reales',
    tag: 'Anterior',
    summary: 'Nuevas cabañas y refugios detallados en el Pinar del Sur y la Sierra Norte con chimeneas humeantes, más colisiones físicas reales en todos los árboles y rocas.',
    items: [
      {
        icon: Sparkles,
        title: '6 cabañas y refugios comprables (~70k GZC)',
        description: 'Nuevas cabañas de troncos dispersas por el Pinar del Sur y refugios de piedra y madera en la Sierra Norte con porche, leñera y chimenea con humo vivo.',
      },
      {
        icon: TrendingUp,
        title: 'Renta pasiva por hora equilibrada',
        description: 'Cada cabaña y refugio rural genera entre 44 y 92 GZC/h en equilibrio con las viviendas y negocios de Alcalá según su precio (~66k–76k GZC).',
      },
      {
        icon: Shield,
        title: 'Colisiones reales en rocas y árboles',
        description: 'Todos los árboles del pueblo y el pinar, las rocas costeras, peñascos de la sierra y piedras del lago tienen ahora colisión sólida realista.',
      },
    ],
  },
  {
    version: 'v3.5-coto-playa',
    label: 'Playa Más Amplia y Nuevo Coto de Caza Despejado',
    tag: 'Anterior',
    summary: 'Más extensión de arena dorada antes de llegar al mar y nueva ubicación despejada para el Coto de Caza.',
    items: [
      {
        icon: Sparkles,
        title: 'Mayor extensión de arena en la playa',
        description: 'La orilla se ha desplazado hacia el oeste para ofrecer un paseo mucho más amplio de arena y dunas antes de las olas.',
      },
      {
        icon: Shield,
        title: 'Coto de Caza trasladado y sin árboles tapándolo',
        description: 'La cabaña de caza ahora luce en el claro sur con sendero propio y sin pinos cónicos alrededor que la oculten.',
      },
      {
        icon: Flag,
        title: 'Pinos mediterráneos más naturales en el Pinar del Sur',
        description: 'Los antiguos pinos de cono se han sustituido por copas orgánicas ramificadas de pino piñonero mucho más reales.',
      },
    ],
  },
  {
    version: 'v3.4-biomas',
    label: 'Gran Expansión del Mundo y Nuevos Biomas',
    tag: 'Anterior',
    summary: 'Mundo mucho más amplio para explorar sin paredes invisibles: Sierra Norte, Playa y Océano al oeste, y Gran Pinar al sur.',
    items: [
      {
        icon: Sparkles,
        title: 'Norte: Sierra rocosa y futura Mina de minerales',
        description: 'Senderos de montaña hasta la Mina de la Sierra con vagonetas de oro y gemas (Próximamente: extracción y venta de minerales preciosos).',
      },
      {
        icon: Zap,
        title: 'Oeste: Playa, olas con marea, barcos, motos de agua y tiburón',
        description: 'Baja a nadar entre olas realistas mientras barcos y motos de agua surcan el mar. ¡Ojo si ves la aleta del tiburón: quita media vida y sigue persiguiéndote!',
      },
      {
        icon: Flag,
        title: 'Muelle de Alta Mar (Próximamente)',
        description: 'Nuevo muelle marítimo que adelanta la pesca en alta mar con barcos propios, surf sobre las olas y cañas profesionales.',
      },
      {
        icon: Shield,
        title: 'Sur: Gran Pinar profundo para explorar',
        description: 'El bosque crece hacia el sur de forma natural con pinos altos, puente de madera sobre el arroyo y rocas cubiertas de musgo.',
      },
    ],
  },
  {
    version: 'v3.3-realismo',
    label: 'Gráficos Realistas, Feria y Nuevo Concesionario',
    tag: 'Anterior',
    summary: 'Mejora visual completa en el Parque de Atracciones y los personajes, más nueva ubicación del Concesionario.',
    items: [
      {
        icon: Sparkles,
        title: 'Parque de Atracciones más realista',
        description: 'Noria con cabinas articuladas, montaña rusa de acero con traviesas, coches de choque bajo carpa de lona, farolas y verja de forja.',
      },
      {
        icon: Zap,
        title: 'Personajes con materiales naturales',
        description: 'Piel con relieve y rugosidad mate natural, tejidos de algodón y vaquero, pelo cepillado y detalles en camisa y calzado.',
      },
      {
        icon: Car,
        title: 'Concesionario junto al prado del Castillo',
        description: 'El Concesionario de Alcalá ahora se encuentra a la izquierda del Castillo, en un prado verde amplio sin solapar nada.',
      },
      {
        icon: TrendingUp,
        title: 'Orden de pestañas en Negocios',
        description: 'La barra de Negocios ahora ordena sus secciones en: Mis negocios, Mis objetos pasivos y Propiedades.',
      },
    ],
  },
  {
    version: 'v3.2-actualizacion',
    label: 'Propiedades, Práctica y Megalodón',
    tag: 'Anterior',
    summary: 'Ajustes publicados en el pueblo, pesca, caza y economía de propiedades.',
    items: [
      {
        icon: Flag,
        title: 'Botón para rendirse contra el Megalodón',
        description: 'Ahora puedes pulsar «Rendirse» si ves que no consigues atrapar al Megalodón para salir del lance al instante.',
      },
      {
        icon: TrendingUp,
        title: 'Nuevos precios de propiedades y más renta por hora',
        description: 'Casas y propiedades sin dueño reajustadas (x3) para dar mayor recorrido, y todas las propiedades generan un extra más de renta cada hora.',
      },
      {
        icon: Clock,
        title: 'Modo práctica y reinicio diario a las 10:00 h',
        description: 'Al alcanzar el límite diario de 10.000 GZC en caza o pesca entras en modo práctica gratis (sin gastar ni guardar piezas en la cesta), con reinicio diario a las 10:00.',
      },
      {
        icon: Bell,
        title: 'Pestaña de Actualización ordenada',
        description: 'Nueva pestaña parpadeante junto a la lupa para consultar siempre lo último arriba y las actualizaciones anteriores más abajo.',
      },
    ],
  },
  {
    version: 'v3.1-economia',
    label: 'Economía, Caja Fuerte y Topes Diarios',
    tag: 'Penúltima',
    summary: 'Mejoras de seguridad en tu saldo, compras con dinero total y equilibrio diario.',
    items: [
      {
        icon: Wallet,
        title: 'Efectivo, Caja Fuerte y Total siempre visibles',
        description: 'La barra superior compacta muestra Efectivo, Caja y Total a la vez, y ya puedes comprar propiedades y mejoras con el total.',
      },
      {
        icon: Lock,
        title: 'Caja fuerte protegida ante muertes y entradas',
        description: 'El efectivo guardado en tu caja fuerte no se pierde al caer en combate ni se reinicia al volver a entrar.',
      },
      {
        icon: Shield,
        title: 'Tope de 10.000 GZC en pesca, cofre del clan y avisos',
        description: 'Equilibrio diario de 10.000 GZC en pesca igual que en caza, arreglo del contador del cofre del clan y aviso en vivo cuando entra un jugador.',
      },
    ],
  },
  {
    version: 'v2.8-autovia',
    label: 'Autovía, Concesionario y Talleres',
    tag: 'Anterior',
    summary: 'Velocidad, conducción por la autovía y cultivos en tu piso franco.',
    items: [
      {
        icon: Gauge,
        title: 'Autovía de Alcalá (A-375)',
        description: 'Circulación en 1ª persona por 3 carriles a +200 km/h, esquivando tráfico y ganando rebufos con tu coche en propiedad.',
      },
      {
        icon: Car,
        title: 'Concesionario y Reformas',
        description: 'Compra deportivos, turismos y berlinas, genéralos desde el inventario y personaliza pintura, llantas y alerones.',
      },
      {
        icon: Shield,
        title: 'Cofre de Clanes y Desplegables',
        description: 'Acceso rápido y limpio al cofre de clanes desde la barra de vida y mejoras en el indicador de cofres diarios y horarios.',
      },
      {
        icon: Zap,
        title: 'Plantación de Marihuana y Talleres',
        description: 'Cultiva macetas en tu piso franco, riégalas, córtalas a las horas y vende el polen por la ciudad.',
      },
    ],
  },
];

export const LATEST_PATCH_VERSION = PATCH_RELEASES[0].version;

export interface PatchNotesModalProps {
  onClose: () => void;
}

export const PatchNotesModal: React.FC<PatchNotesModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 select-none animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          sfx.tap();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E7E0D3] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#241E1A] to-[#3B2F28] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 font-mono-num">
                Historial de novedades · Lo último arriba
              </div>
              <h3 className="font-display text-lg font-bold">Actualizaciones ({LATEST_PATCH_VERSION})</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Ordered Releases: Newest on top, previous further down */}
        <div className="p-5 space-y-5 max-h-[65dvh] overflow-y-auto">
          {PATCH_RELEASES.map((release, releaseIdx) => {
            const isLatest = releaseIdx === 0;
            return (
              <section
                key={release.version}
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  isLatest
                    ? 'bg-amber-50/70 border-amber-300 shadow-xs'
                    : 'bg-[#FAF7F0] border-[#E7E0D3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                          isLatest
                            ? 'bg-[#C2522C] text-white'
                            : 'bg-[#E7E0D3] text-[#5C5147]'
                        }`}
                      >
                        {release.tag}
                      </span>
                      <span className="text-[11px] font-mono-num font-bold text-[#6B5B45]">
                        {release.version}
                      </span>
                    </div>
                    <h4 className="font-display font-bold text-sm sm:text-base text-[#241E1A] mt-1">
                      {release.label}
                    </h4>
                    <p className="text-xs text-[#6B5B45] leading-relaxed">{release.summary}</p>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {release.items.map((item, idx) => {
                    const IconComp = item.icon;
                    return (
                      <div
                        key={idx}
                        className="flex items-start gap-3 p-3 rounded-xl bg-white border border-[#E7E0D3]"
                      >
                        <div className="w-8 h-8 rounded-xl bg-[#C2522C]/12 border border-[#C2522C]/25 flex items-center justify-center text-[#C2522C] shrink-0 mt-0.5">
                          <IconComp className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h5 className="font-bold text-xs sm:text-sm text-[#241E1A]">
                            {item.title}
                          </h5>
                          <p className="text-xs text-[#6B5B45] mt-0.5 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-center gap-2.5 text-xs text-emerald-900 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Las nuevas actualizaciones aparecen arriba automáticamente al publicar cambios o a las 10:00 h.</span>
          </div>
        </div>

        {/* Footer button */}
        <div className="p-4 bg-[#F7F3EB] border-t border-[#E7E0D3] flex justify-end">
          <button
            type="button"
            onClick={() => {
              sfx.buy();
              onClose();
            }}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#C2522C] hover:bg-[#A64220] active:scale-95 text-white font-extrabold text-sm shadow-md transition"
          >
            Cerrar y seguir jugando
          </button>
        </div>
      </div>
    </div>
  );
};
