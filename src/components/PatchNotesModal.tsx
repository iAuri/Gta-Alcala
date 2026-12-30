import React from 'react';
import { LATEST_PATCH_VERSION } from '../shared/patchVersion.ts';
import {
  Sparkles,
  X,
  CheckCircle2,
  Zap,
  Camera,
  Car,
  Shield,
  Gauge,
  Home,
  Leaf,
  Flag,
  Target,
  TrendingUp,
  Clock,
  Wallet,
  Lock,
  Bell,
  Compass,
  Users,
  Anchor,
  Waves,
  Wrench,
  Trophy,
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
    version: LATEST_PATCH_VERSION,
    label: 'Controles PC Q/R, Botón Único de Cámara 3D, Combate Plegable y Burbujas de Chat',
    tag: 'Última actualización',
    summary:
      'Giro de cámara en PC refinado con Q y R dejando la tecla E estrictamente para interactuar; zoom simplificado en un único botón con 3 vistas (Cerca, Medio y Lejos); icono de pistola plegable para mantener la pantalla limpia y chats en el mundo mucho más duraderos.',
    items: [
      {
        icon: Compass,
        title: 'Dirección de Cámara en PC con Q y R',
        description:
          'Ahora giras la cámara suavemente a la izquierda con Q y a la derecha con R. La tecla E queda reservada con exclusividad total para interactuar (subir/bajar de coches y barcos, pescar, cazar, hablar, etc.).',
      },
      {
        icon: Camera,
        title: 'Botón Único de Cámara 3D (Cerca / Medio / Lejos)',
        description:
          'Se reemplazan los botones + y - por un único botón intuitivo que alterna entre 3 perspectivas calibradas: Cerca (detalle en tercera persona), Medio (vista estándar) y Lejos (panorámica amplia).',
      },
      {
        icon: Target,
        title: 'Modo Combate Plegable (Icono de Pistola)',
        description:
          'Directamente sobre el botón de cámara dispones de un pequeño icono de pistola. Al pulsarlo despliegas los controles de disparo y selección de arma; al pulsarlo de nuevo los guardas para dejar la pantalla despejada.',
      },
      {
        icon: Users,
        title: 'Burbujas de Chat y Diálogos Prolongados',
        description:
          'Los mensajes sobre las cabezas de los jugadores ahora permanecen más de 22 segundos (con tiempo adicional según el texto) y un desvanecimiento suave para que nunca te pierdas una conversación.',
      },
    ],
  },
  {
    version: 'v4.72-parcelas-renta-ajustes-pwa',
    label: 'Renta por Hora en Parcelas, Menú de Ajustes e Instalación en Dispositivo',
    tag: 'Actualización anterior',
    summary:
      'Las parcelas ganaderas generan renta pasiva por hora sumando todo lo gastado (compra, reformas, naves, ganado, pienso y cuidados), se reemplaza el botón de altavoz por un engranaje de Ajustes con controles independientes de Música y Silenciar todo, y se facilita la instalación directa como aplicación en móvil y PC.',
    items: [
      {
        icon: TrendingUp,
        title: 'Renta Pasiva por Hora en Parcelas Ganaderas',
        description:
          'Cada parcela ahora genera GZC/h con la misma fórmula proporcional de los negocios sumando tanto la compra y mejoras de nivel como todo lo invertido en instalaciones, animales, pienso y cuidados.',
      },
      {
        icon: Wrench,
        title: 'Nuevo Menú de Ajustes (Engranaje)',
        description:
          'Pulsa el icono de engranaje arriba para gestionar de forma independiente Quitar música (manteniendo efectos) o Silenciar todo el juego.',
      },
      {
        icon: Zap,
        title: 'Instalación Directa en Móvil y Escritorio',
        description:
          'Se añade aviso automático de instalación en un toque cuando tu dispositivo es compatible y guía paso a paso en Ajustes para iPhone, iPad, Android y PC.',
      },
    ],
  },
  {
    version: 'v4.71-bosque-banda-sonora-proximidad-actividades',
    label: 'Banda Sonora del Bosque Perdido, Entradas Cercanas y Mejoras de Ambiente',
    tag: 'Actualización anterior',
    summary:
      'El Bosque Perdido estrena su banda sonora ambiental original y reinicia siempre la cinemática desde la entrada, las actividades y parcelas requieren acercarse al lugar, la música de Jerez y las parcelas se adapta al ambiente y el menú de Actividades muestra tu progreso completo en verde.',
    items: [
      {
        icon: Sparkles,
        title: 'Banda Sonora Original e Intro en El Bosque Perdido',
        description:
          'Al cruzar el portal suena la pista ambiental original calibrada para móvil y escritorio (con respaldo automático si fallara la carga), iniciando siempre desde el principio con su cinemática sin perder tu equipo ni sellos.',
      },
      {
        icon: Compass,
        title: 'Acceso Cercano y Bloqueo en Actividades',
        description:
          'Para gestionar parcelas o entrar a Mina, Atracciones y Pasos al Ritmo es necesario acercarse al lugar. Además, al jugar a Ritmo Musical o cruzar el portal del Bosque Perdido tu personaje se queda quieto en la puerta con su estado encima.',
      },
      {
        icon: CheckCircle2,
        title: 'Progreso en Verde y Nueva Música Relajada en Parcelas',
        description:
          'El menú de Actividades muestra en verde el estado completado de Pasos al Ritmo y El Bosque Perdido, Jerez de la Frontera adopta la música costera y la zona de parcelas suena con una melodía campera tranquila.',
      },
    ],
  },
  {
    version: 'v4.70-el-bosque-perdido-aventura-3d',
    label: 'El Bosque Perdido: El Corazón del Bosque (Aventura 3D Independiente)',
    tag: 'Actualización anterior',
    summary:
      'Una nueva aventura de fantasía 3D completamente independiente accesible desde el nuevo arco antiguo cubierto de musgo al norte de Jerez de la Frontera. Explora 6 regiones, 3 mazmorras, acertijos, fauna viva, combate con espada/escudo/arco y un jefe final multifase con banda sonora propia sin solaparse con GTA-Alcalá.',
    items: [
      {
        icon: Compass,
        title: 'Nuevo Sendero al Norte de Jerez y Mundo 3D Independiente',
        description:
          'Rodea el borde oeste de Área Sur siguiendo el sendero de tierra hasta el arco monumental de piedra y raíces. Al cruzarlo entras en primera persona en un bosque mágico independiente con niebla, cinemática de introducción y guardado persistente.',
      },
      {
        icon: Shield,
        title: '6 Regiones, 3 Mazmorras, Reliquia del Eco y Jefes Multifase',
        description:
          'Recorre el Sendero de los Susurros, Bosque de los Gigantes, Claro de las Hadas (con cascada secreta), Ruinas Olvidadas, Pantano Luminoso y Corazón del Bosque. Supera el Santuario de las Raíces, Templo de las Aguas y Santuario de la Niebla para reunir los 3 sellos y enfrentar a Malvorn.',
      },
      {
        icon: Sparkles,
        title: 'Combate, Comercio con Bram y Recompensas Reales en GazulCoins',
        description:
          'Empuña espadas, escudo, arco de tejo y la Reliquia del Eco para revelar muros ocultos. Completa misiones de personajes como Orel, Nera y el árbol anciano Aurelio, abre cofres con recompensas únicas en GazulCoins y comercia con Bram en controles adaptados a móvil y escritorio.',
      },
    ],
  },
  {
    version: 'v4.69-ganaderia-movil-compacta-techos-camara',
    label: 'Ganadería Móvil Compacta, 1 Parcela (100.000 GZC) y Techos/Cámara 3D Corregidos',
    tag: 'Actualización anterior',
    summary:
      'Optimización profunda de las explotaciones ganaderas para teléfonos móviles manteniendo su diseño original: consola compacta con mucho más espacio 3D, ocultación automática del HUD general dentro de la parcela, regla estricta de 1 parcela por jugador a 100.000 GZC fijos y correcciones geométricas y de cámara en el mundo 3D.',
    items: [
      {
        icon: Compass,
        title: 'Interfaz Móvil Compacta y Mundo 3D Protagonista',
        description:
          'Al entrar en una parcela (tocándola o entrando a pie) desaparecen la cabecera superior, el menú inferior, la barra de vida y los botones de combate, mostrando solo la consola compacta de granja con carpetas desplegables, cámara libre y botón directo «Salir».',
      },
      {
        icon: Lock,
        title: '1 Parcela por Jugador y Precio Fijo de 100.000 GZC',
        description:
          'Cada jugador puede tener en propiedad como máximo una única parcela ganadera al precio fijo de 100.000 GZC sin variaciones de inflación ni descuentos, manteniendo cada finca independiente.',
      },
      {
        icon: Wrench,
        title: 'Techos a Dos Aguas, Suelo sin Parpadeos y Enfoque a Animales',
        description:
          'Corregidas las pendientes e hastiales de los establos, cobertizos y gallineros, eliminado el parpadeo del terreno junto al tractor y mejorada la cámara para centrarse suavemente sobre animales reales en 3D incluso al pulsar directamente sobre ellos.',
      },
    ],
  },
  {
    version: 'v4.68-ganaderia-3d-movil-realista',
    label: 'Ganadería 3D Móvil, Parcelas Privadas desde Cero y Animales Hiperrealistas',
    tag: 'Actualización anterior',
    summary:
      'Rediseño integral del sistema agroganadero pensado para teléfonos móviles y ordenador, integrado directamente dentro del mapa 3D principal sin ventanas aisladas ni tarjetas, con economía realista, parcelas independientes «Parcela de <Nombre>» y razas 3D detalladas.',
    items: [
      {
        icon: Compass,
        title: 'Control Directo en el Mundo 3D y Adaptación Total a Móviles',
        description:
          'Al entrar en tu parcela la cámara hace zoom suave dentro del propio mapa 3D para que camines entre tus animales con el HUD minimizado («Ver 3D»). Todos los botones, pestañas (Resumen, Animales, Cuidados, Mercadona) y selectores tienen tamaño táctil cómodo sin textos cortados ni solapamientos.',
      },
      {
        icon: Shield,
        title: 'Parcelas Independientes desde Cero y Cancela con Candado',
        description:
          'Cada parcela comprada adopta el nombre de su dueño («Parcela de <Tu Nombre>») y arranca completamente vacía (0 animales y 0 construcciones) para crecer paso a paso. Solo el propietario puede abrir su cancela 3D, entrar, construir naves o gestionar ganado.',
      },
      {
        icon: Sparkles,
        title: 'Economía Realista y Razas 3D Hiperrealistas',
        description:
          'Vacas Holstein, gallinas camperas, cerdos ibéricos, ovejas merinas y cabras payoyas cuentan con anatomía detallada, texturas PBR y comportamiento autónomo (caminar, pastar, beber, descansar y mirar al jugador). Incluye balance de inversión, gastos diarios reales de agua/limpieza y rentabilidad a largo plazo en Mercadona.',
      },
    ],
  },
  {
    version: 'v4.67-explotaciones-ganaderas-3d-mercadona',
    label: 'Explotaciones Ganaderas 3D, Paseo Ganadero y Mercadona Agro',
    tag: 'Actualización anterior',
    summary:
      'La zona inferior bajo Jerez de la Frontera se transforma en un complejo agroganadero hiperrealista en 3D con 6 parcelas simétricas comprables, animales animados con cría, tractor con remolque, gestión integral y venta directa al muelle de Mercadona Agro.',
    items: [
      {
        icon: Leaf,
        title: '6 Parcelas Ganaderas Idénticas y Paseo Ganadero',
        description:
          'Debajo de Jerez se alzan 6 parcelas simétricas alineadas a ambos lados de un pasillo central peatonal con farolas, bancos, árboles y carteles 3D orientados al sur. Cada parcela se compra por separado desde 120.000 GZC, sube de nivel y tiene estado independiente.',
      },
      {
        icon: Sparkles,
        title: 'Ganado 3D Animado, Crecimiento y Reproducción',
        description:
          'Vacas con terneros, gallinas con pollitos, cerdos con lechones, ovejas con corderos y cabras con cabritos se mueven en modelos 3D completos. Gestiona pienso, cosecha de forraje, agua, limpieza y bienestar para acelerar la producción de leche, huevos, carne, lana, queso y abono.',
      },
      {
        icon: TrendingUp,
        title: 'Consola 3D de Parcela y Venta en Mercadona Agro',
        description:
          'Administra cada granja desde un visor 3D interactivo con cámaras dedicadas por establo, gallinero, porqueriza, ovino y tractor con remolque, y vende tu producción agroalimentaria en Mercadona Agro con precios dinámicos de oferta y demanda.',
      },
    ],
  },
  {
    version: 'v4.66-area-sur-hiperrealista-y-fronton-catedral',
    label: 'Área Sur Hiperrealista y Frontón de la Catedral Corregido',
    tag: 'Actualización anterior',
    summary:
      'El Centro Comercial Área Sur de Jerez se ha reconstruido arquitectónicamente con materiales PBR reales inspirados en su edificio real, y se ha corregido el frontón triangular de la Catedral de Jerez para que encaje con precisión.',
    items: [
      {
        icon: Sparkles,
        title: 'Centro Comercial Área Sur Hiperrealista',
        description:
          'Nuevas fachadas de paneles prefabricados de hormigón blanco con juntas reales, grandes muros cortina acristalados reflectantes, ala de Cines Yelmo con su icónico mosaico de paneles metálicos de colores, marquesina de cristal suspendida con tirantes, pérgola de lamas bioclimáticas, tótem exterior de señalización, lucernarios, placas solares y aparcamiento con marquesinas, plazas PMR, pasos de peatones y bolardos.',
      },
      {
        icon: Wrench,
        title: 'Triángulo (Frontón) de la Catedral Ajustado',
        description:
          'El frontón triangular de la fachada principal de la Catedral de Jerez ahora está modelado con cornisa horizontal, tímpano en piedra ostionera, molduras laterales inclinadas, pináculos y cruz superior perfectamente encajados.',
      },
    ],
  },
  {
    version: 'v4.65-publicos-no-comprables-catedral-jerez',
    label: 'Establecimientos Públicos No Comprables y Catedral de Jerez Independiente',
    tag: 'Actualización anterior',
    summary:
      'En Jerez de la Frontera solo se pueden comprar edificios privados, residenciales y de oficinas; los lugares públicos y comunitarios conservan su nombre sin botón de compra. Además, la Catedral de Jerez estrena su propio sistema independiente de ofrendas y devoción.',
    items: [
      {
        icon: Shield,
        title: 'Solo Edificios Privados Comprables',
        description:
          'El Centro Comercial Área Sur, el Supermercado de La Granja y la Estación de Servicio Jerez 24H pasan a ser establecimientos públicos no comprables con sus nombres visibles. Los 32 edificios residenciales y de oficinas siguen comprables desde 100.000 GZC y mejorables hasta nivel 10.',
      },
      {
        icon: Sparkles,
        title: 'Catedral de Jerez con Sistema de Iglesia Independiente',
        description:
          'Al hacer clic en la Catedral de Jerez se abre el sistema completo de ofrendas, ranking de devotos y bonificación pasiva de forma totalmente independiente, sin compartir datos, límites ni progreso con las iglesias de Alcalá.',
      },
    ],
  },
  {
    version: 'v4.64-propiedades-jerez-comprables',
    label: 'Los 35 Edificios de Jerez Ya Son Comprables y Mejorables',
    tag: 'Actualización anterior',
    summary:
      'Todos los edificios de Jerez de la Frontera se integran directamente en el sistema actual de propiedades y mejoras del juego: compra individual, precios escalonados desde 100.000 €, banderas de dueño/clan y subidas de nivel hasta el 10.',
    items: [
      {
        icon: Home,
        title: 'Nombres Propios Icónicos de Jerez',
        description:
          'Cada uno de los 35 edificios luce su propio nombre reconocible: Edificio del Chicle, Edificio del MOPU, Centro Comercial Área Sur, Supermercado de La Granja, Estación de Servicio Jerez 24H, Icovesa, La Plata, Picadueñas, La Granja, Federico Mayo, El Altillo, Chapín, La Constancia y muchos más.',
      },
      {
        icon: TrendingUp,
        title: 'Precios desde 100.000 hasta 1.200.000 GZC',
        description:
          'Valorados según tamaño, altura, ubicación e importancia. Todos reutilizan el sistema real de compra, ingresos por hora, mejoras hasta nivel 10, propiedad y guardado de progreso; los monumentos, calles, parques y árboles siguen sin poder comprarse.',
      },
    ],
  },
  {
    version: 'v4.63-reubicacion-area-sur-norte',
    label: 'Área Sur Reubicado en la Zona Norte Central de Jerez',
    tag: 'Actualización anterior',
    summary:
      'El Centro Comercial Área Sur se traslada de la esquina inferior izquierda al punto más alto y central de Jerez de la Frontera, con su aparcamiento al frente conectado mediante dos accesos directos a la avenida norte.',
    items: [
      {
        icon: Compass,
        title: 'Nueva Ubicación Norte Central con Doble Acceso',
        description:
          'El centro comercial y su aparcamiento con coches 3D presiden ahora el eje central superior de Jerez, flanqueando la rotonda norte con dos carriles de entrada directa desde la avenida.',
      },
      {
        icon: Home,
        title: 'Reorganización Completa del Sur',
        description:
          'Los tres edificios residenciales y de oficinas que ocupaban la zona norte central pasan a completar de forma ordenada el bulevar inferior izquierdo que quedó libre.',
      },
    ],
  },
  {
    version: 'v4.62-orientacion-sur-jerez',
    label: 'Orientación Corregida de Jerez hacia la Cámara',
    tag: 'Actualización anterior',
    summary:
      'Revisada y corregida la orientación de los edificios, monumentos, comercios, farolas y carteles de Jerez de la Frontera para que todas las fachadas principales y rótulos miren hacia el sur (de frente a la cámara) y se lean correctamente sin textos invertidos.',
    items: [
      {
        icon: Compass,
        title: 'Área Sur, Bodegas y Pórtico de Entrada de Frente',
        description:
          'El Centro Comercial Área Sur estrena fachada principal completa con cristaleras, marquesina y rótulo mirando al sur (manteniendo el acceso del aparcamiento norte); las Bodegas y el arco de bienvenida eliminan los carteles en espejo y añaden rótulos legibles hacia la cámara.',
      },
      {
        icon: Home,
        title: 'Comercios, Gasolinera y Estadio Bien Orientados',
        description:
          'Los locales comerciales incorporan escaparates, puertas y carteles legibles mirando al sur bajo sus toldos, el monolito de la gasolinera luce precios por ambos lados y el Estadio Municipal cuenta con cartel frontal sin tapar el césped.',
      },
      {
        icon: Zap,
        title: 'Farolas y Aparcamientos Alineados',
        description:
          'Corregido el giro de todas las farolas de Jerez para que sus brazos se orienten hacia la calzada en lugar de hacia las aceras, y alineados de forma uniforme los coches aparcados del supermercado.',
      },
    ],
  },
  {
    version: 'v4.61-mejora-grafica-jerez',
    label: 'Mejora Gráfica Hiperrealista de Jerez de la Frontera',
    tag: 'Actualización anterior',
    summary:
      'Toda la ciudad de Jerez de la Frontera da un salto visual al nivel de hiperrealismo de Alcalá: vegetación 3D real, fuentes animadas de azulejo, campo de fútbol FIFA completo, coches 3D aparcados, fachadas y asfalto con relieve PBR y mobiliario urbano multipieza.',
    items: [
      {
        icon: Leaf,
        title: 'Vegetación 3D Real y Palmeras con Viento',
        description:
          'Sustituidos todos los árboles geométricos por olivos, alcornoques, naranjos y palmeras 3D detalladas de Alcalá con frondas que se mecen con el viento, además de matas de césped natural en parques y jardines.',
      },
      {
        icon: Waves,
        title: 'Fuentes de Azulejo Animadas y Estadio de Fútbol FIFA',
        description:
          'La Plaza del Arenal y el parque urbano estrenan fuentes de piedra y azulejo con agua animada y chorros; el complejo deportivo ahora cuenta con un estadio completo con césped rayado, líneas, porterías con red, gradas y focos.',
      },
      {
        icon: Sparkles,
        title: 'Fachadas, Asfalto y Coches 3D de Máximo Detalle',
        description:
          'Asfalto con textura granular y marcas de rodadura, balcones y contraventanas con relieve, azulejos cerámicos en El Gallo Azul, emparrado real en las Bodegas, coches 3D completos en Área Sur y el supermercado, y farolas, bancos y papeleras multipieza.',
      },
    ],
  },
  {
    version: 'v4.60-ciudad-jerez-de-la-frontera',
    label: 'Nueva Mega Ciudad 3D: Jerez de la Frontera',
    tag: 'Actualización anterior',
    summary:
      'Construida una nueva ciudad española hiperrealista en 3D conectada directamente con el Túnel Submarino A-375: avenidas, rotondas, tráfico, semáforos, skyline de torres altas y los 5 lugares emblemáticos reales de Jerez.',
    items: [
      {
        icon: Compass,
        title: 'Los 5 Monumentos Emblemáticos en 3D',
        description:
          'Catedral de Jerez en piedra ostionera con gran cúpula y torre campanario, Plaza del Arenal con monumento ecuestre y fuentes gemelas, El Gallo Azul, Centro Comercial Área Sur con gran aparcamiento y Bodegas de Jerez con patio y botas.',
      },
      {
        icon: Car,
        title: 'Avenidas, Rotondas, Semáforos y Tráfico',
        description:
          'Red urbana conectada directamente a la rotonda del túnel con semáforos animados, pasos de peatones, farolas, coches circulando y vecinos paseando por toda la ciudad.',
      },
      {
        icon: Home,
        title: 'Barrios, Comercios y Servicios Reales',
        description:
          'Manzanas andaluzas con balcones y toldos, torres residenciales y oficinas en el horizonte, supermercado, gasolinera, parque urbano y complejo deportivo, dejando aún enorme espacio libre para futuras ampliaciones.',
      },
    ],
  },
  {
    version: 'v4.59-expansion-oeste-completa',
    label: 'Gran Expansión También hacia la Izquierda',
    tag: 'Actualización anterior',
    summary:
      'La llanura verde del oeste crece también 1.600 unidades hacia la izquierda (el mismo aumento que hacia abajo), quedando un mapa enorme y totalmente despejado por los cuatro lados.',
    items: [
      {
        icon: Compass,
        title: 'Llanura Oeste Ampliada al Máximo',
        description:
          'El límite oeste pasa de -2.350 a -3.950 sin árboles ni obstáculos, manteniendo la misma calidad de terreno y vegetación baja en toda la extensión.',
      },
    ],
  },
  {
    version: 'v4.58-gran-expansion-mapa-sin-arboles',
    label: 'Gran Expansión Norte, Este y Sur sin Árboles',
    tag: 'Actualización anterior',
    summary:
      'El mapa se amplía de forma masiva hacia arriba, la derecha y abajo con enormes llanuras verdes completamente despejadas y listas para la próxima gran actualización, además de retirar todos los árboles de la zona de expansión.',
    items: [
      {
        icon: Compass,
        title: 'Terreno Ampliado en Todas las Direcciones',
        description:
          'Nuevas extensiones verdes de gran tamaño al norte, este y sur (sumadas a la gran llanura oeste), manteniendo intactos la Sierra Norte, el Pinar Profundo y todo el pueblo.',
      },
      {
        icon: Leaf,
        title: 'Zonas de Expansión Totalmente Despejadas',
        description:
          'Eliminados los árboles perimetrales de la llanura y acotados los biomas originales para que todo el nuevo espacio quede completamente limpio y listo para construir.',
      },
    ],
  },
  {
    version: 'v4.57-hormigon-3d-bocas-tunel',
    label: 'Estribos 3D de Hormigón en las Bocas del Túnel',
    tag: 'Actualización anterior',
    summary:
      'Eliminadas por completo las tres láminas planas laterales y superiores de ambas entradas del túnel submarino A-375, sustituidas por muros de contención y losa de cubierta en hormigón 3D macizo.',
    items: [
      {
        icon: Compass,
        title: 'Geometría 3D Maciza en los Dos Portales',
        description:
          'Los dos accesos del túnel se integran ahora directamente sobre la arena real 3D del mapa con estribos, muretes laterales escalonados y cubierta superior de hormigón arquitectónico.',
      },
    ],
  },
  {
    version: 'v4.56-acabado-hiperrealista-tunel',
    label: 'Acabado Hiperrealista en las Bocas del Túnel',
    tag: 'Actualización anterior',
    summary:
      'Eliminados los carteles amarillos llamativos y el sobre-tintado de los taludes en las dos entradas del túnel submarino A-375 para conseguir una integración natural y arquitectónica con el hormigón y la costa.',
    items: [
      {
        icon: Compass,
        title: 'Estética Europea Limpia',
        description:
          'Sustituidos los paneles amarillos laterales por franjas reflectantes discretas en grafito y blanco, con balizas LED empotradas y taludes de arena natural perfectamente calibrados con el terreno.',
      },
    ],
  },
  {
    version: 'v4.55-portales-tunel-y-camara',
    label: 'Entradas Arquitectónicas del Túnel y Cámara Sin Retraso',
    tag: 'Actualización anterior',
    summary:
      'Rediseñadas por completo las dos entradas del Túnel Submarino A-375 con arcos de hormigón visto arquitectónico, taludes de arena realistas, pérgolas de lamas y señales de carril, y corregido el retraso de la cámara al conducir rápido.',
    items: [
      {
        icon: Compass,
        title: 'Nuevas Bocas de Túnel Hiperrealistas',
        description:
          'Eliminadas las dunas artificiales y sustituidas por portales abovedados de hormigón visto con cornisa y barandilla superior, flechas verdes luminosas por carril, rejillas de drenaje, balizas y taludes continuos de arena con vegetación costera.',
      },
      {
        icon: Car,
        title: 'Cámara Fija a Alta Velocidad en el Túnel',
        description:
          'La cámara ahora sigue al coche de forma instantánea y anticipa la trayectoria dentro del túnel para que nunca te salgas del encuadre aunque vayas a máxima velocidad.',
      },
    ],
  },
  {
    version: 'v4.54-tunel-submarino-oeste',
    label: 'Túnel Submarino A-375, Playa Oeste y Llanura Verde',
    tag: 'Actualización anterior',
    summary:
      'La Autovía de Alcalá ahora baja bajo las dunas de la playa y cruza por debajo del mar mediante un túnel submarino hiperrealista que conecta directamente con la nueva Playa Oeste y una enorme Llanura Verde para futuras ciudades.',
    items: [
      {
        icon: Car,
        title: 'Túnel Submarino A-375 Totalmente Conducible',
        description:
          'Desciende con tu coche o a pie por las rampas de hormigón con pérgolas de sombra, atraviesa el tubo acristalado bajo el agua con luces LED, turbinas giratorias, señalización española, nichos SOS y cámara automática interior.',
      },
      {
        icon: Waves,
        title: 'Ventana Acuática Bajo el Mar',
        description:
          'Desde la superficie del estrecho ahora se distingue el resplandor turquesa del túnel iluminado bajo las olas, mientras los tiburones y las embarcaciones navegan sin invadir la nueva orilla.',
      },
      {
        icon: Compass,
        title: 'Nueva Playa Oeste y Gran Llanura Verde',
        description:
          'El mapa se extiende hacia el oeste con una nueva playa dorada equipada con sombrillas, rotonda de salida panorámica y una inmensa pradera verde preparada para futuras ciudades, avenidas y barrios.',
      },
    ],
  },
  {
    version: 'v4.53-estancias-casa-renombrar',
    label: 'Estancias de la Casa en Negocios y Renombrar Hogar',
    tag: 'Actualización anterior',
    summary:
      'Nuevo botón en el panel de Negocios para acceder directamente a las estancias de tu casa (Cultivo de polen, Taller del coche, Caja fuerte) con selector ampliable automático, y nuevo botón para cambiar el nombre de tu casa.',
    items: [
      {
        icon: Home,
        title: 'Estancias de la Casa en Negocios',
        description:
          'Debajo del botón de la caja fuerte en Negocios ahora cuentas con el menú de Estancias de la casa y accesos directos de un toque a tu Cuarto de Cultivo de polen y Taller del coche. Si se crean más salas en el refugio, aparecerán automáticamente aquí.',
      },
      {
        icon: Sparkles,
        title: 'Renombrar Casa y Piso Franco',
        description:
          'En el interior de tu casa dispones de un botón dedicado "Cambiar nombre" para personalizar el nombre de tu hogar (ej. Casa de Auri, Villa del Rey, etc.), visible en el mapa 3D y para todos los vecinos.',
      },
      {
        icon: Wrench,
        title: 'Acceso Instantáneo al Taller y Polen',
        description:
          'Botones rápidos integrados para consultar tus gramos de polen y acceder al tuning de tus vehículos con un solo toque sin rodeos.',
      },
    ],
  },
  {
    version: 'v4.52-equidad-precios-niveles',
    label: 'Igualdad Total por Precio y Subidas de Nivel',
    tag: 'Ajuste económico',
    summary:
      'Igualado el rendimiento base de todas las propiedades al 0,08% por hora de su precio (0,8 GZC/h por cada 1.000 GZC) y reajustadas las subidas de nivel 1 a 10 para que cada reforma devuelva ingresos proporcionales al coste invertido.',
    items: [
      {
        icon: Wallet,
        title: 'Mismo Retorno por GazulCoin en Todo el Mapa',
        description:
          'Todas las casas, refugios, mercados, comercios y monumentos rinden exactamente en proporción a su precio (Confitería Fini: 6 GZC/h, Mercado de Abastos: 29 GZC/h, casas de 90k: 72 GZC/h, Castillo: 12.000 GZC/h).',
      },
      {
        icon: TrendingUp,
        title: 'Niveles 1 a 10 Equilibrados',
        description:
          'Las reformas ya no pierden rentabilidad al subir de nivel: el coste de cada nivel (x0,6 a x13) va emparejado con su multiplicador de renta (hasta x35 en Nv.10) para garantizar igualdad real entre jugadores.',
      },
    ],
  },
  {
    version: 'v4.51-ajuste-renta-mitad-propiedades',
    label: 'Renta por Hora de Propiedades Ajustada al 50%',
    tag: 'Actualización anterior',
    summary:
      'Reducidos a la mitad los GazulCoins por hora de todas las propiedades, casas, negocios y monumentos manteniendo intactas las cuentas, saldos y los objetos pasivos.',
    items: [
      {
        icon: TrendingUp,
        title: 'Mitad de Renta en Casas, Negocios y Monumentos',
        description:
          'Todas las propiedades mantienen su escala proporcional al precio de compra pero generan la mitad de GZC/h base (desde 7 GZC/h en Confitería Fini hasta 6.624 GZC/h en el Castillo de Alcalá).',
      },
      {
        icon: Wallet,
        title: 'Cuentas y Objetos Sin Cambios',
        description:
          'Los saldos, propiedades adquiridas, reformas y los ingresos de objetos pasivos permanecen exactamente igual.',
      },
    ],
  },
  {
    version: 'v4.50-balance-ingresos-propiedades',
    label: 'Ingresos por Hora Balanceados Según Precio',
    tag: 'Actualización anterior',
    summary:
      'Reequilibrados los GazulCoins por hora de todas las propiedades del mapa (mercados, comercios, viviendas, cabañas, refugios, fincas y monumentos) para que la renta guarde proporción directa y justa con su precio de compra.',
    items: [
      {
        icon: TrendingUp,
        title: 'Escala Justa en Todas las Propiedades',
        description:
          'A mayor precio de compra, siempre obtienes mayor GZC/h: el Mercado de Abastos (36k) pasa a 58 GZC/h, los refugios de montaña y pinar (~75k) suben a 112–114 GZC/h, y las viviendas y grandes monumentos ajustan su rendimiento a su coste real.',
      },
      {
        icon: Wallet,
        title: 'Progresión Coherente de Nivel 1 a Nivel 10',
        description:
          'Tanto al comprar como al reformar cualquier propiedad, cada inversión superior ofrece un retorno horario superior sin desfases entre casas, refugios y negocios.',
      },
    ],
  },
  {
    version: 'v4.49-trafico-activo-senderos-redondeados',
    label: 'Tráfico Vivo y Caminos Redondeados Sin Colisiones',
    tag: 'Actualización anterior',
    summary:
      'Corregido el bloqueo entre carriles opuestos para que todos los coches NPC circulen continuamente con giro de ruedas y esquive inteligente, y rediseñados todos los caminos de arena y calles empedradas con bordes curvos suaves y trazados libres de edificios y árboles.',
    items: [
      {
        icon: Car,
        title: 'Circulación Continua y Esquive de Carril',
        description:
          'Los vehículos distinguen su propio carril del sentido contrario, giran sus ruedas al rodar, esquivan coches aparcados y trazan curvas y rotondas suaves sin quedarse parados.',
      },
      {
        icon: Compass,
        title: 'Caminos de Arena con Bordes Redondeados',
        description:
          'Las carreteras convencionales de arena y piedra lucen extremos redondeados, transiciones suaves hacia la hierba y recorridos ajustados que no chocan con vallas, casas ni árboles.',
      },
    ],
  },
  {
    version: 'v4.48-carretera-visible-trafico',
    label: 'Nueva Carretera Central y Tráfico Inteligente',
    tag: 'Actualización anterior',
    summary:
      'Construida una carretera asfaltada de doble carril a lo largo de todo el corredor central esquivando cada casa y monumento, rediseñado el tráfico de coches NPC para circular por su carril sobre el asfalto sin atravesar paredes y retiradas las monedas giratorias sobre las viviendas compradas.',
    items: [
      {
        icon: Compass,
        title: 'Carretera de Asfalto Visible y Libre de Obstáculos',
        description:
          'Nuevo trazado curvo con asfalto granítico, bordillos y marcas viales que cruza de oeste a este, conecta la Autovía y El Prado y rodea Feria, Los Larios y Blancaazul sin solaparse con ninguna casa, árbol ni edificio.',
      },
      {
        icon: Car,
        title: 'Coches NPC por Carril y Sin Atravesar Paredes',
        description:
          'Los vehículos autónomos siguen rutas reales por su carril derecho con ruedas apoyadas sobre la calzada, frenan en curvas y detrás de peatones u otros coches, y respetan todas las colisiones del mapa.',
      },
      {
        icon: CheckCircle2,
        title: 'Fachadas Limpias en Casas Compradas',
        description:
          'Retiradas las monedas doradas giratorias que flotaban sobre las propiedades adquiridas manteniendo intacta la recogida de ingresos pasivos.',
      },
    ],
  },
  {
    version: 'v4.46-tapas-cofres-alineadas',
    label: 'Alineación Perfecta de Tapas de Cofres',
    tag: 'Actualización anterior',
    summary:
      'Corregida la orientación de las tapas en los cofres 3D: el arca medieval alinea su tapa abovedada a lo ancho de la caja y la arqueta real de clanes endereza su techo mansarda escalonado junto con sus aristas doradas.',
    items: [
      {
        icon: Lock,
        title: 'Cofre Diario — Tapa Abovedada Alineada',
        description:
          'Eliminada la rotación extra de 90° en la tapa cilíndrica para que encaje exactamente entre los dos cierres laterales y bajo las bandas de hierro.',
      },
      {
        icon: Trophy,
        title: 'Cofre de Clanes — Techo Mansarda Recto y Simétrico',
        description:
          'Aplicada la rotación antes del escalado en la tapa escalonada y ajustadas las molduras doradas de esquina para un encaje exacto.',
      },
    ],
  },
  {
    version: 'v4.45-tres-cofres-realistas',
    label: 'Tres Cofres Históricos 3D Totalmente Distintos',
    tag: 'Anterior',
    summary:
      'Cada uno de los 3 tipos de cofre cuenta ahora con un diseño arquitectónico histórico propio, silueta única y texturas procedurales hiperrealistas inspiradas en piezas de museo reales.',
    items: [
      {
        icon: Lock,
        title: 'Cofre Diario — Arca Medieval de Roble y Hierro Forjado',
        description:
          'Duelas de roble envejecido con veta y nudos, patines inferiores de madera, tapa abovedada, crucetas en X de hierro forjado, clavos piramidales y candado colgante.',
      },
      {
        icon: Compass,
        title: 'Cofre Horario (1h) — Baúl Marinero de Caoba y Latón',
        description:
          'Perfil trapezoidal inclinado con tapa plana rematada, esquineras de latón con pátina verdosa, correas de cuero con hebillas, asas de cabo trenzado y brújula-cronómetro frontal.',
      },
      {
        icon: Trophy,
        title: 'Cofre de Clanes — Arqueta Real de Ébano, Terciopelo y Oro',
        description:
          'Patas de bola doradas, pilastras acanaladas, paneles capitoné en terciopelo púrpura, tapa mansarda escalonada con corona real en la cima y escudo con amatista engastada.',
      },
    ],
  },
  {
    version: 'v4.44-nitidez-zoom-lejano',
    label: 'Nitidez Total al Alejar la Cámara',
    tag: 'Anterior',
    summary:
      'Corregido el pixelado al hacer zoom máximo hacia atrás: la resolución adaptativa ya nunca baja por debajo de nitidez nativa, las etiquetas y bocadillos incorporan mipmaps trilineales, el filtrado anisotrópico sube a 8x y las sombras cubren un radio mayor a 1536px con bordes suaves.',
    items: [
      {
        icon: Gauge,
        title: 'Imagen Nítida en Zoom Máximo sin Perder Fluidez',
        description:
          'Evitado el descenso sub-píxel de resolución al alejar la vista, manteniendo las optimizaciones de FPS en sombras dosificadas, NPCs lejanos y shaders.',
      },
      {
        icon: Sparkles,
        title: 'Textos, Texturas y Sombras Suaves de Lejos',
        description:
          'Mipmaps trilineales en todos los carteles flotantes, filtrado anisotrópico 8x y sombras PCFSoft a 1536px para eliminar el parpadeo y los dientes de sierra.',
      },
    ],
  },
  {
    version: 'v4.43-optimizacion-fps-y-coracha',
    label: 'Optimización de FPS y ajuste de La Coracha bajo "Zona Natural"',
    tag: 'Anterior',
    summary:
      'Gran optimización de rendimiento para eliminar tirones y subir FPS sin perder realismo visual: sombras inteligentes, resolución dinámica, menos carga de shaders en personajes y luces, terreno y vegetación más ligeros y caché de bocadillos de vecinos. Además, La Coracha baja un poco para dejar completamente visible la etiqueta "Zona Natural".',
    items: [
      {
        icon: Gauge,
        title: 'Más FPS y Cero Tirones en Tiempo Real',
        description:
          'Sombras optimizadas con actualización inteligente, resolución adaptativa automática, menos sobredibujado en hierba y niebla, terreno más ligero, eliminación de luces dinámicas redundantes en el Salón, materiales PBR eficientes en NPCs y caché de bocadillos.',
      },
      {
        icon: Compass,
        title: 'Etiqueta "Zona Natural" Despejada',
        description:
          'La tienda La Coracha se desplaza ligeramente hacia abajo para que el cartel flotante de Zona Natural se vea limpio justo encima.',
      },
    ],
  },
  {
    version: 'v4.42-reubicacion-la-coracha',
    label: 'Reubicación de la tienda La Coracha',
    tag: 'Anterior',
    summary:
      'Se ha desplazado la tienda La Coracha un poco hacia la derecha para alejarla de los árboles y la vivienda oeste, manteniéndola bien separada de los caminos y de la Fuente de la Salada.',
    items: [
      {
        icon: Compass,
        title: 'La Coracha más a la derecha',
        description:
          'Movida la ubicación (junto con su colisión e icono en el mapa) a un punto más despejado entre la avenida principal y el sendero sur.',
      },
    ],
  },
  {
    version: 'v4.41-cofres-mercadona-estadio-hierba-hiperrealista',
    label: 'Cofres, Mercadona, Estadio de Fútbol, Hierba Luminosa, Niebla y Suelos Mezclados',
    tag: 'Anterior',
    summary:
      'Rediseño 3D hiperrealista de los cofres (roble biselado, herrajes, candado y gema), del Mercadona "Nuevo Modelo de Tienda Eficiente" (cristalera con interior iluminado, parking con cargadores EV, carros metálicos y placas solares) y del campo de fútbol El Prado (césped rayado FIFA, porterías con red translúcida, banquillos y focos). Además se ha corregido la hierba oscura añadiendo translucidez solar, se han fundido las últimas losas de piedra bajo las casas y se ha incorporado bruma atmosférica realista en la sierra, el pinar y el mar.',
    items: [
      {
        icon: Trophy,
        title: 'Cofres, Mercadona y Estadio de Fútbol Hiperrealistas',
        description:
          'Los cofres estrenan madera de duelas, arcos metálicos con remaches, asas, candado y halo suave. El Mercadona reproduce una tienda eficiente con interior visible, paso de cebra, plazas EV y tótem. El campo de fútbol añade líneas reglamentarias, redes con malla real, banderines, banquillos y torres de iluminación.',
      },
      {
        icon: Sparkles,
        title: 'Hierba Natural Más Luminosa y Suelos de Casas Fundidos',
        description:
          'Corregido el doble oscurecimiento de las matas de hierba con tonos reales mediterráneos y brillo traslúcido a contraluz. Eliminados los discos y rectángulos rígidos bajo las casas, cabañas y monumentos restantes para que se integren de forma orgánica en el terreno.',
      },
      {
        icon: Waves,
        title: 'Niebla y Bruma Atmosférica en Sierra, Pinar y Costa',
        description:
          'Ajustada la perspectiva aérea y añadidas capas suaves de niebla matutina en movimiento sobre los valles de la sierra norte, el pinar profundo y el horizonte del océano.',
      },
    ],
  },
  {
    version: 'v4.40-pueblo-organico-playa-mar-hiperrealista',
    label: 'Pueblo Orgánico, Fin de las Casas Pirámide, Verde Natural, Playa Dorada y Mar Hiperrealista',
    tag: 'Anterior',
    summary:
      'Se han eliminado los suelos cuadrados y bordes artificiales del pueblo sustituyéndolos por empedrados orgánicos que se funden con la tierra, se han sustituido todas las casas y edificios que aún tenían techo piramidal amarillo o cónico (incluyendo monumentos, La Coracha, finca de Domingo y chiringuitos de playa), se ha aclarado el verde del campo a tonos primaverales reales y se ha recuperado la playa de arena dorada con un mar hiperrealista.',
    items: [
      {
        icon: Compass,
        title: 'Suelos del Pueblo Orgánicos y Sin Ladrillos Cuadrados',
        description:
          'Los distritos y plazas pierden los rectángulos rígidos y las losas cuadradas bajo cada casa: ahora siguen contornos irregulares y difuminan sus bordes hacia el terreno y los caminos de tierra.',
      },
      {
        icon: Shield,
        title: 'Todas las Casas y Edificios Sin Techos Pirámide',
        description:
          'Sustituidos los cubos blancos con cono amarillo en monumentos genéricos, la lonja de La Coracha, el cortijo y cuadras de Domingo, la torre de socorrismo y el club surf por tejados reales a dos o cuatro aguas con teja árabe y ventanas en las cuatro fachadas.',
      },
      {
        icon: Waves,
        title: 'Praderas Más Claras, Playa de Arena Dorada y Mar Hiperrealista',
        description:
          'Corregida la mezcla de textura base que oscurecía el césped y ocultaba la arena: ahora el campo luce un verde natural luminoso, la playa recupera arena dorada con ondas de viento y arena húmeda en la orilla, y el océano refleja el cielo con Fresnel, cáusticas submarinas, destellos solares y espuma natural en las olas.',
      },
    ],
  },
  {
    version: 'v4.39-mapa-3d-hiperrealista',
    label: 'Mapa 3D Hiperrealista: Castillo, Casas, Árboles, Rocas, Fuentes, Portal y Gorros Corregidos',
    tag: 'Anterior',
    summary:
      'Auditoría completa y rediseño hiperrealista de todo el mundo 3D de Alcalá manteniendo intactas las mecánicas, hitboxes y economía: castillo monumental con sillería y Torre del Homenaje, casas Pueblo Blanco con teja árabe y ventanas de cristal, árboles y pinos con follaje botánico real, rocas estratificadas, praderas 3D con viento, fuentes de azulejo andaluz con chorros de agua, nuevo portal tallado en piedra para Mundo Saltarín y ajuste completo de gorros/sombreros sin recortes en la frente.',
    items: [
      {
        icon: Shield,
        title: 'Castillo de Alcalá Monumental y Casas Pueblo Blanco',
        description:
          'El castillo se alza ahora con basamento rocoso, murallas altas de sillería almenadas, cuatro torres esquineras, Torre del Homenaje con ajimeces y rastrillo de hierro. Las casas sustituyen las cajas/pirámides por tejados a cuatro aguas de teja árabe con alero, chimenea, puertas de roble, ventanas de cristal reflectante con rejas de forja y maceteros de geranios.',
      },
      {
        icon: Compass,
        title: 'Árboles Botánicos, Pinar Sur, Rocas Estratificadas y Hierba 3D',
        description:
          'Olivos, alcornoques, naranjos, palmeras y pinos piñoneros cuentan ahora con cortezas realistas, ramas orgánicas y capas de hojas con recorte alfa. Todas las rocas circulares de la costa, sierra, mina, lago, coto y templo se han sustituido por geología estratificada con fracturas reales, junto a matas de hierba 3D mecidas por el viento y sombreado de roca en pendientes.',
      },
      {
        icon: Waves,
        title: 'Fuentes de Azulejo Andaluz y Nuevo Portal de Mundo Saltarín',
        description:
          'Las fuentes de La Alameda y Fuente Salada incorporan base octogonal, cuenco esculpido con mosaico de azulejo azul y blanco, caños de bronce y cuatro chorros de agua en arco animados. La entrada de Mundo Saltarín deja atrás la tubería cartoon y se transforma en un arco antiguo tallado en piedra con braseros, runas doradas y vórtice esmeralda animado.',
      },
      {
        icon: CheckCircle2,
        title: 'Corrección Total de Gorros y Sombreros en Personajes',
        description:
          'Se han recalculado los radios, alturas y capas de gorras, gorros de lana, boinas, sombreros, bandanas, viseras y pasamontañas para eliminar por completo que la frente o el pelo atraviesen las prendas.',
      },
    ],
  },
  {
    version: 'v4.38-caza-hiperrealista',
    label: 'Caza Hiperrealista: Bosque de Alcornocales y las 19 Especies Rediseñadas',
    tag: 'Anterior',
    summary:
      'La mecánica, probabilidades, munición y premios de la caza siguen exactamente iguales, pero todo el apartado gráfico pasa a ser hiperrealista: alcornocal real iluminado por el sol y bosque nocturno brumoso para eventos míticos, mira telescópica con retícula mildot, cartuchos realistas y diseños anatómicos detallados en las 19 especies con fotografías en los trofeos legendarios y míticos.',
    items: [
      {
        icon: Compass,
        title: 'Escenarios Reales de Los Alcornocales y Eventos Míticos',
        description:
          'El rastreo y el disparo transcurren ahora sobre fotografías reales del alcornocal de Alcalá y un bosque brumoso nocturno durante los eventos míticos, con mira óptica mildot, cartuchos de escopeta e impactos nítidos.',
      },
      {
        icon: Trophy,
        title: 'Las 19 Especies con Anatomía Realista y Fotos de Trofeo',
        description:
          'Eliminadas las figuras geométricas simples: cada mamífero, ave e insecto tiene silueta, pelaje, plumaje o quitina propios y ojos realistas, además de fotografías reales para el Oso Pardo, Lince Ibérico, Ciervo Albino Sagrado y Espíritu del Alcornocal.',
      },
    ],
  },
  {
    version: 'v4.37-pesca-hiperrealista',
    label: 'Pesca Hiperrealista: Lago de La Coracha y las 17 Especies Rediseñadas',
    tag: 'Anterior',
    summary:
      'La mecánica, probabilidades y premios de la pesca siguen exactamente iguales, pero ahora todo el apartado visual es hiperrealista: escena fotográfica del lago de La Coracha y tormenta abismal del Megalodón, columna de agua con burbujas y luz cáustica, fotografías reales para las capturas icónicas y anatomía detallada única para cada una de las 17 especies.',
    items: [
      {
        icon: Waves,
        title: 'Escenarios Fotográficos del Lago y del Abismo',
        description:
          'El lance, la picada y la pelea transcurren ahora sobre una fotografía realista del lago de La Coracha (y una tormenta abismal oscura cuando sale el Megalodón), con corcho realista, sedal tenso, ondas y burbujas.',
      },
      {
        icon: Trophy,
        title: 'Las 17 Especies con Diseño Anatómico Realista y Fotos',
        description:
          'Eliminado el estilo de dibujo cartoon: cada especie (alburno, barbo, anguila, lucio, esturión, siluro, perca sol, black bass, truchas, carpa imperial, rey del Barbate y megalodón) tiene su propia silueta, escamas, aletas con radios y ojos realistas, además de capturas fotográficas en los trofeos principales.',
      },
    ],
  },
  {
    version: 'v4.36-surf-sin-tope-peces-x2-reinicio-10am',
    label: 'Surf sin Tope por Partida, Peces x2, Reinicio a las 10:00 h y Club Náutico Unificado',
    tag: 'Anterior',
    summary:
      'El minijuego de Surf y Regata 3D paga más y elimina el tope por una sola partida (manteniendo el límite diario de tu embarcación), los peces del lago valen el doble, todos los sistemas diarios se renuevan juntos a las 10:00 h (hora de España) y simplificamos el menú de Actividades unificando Muelle y Playa en una sola entrada clara.',
    items: [
      {
        icon: Waves,
        title: 'Surf y Regata 3D: Más Recompensa y Sin Tope por Partida',
        description:
          'Subimos la ganancia por distancia, aros, peces y trucos y eliminamos el límite máximo por una sola regata. Ahora puedes llevarte todo lo que consigas en una sola partida hasta completar el cupo diario de tu tabla o barco comprado.',
      },
      {
        icon: Wallet,
        title: 'Pesca en el Lago: Valor de Todos los Peces x2',
        description:
          'Todas las especies del lago pagan el doble de GZC al venderlas, el tope diario de venta se mantiene en 8.000 GZC y el Megalodón Abismal queda ajustado en 5.000 GZC base.',
      },
      {
        icon: Clock,
        title: 'Reinicio Unificado a las 10:00 h (Hora de España)',
        description:
          'Misiones diarias (y semanales los lunes a las 10:00 h), recompensa diaria, cofre de clanes y todos los cofres dorados diarios se renuevan siempre a las 10:00 h, independientemente de la hora en que los abriste o cobraste.',
      },
      {
        icon: Anchor,
        title: 'Actividades Más Claras: Surf y Barcos 3D',
        description:
          'Unificamos las entradas duplicadas de Muelle de Alta Mar y Playa del Sur en una sola opción "Surf y Barcos 3D" cuyo límite diario depende de tu tabla o barco equipado (el Submarino Abisal sigue con su propio cupo aparte).',
      },
    ],
  },
  {
    version: 'v4.35-boutique-cristal-avatar-y-templo',
    label: 'Boutique Cristal, Nuevo Avatar Limpio y Sendero del Ídolo sin Botones',
    tag: 'Anterior',
    summary:
      'Estrenamos la gran Boutique Cristal acristalada a la derecha del Mercadona con más de 35 prendas y accesorios cosméticos, rediseñamos el personaje base eliminando los solapamientos faciales con un caminar natural y limpiamos los botones visuales en El Sendero del Ídolo manteniendo el deslizamiento táctil y flechas de teclado.',
    items: [
      {
        icon: Sparkles,
        title: 'Boutique Cristal · Moda Alcalá a la Derecha de Mercadona',
        description:
          'Nuevo pabellón acristalado con maniquíes, percheros y escaparates llenos de ropa: atuendos completos (traje, gabardina, streetwear, chándal, chaleco), camisas, pantalones, gorras, sombreros, bufandas, mochilas, auriculares y gafas (+1 GZC/h simbólico solo cosmético).',
      },
      {
        icon: Users,
        title: 'Rediseño Total del Personaje Base y Animación de Caminar',
        description:
          'Eliminadas las capas faciales que generaban sombras tipo barba o gráficos superpuestos; ahora el rostro es limpio y estilizado y las piernas y brazos se mueven con zancada y braceo naturales.',
      },
      {
        icon: Compass,
        title: 'Sendero del Ídolo 3D: Pantalla Despejada y Gestos Intactos',
        description:
          'Retirados los botones visuales y la barra inferior en pantalla para disfrutar toda la vista; sigue funcionando deslizando el dedo en móvil (arriba/abajo/izquierda/derecha) y con las flechas del teclado.',
      },
    ],
  },
  {
    version: 'v4.34-sendero-idolo-premio-2500',
    label: 'Sendero del Ídolo 3D: Límite de 2.500 GZC en una Sola Carrera',
    tag: 'Anterior',
    summary: 'Subido el premio máximo por partida en El Sendero del Ídolo de 650 GZC a 2.500 GZC para que puedas llevarte hasta 2.500 GasolCoins de tirón en una buena carrera.',
    items: [
      {
        icon: Wallet,
        title: 'Hasta 2.500 GZC de Tirón por Partida',
        description: 'Eliminado el tope de 650 GZC por intento: ahora si alcanzas la puntuación en una sola carrera te llevas directamente hasta 2.500 GZC (dentro del tope diario).',
      },
    ],
  },
  {
    version: 'v4.33-sendero-idolo-boca-dragon-camaras',
    label: 'Gran Pinar: Boca Subterránea del Dragón y Cámaras Sin Obstáculos',
    tag: 'Anterior',
    summary: 'La entrada al Sendero del Ídolo 3D en el Gran Pinar del Sur ahora es un monumento subterráneo esculpido con forma de fauces de dragón/cocodrilo, y las cámaras del minijuego se mantienen siempre despejadas sin tapar nunca la vista con la roca gigante ni los pinos al girar.',
    items: [
      {
        icon: Compass,
        title: 'Monumental Entrada Subterránea de Dragón',
        description: 'Sustituido el cartel del Gran Pinar del Sur por unas fauces gigantes de piedra con colmillos, cuernos, ojos ardientes, pebeteros con fuego y escaleras que descienden al túnel oscuro.',
      },
      {
        icon: Shield,
        title: 'Visión Frontal Despejada en Todo Momento',
        description: 'La cámara de persecución ahora corre siempre por delante de la roca gigante y los pinos bordean el sendero sin interponerse jamás al girar en las esquinas.',
      },
    ],
  },
  {
    version: 'v4.32-sendero-idolo-precision-pinchos-monedas',
    label: 'Sendero del Ídolo 3D: Colisiones Exactas entre Monedas y Pinchos',
    tag: 'Anterior',
    summary: 'Corregido el desfase de distancia tras girar en las esquinas de 90° que provocaba pinchos invisibles al recoger monedas, además de ajustar con precisión real la altura de salto y el ancho de los carriles seguros.',
    items: [
      {
        icon: CheckCircle2,
        title: 'Sincronización Perfecta Tras Cada Giro',
        description: 'Corregido el cálculo de distancia al doblar las esquinas para que las trampas, monedas, puentes y la roca coincidan siempre milimétricamente con tu posición real.',
      },
      {
        icon: Shield,
        title: 'Pinchos Fieles al Visual y Carriles Libres',
        description: 'Las trampas de pinchos solo golpean cuando han salido del suelo y dentro de su anchura exacta, evitando pinchazos fantasma al recoger reliquias en el carril contiguo.',
      },
    ],
  },
  {
    version: 'v4.31-sendero-idolo-cuevas-procedural-camara',
    label: 'Sendero del Ídolo 3D: Cuevas, Puentes Rotos y Recorrido Aleatorio',
    tag: 'Anterior',
    summary: 'Mejora completa de jugabilidad, visibilidad y generación procedural en El Sendero del Ídolo: ahora cada partida crea un circuito aleatorio diferente con cuevas iluminadas, murciélagos, puentes de madera que se derrumban ante tus ojos, águilas volando por el cañón y cámara justa.',
    items: [
      {
        icon: Compass,
        title: 'Recorrido 100% Procedural y Aleatorio',
        description: 'Cada carrera genera un trazado distinto entre ruinas de piedra seca, cuevas, puentes colgantes y giros de 90° para que nunca dependas de memorizar el camino.',
      },
      {
        icon: Shield,
        title: 'Cuevas con Murciélagos y Puentes Derrumbándose',
        description: 'Adéntrate en túneles de piedra con estalactitas, cristales y murciélagos reales en vuelo, y salta a tiempo cuando las tablas agrietadas de los puentes caigan al barranco.',
      },
      {
        icon: Trophy,
        title: 'Cámara Amplia, Águilas y Cero Trampas Ciegas',
        description: 'Alejada la cámara trasera y de puente para anticipar siempre los pinchos y giros; además, mientras corre la cámara frontal frente a la bola gigante se desactivan pinchos y muros delante para hacerlo justo y disfrutable.',
      },
    ],
  },
  {
    version: 'v4.30-sendero-idolo-gran-pinar-3d',
    label: 'Gran Pinar del Sur: El Sendero del Ídolo 3D',
    tag: 'Anterior',
    summary: 'Nuevo juego de aventura 3D en el corazón del Gran Pinar del Sur al más puro estilo Temple Run e Indiana Jones: corre por ruinas de piedra seca, madera envejecida y pinos centenarios huyendo de una bola gigante con cámaras dinámicas y recompensas reales en GZC.',
    items: [
      {
        icon: Compass,
        title: 'Bola Gigante Persiguiendo y Cámaras de Película',
        description: 'Incluye vista trasera clásica, cámara frontal inversa con la bola rodándote encima, ángulo lateral sobre puentes colgantes, plano aéreo y giros de 90 grados entre ruinas de piedra seca y madera.',
      },
      {
        icon: Shield,
        title: 'Pinchos Emergentes, Trampas y Puentes Rotos',
        description: 'Esquiva losas de pinchos que salen de golpe hacia arriba, troncos con cuchillas oscilantes, vigas bajas y precipicios mientras recoges reliquias, ídolos dorados y potenciadores.',
      },
      {
        icon: Trophy,
        title: 'Tope Diario, Medallas, Ranking y Música Propia',
        description: 'Suma hasta 3.000 GZC diarios con pagos verificados, compite por distancia en el ranking global y disfruta de una banda sonora épica de aventura exclusiva para el templo.',
      },
    ],
  },
  {
    version: 'v4.29-bosque-inicio-pinos-soundtrack',
    label: 'Soundtrack del Bosque justo al Empezar los Pinos',
    tag: 'Anterior',
    summary: 'Ajustada la frontera musical del mapa para que la música normal del mundo siga sonando hasta la entrada del pinar y el tema del bosque arranque exactamente donde empiezan los pinos y la Cabaña de Caza.',
    items: [
      {
        icon: Compass,
        title: 'Transición exacta en la Cabaña de Caza y el Pinar',
        description: 'La música normal del mundo acompaña todo el recorrido por el pueblo y el parque hasta llegar a la linde de los pinos, donde entra de golpe el soundtrack del bosque.',
      },
    ],
  },
  {
    version: 'v4.28-playlists-zonas-y-actividades',
    label: 'Playlists por Zonas, Actividades y Cero Solapamientos',
    tag: 'Anterior',
    summary: 'Nueva banda sonora dinámica con playlists variadas (16 compases cada una) adaptadas a cada zona del mapa, tienda y minijuego, además de un motor de audio aislado por canales para que nunca se solapen al entrar o salir.',
    items: [
      {
        icon: Waves,
        title: 'Submarino, Mina, Mercadona y Caza con estilo propio',
        description: 'Ambiente oscuro y macabro en el Submarino Abisal, piano fieltro estilo Minecraft en la Mina, ritmo de tienda de ropa en Mercadona, soundtrack de acecho en Caza y feria divertida en Atracciones.',
      },
      {
        icon: Compass,
        title: 'Cambio automático según zona y actividad',
        description: 'Al caminar por el pueblo, el pinar, la playa o entrar en la Tienda, Salón, Autovía, Pesca, Surf, Iglesia o Casa, la música evoluciona sin repetirse.',
      },
      {
        icon: Sparkles,
        title: 'Transiciones limpias sin solapamientos',
        description: 'Cada escena usa su propio canal con fundido suave y corte limpio de notas anteriores al cambiar de pestaña o entrar en cualquier tienda o actividad.',
      },
    ],
  },
  {
    version: 'v4.27-surf-recompensas-gzc-fix',
    label: 'Tabla de Surf: Arreglo de Recompensas GZC',
    tag: 'Anterior',
    summary: 'Corregido el fallo que impedía cobrar GZC al jugar con la tabla de surf. Ahora la tabla gratuita siempre valida correctamente tus travesías, salir tras surfear cobra lo ganado y la interfaz avisa con claridad qué modo paga GZC y por qué si llegas al tope diario.',
    items: [
      {
        icon: Wallet,
        title: 'Cobro garantizado con la tabla de surf',
        description: 'Eliminado el bloqueo que rechazaba la tabla gratuita al guardar la partida, asegurando el ingreso de GZC en cada regata.',
      },
      {
        icon: Waves,
        title: 'Salir cobra tu recorrido',
        description: 'El botón de salida pasa a ser "Cobrar" al avanzar en la regata para registrar tus metros, aros, peces y saltos en vez de perderlos.',
      },
      {
        icon: Anchor,
        title: 'Avisos claros en el puerto',
        description: 'Ahora se distingue claramente la Regata 3D (que paga GZC) del paseo libre en el mapa, y se indica si alcanzas el tope diario.',
      },
    ],
  },
  {
    version: 'v4.26-lupa-y-actividades-guia-luminosa',
    label: 'Lupa y Actividades: Guía Luminosa Parpadeante',
    tag: 'Anterior',
    summary: 'El botón de la lupa se ilumina parpadeando al entrar al juego o tras 1 hora. Al abrir la lupa, el botón "Actividades" también parpadea para guiarte y se detiene en cuanto lo abres.',
    items: [
      {
        icon: Sparkles,
        title: 'Borde luminoso en la lupa',
        description: 'La lupa resalta con un borde brillante y animado al iniciar el juego o tras 1 hora sin abrirla.',
      },
      {
        icon: Compass,
        title: 'Guía visual en Actividades',
        description: 'Al desplegar la lupa, la sección Actividades parpadea de forma idéntica para orientar al jugador y se apaga de inmediato al hacer clic en ella.',
      },
    ],
  },
  {
    version: 'v4.25-actividades-progreso-100',
    label: 'Actividades: Mercadona, Submarino y Progreso al 100%',
    tag: 'Anterior',
    summary: 'Añadidos el Supermercado Mercadona y el Submarino Abisal al menú de Actividades, junto con una barra de progreso real debajo de cada actividad que muestra si ya está completada o exactamente cuánto falta para llegar al 100%.',
    items: [
      {
        icon: CheckCircle2,
        title: 'Progreso real en cada actividad',
        description: 'Debajo de cada actividad ves al momento si está completada (100%) o exactamente cuántos GZC, niveles o coches te faltan hoy.',
      },
      {
        icon: Compass,
        title: 'Mercadona y Submarino incluidos',
        description: 'Ahora puedes localizar directamente el Supermercado Mercadona y el Submarino Abisal desde el desplegable de Actividades.',
      },
    ],
  },
  {
    version: 'v4.24-clientes-con-prisa-y-ladron-muy-rapido',
    label: 'Mercadona: Clientes con Prisa y Ladrones Muy Rápidos',
    tag: 'Anterior',
    summary: 'Ahora algunos clientes llegan con prisa y pierden la paciencia mucho más rápido (aviso ¡CON PRISA!), y algunos ladrones enmascarados esprintan a toda velocidad hacia la salida (¡MUY RÁPIDO!).',
    items: [
      {
        icon: Clock,
        title: 'Clientes con mucha prisa',
        description: 'Varios clientes aparecen marcados con ¡CON PRISA!: su barra de paciencia baja el doble de rápido cuando llegan a Caja 1.',
      },
      {
        icon: Zap,
        title: 'Ladrones muy rápidos',
        description: 'Además de ladrones rápidos, ahora algunos enmascarados salen como ¡MUY RÁPIDO! y cruzan la tienda a toda velocidad.',
      },
    ],
  },
  {
    version: 'v4.23-mercadona-una-vida',
    label: 'Mercadona: Solo 1 Vida por Turno',
    tag: 'Anterior',
    summary: 'Aumentado el reto del Supermercado Mercadona: ahora dispones de 1 única vida por turno. Si se escapa un ladrón o se cansa un cliente, la jornada termina al instante.',
    items: [
      {
        icon: Shield,
        title: '1 única vida en Caja 1',
        description: 'El marcador superior muestra solo 1 corazón: un fallo (cliente que se marcha o ladrón que cruza la salida) cierra el turno inmediatamente.',
      },
    ],
  },
  {
    version: 'v4.22-ladron-rapido-y-pez-pincho',
    label: 'Ladrón Rápido, Inicio Seguro en Mercadona y Pez Pincho',
    tag: 'Anterior',
    summary: 'Añadidos ladrones enmascarados más rápidos en el Mercadona, evitado el inicio automático al abrir el supermercado, y sumados más peces bomba y nuevos peces pincho venenosos al descender en el submarino (-1 vida por impacto).',
    items: [
      {
        icon: Zap,
        title: 'Ladrones rápidos en Mercadona',
        description: 'A veces el ladrón enmascarado corre bastante más rápido hacia la salida derecha (con aviso de ¡Ladrón rápido! para reaccionar a tiempo).',
      },
      {
        icon: Shield,
        title: 'El Mercadona ya no inicia solo',
        description: 'Al tocar el botón del supermercado en el mapa se abre siempre el panel principal con el progreso diario y protección contra doble toque accidental.',
      },
      {
        icon: Anchor,
        title: 'Más peces bomba y nuevos peces pincho',
        description: 'Cuanto más profundo bajas en el submarino, más peces bomba y nuevos peces pincho venenosos aparecen; golpearlos con el arpón quita 1 vida.',
      },
    ],
  },
  {
    version: 'v4.21-ladron-enmascarado-mercadona',
    label: 'Mercadona: Ladrón Enmascarado, Fácil/Difícil y Toque Directo',
    tag: 'Anterior',
    summary: 'Eliminado el botón de atrapar ladrón en el Mercadona: ahora siempre sale enmascarado desde la izquierda hacia la salida de la derecha, en rutas Fácil (a la vista por delante) o Difícil (entre las estanterías), y se caza dándole un toque directo con el dedo.',
    items: [
      {
        icon: Shield,
        title: 'Ladrón siempre enmascarado',
        description: 'Todos los ladrones llevan pasamontañas, gorro negro, jersey a rayas y saco de botín para distinguirlos al instante de los clientes normales.',
      },
      {
        icon: Flag,
        title: 'Rutas de izquierda a derecha (Fácil / Difícil)',
        description: 'Siempre entran por la izquierda hacia la salida derecha: en modo Fácil cruzan por delante a la vista y en Difícil se cuelan por detrás de las estanterías.',
      },
      {
        icon: Zap,
        title: 'Caza con un toque en pantalla',
        description: 'Quitado el botón de atrapar y el atajo de teclado: ahora hay que tocar directamente al ladrón en la tienda para detenerlo.',
      },
    ],
  },
  {
    version: 'v4.20-npcs-vivos-y-hud-mercadona',
    label: 'Más Variedad de NPCs, 5 Vecinos con Actividades y HUD Arreglado',
    tag: 'Anterior',
    summary: 'Corregido el solape de Tope diario y Paciencia sobre los corazones y Salir en Mercadona; ampliada la variedad visual de clientes y vecinos (peinados, tonos, gafas y barbas), y añadidos 5 NPCs nuevos con acciones reales en el pinar, la mina, la playa y El Prado.',
    items: [
      {
        icon: Shield,
        title: 'HUD del Mercadona sin solapamientos',
        description: 'Las barras de Tope diario y Paciencia del cliente ahora se colocan justo debajo de la barra superior incluso en pantallas estrechas, dejando libres los corazones y el botón Salir.',
      },
      {
        icon: Users,
        title: 'Muchos más estilos de NPCs',
        description: 'Más tonos de piel, colores de pelo y ropa, 4 peinados (corto, melena, coleta y rizado), gafas de sol y barba opcional en el Mercadona y por todo el pueblo.',
      },
      {
        icon: Compass,
        title: '5 nuevos NPCs haciendo actividades y nuevos diálogos',
        description: 'Paco el Leñador tala pinos en el sur, Marta la Minera pica piedra en la sierra norte, Lucas el Surfista coge olas en la Playa del Sur, Sofía juega con la arena y Mateo pasea entre el Mercadona y el campo de fútbol contando cosas de todas las actividades.',
      },
    ],
  },
  {
    version: 'v4.19-mercadona-2500-y-npcs',
    label: 'Tope 2.500 GZC en Mercadona, Pelo de NPCs y Cola Ordenada',
    tag: 'Anterior',
    summary: 'Ajustado el tope diario del Supermercado Mercadona a 2.500 GZC, corregido el pelo que atravesaba la cara de los NPCs y jugadores en 3D, y ordenada la cola de Caja 1 para que los clientes nunca se solapen.',
    items: [
      {
        icon: Wallet,
        title: 'Nuevo tope diario de 2.500 GZC',
        description: 'El Supermercado Mercadona pasa a tener un máximo diario de 2.500 GZC (reinicio a las 10:00 h).',
      },
      {
        icon: Users,
        title: 'Pelo corregido en todos los personajes',
        description: 'El flequillo, las patillas y la coronilla ahora se ajustan por encima de la frente y detrás de las sienes sin atravesar nunca la cara ni los ojos.',
      },
      {
        icon: Shield,
        title: 'Clientes separados en Caja 1',
        description: 'La fila de la caja mantiene distancia real entre cada comprador y los clientes que pagan salen por un pasillo despejado.',
      },
    ],
  },
  {
    version: 'v4.18-supermercado-mercadona-3d',
    label: 'Nuevo Supermercado Mercadona 3D en El Prado',
    tag: 'Anterior',
    summary: 'Estrenado el Supermercado Mercadona arriba del Campo de Fútbol El Prado: atiende Caja 1 en 3D escaneando frutas, verduras, lácteos, panadería y comida procesada cada vez más rápido, y atrapa a los ladrones antes de que escapen por las puertas. Límite diario de 2.500 GZC.',
    items: [
      {
        icon: Sparkles,
        title: 'Supermercado 3D realista con pasillos y caja',
        description: 'Interior con frutería, verdulería, estanterías de procesados, neveras de lácteos, panadería, cinta transportadora animada, escáner láser, pantalla POS y arcos antirrobo.',
      },
      {
        icon: Shield,
        title: 'Ritmo creciente y caza de ladrones',
        description: 'Los clientes llegan cada vez más rápido con una curva progresiva equilibrada, mientras algunos intentan robar productos y debes pillarlos antes de que crucen la salida.',
      },
      {
        icon: Wallet,
        title: 'Tope diario estricto de 5.000 GZC',
        description: 'Controlado desde el servidor con reinicio diario a las 10:00 h; después puedes seguir jugando en modo práctica.',
      },
    ],
  },
  {
    version: 'v4.17-surf-zarpar-y-hud-izquierda',
    label: 'Zarpar Arriba en Surf y Velocímetro a la Izquierda',
    tag: 'Anterior',
    summary: 'Los botones de ¡Zarpar en Regata 3D! y Navegar en el mapa 3D ahora aparecen arriba del todo en la pestaña Surf, y el cartel con tu embarcación y los nudos se mueve a la izquierda para no tapar el centro de la pantalla.',
    items: [
      {
        icon: Anchor,
        title: 'Botones de zarpar arriba del todo',
        description: 'Al entrar en la pestaña Surf del Muelle ves al instante ¡Zarpar en Regata 3D! y Navegar en el mapa 3D sin tener que bajar.',
      },
      {
        icon: Waves,
        title: 'Embarcación y nudos a la izquierda',
        description: 'Durante la regata o el surf 3D, el indicador con el nombre de tu tabla o barco, los nudos y los avisos de combo se coloca en el lado izquierdo bajo la barra superior para despejar la vista.',
      },
    ],
  },
  {
    version: 'v4.16-ranking-puerto-y-aviso-captura',
    label: 'Ranking Visible en el Muelle y Avisos de Captura a la Derecha',
    tag: 'Anterior',
    summary: 'Corregido el fallo visual que ocultaba la pestaña Ranking en el Muelle de Alta Mar, reordenadas las pestañas empezando por Submarino y Surf, y movido el aviso de pez atrapado hacia la derecha en el submarino para despejar el centro de la pantalla.',
    items: [
      {
        icon: Anchor,
        title: 'Nuevo orden y Ranking siempre visible',
        description: 'Las pestañas del Muelle ahora se muestran en cuadrícula visible en móvil y ordenador con este orden: Submarino, Surf, Flota y Ranking.',
      },
      {
        icon: Waves,
        title: 'Aviso de captura movido a la derecha',
        description: 'Al atrapar una criatura o detonar un pez bomba en el Submarino Abisal, el aviso con el valor en GZC sale a la derecha para no tapar el centro ni el arpón.',
      },
    ],
  },
  {
    version: 'v4.15-submarino-pez-bomba-y-mira',
    label: 'Peces Bomba en el Abismo, 2 Vidas y Mira de Precisión',
    tag: 'Anterior',
    summary: 'Añadidos peces bomba explosivos que aparecen con más frecuencia al descender en el Submarino Abisal (2 vidas de casco), mira reducida a un puntito preciso para ver mejor el arpón de ida y vuelta, marcador de capturas recolocado sin tapar Emerger y aviso inferior que desaparece a los 5 segundos.',
    items: [
      {
        icon: Shield,
        title: 'Peces Bomba y 2 vidas de casco',
        description: 'Cuanto más profundo bajas, más peces bomba espinosos patrullan la fosa. Si les das con el arpón explotan, dañan el casco y tras 2 impactos la inmersión termina.',
      },
      {
        icon: Zap,
        title: 'Mira minimalista de puntito y arpón más visible',
        description: 'Cambiada la mirilla grande por un puntito limpio que te permite seguir claramente la trayectoria del arpón al salir hacia el pez y volver al torno.',
      },
      {
        icon: Clock,
        title: 'HUD limpio sin solapes y aviso temporal',
        description: 'El contador de capturas ahora va alineado a la derecha bajo Emerger para no tapar botones, y el texto de ayuda desaparece automáticamente a los 5 segundos.',
      },
    ],
  },
  {
    version: 'v4.14-surf-realista-y-submarino-abisal',
    label: 'Surf Realista con Personaje Encima y Submarino Abisal con Arpón',
    tag: 'Anterior',
    summary: 'Las tablas de surf se han reconstruido con madera central, fibra de vidrio, cera mate, tres quillas y tu personaje subido de pie surfeando las olas. Además, abre el nuevo Submarino Abisal 3D: desciende hasta 1.450 m cazando con arpón criaturas oscuras como el Pez Linterna y el Pulpo Kraken con sustos del 5% y tope diario de 5.000 GZC.',
    items: [
      {
        icon: Waves,
        title: 'Tablas de surf realistas con tu personaje encima',
        description: 'Nuevo diseño esculpido con curvatura real, stringer de madera, cera rugosa, grip antideslizante, tres quillas y cuerda de tobillo. Tu avatar va de pie en postura de surfista girando y saltando las olas tanto en el mapa como en la travesía 3D.',
      },
      {
        icon: Anchor,
        title: 'Submarino Abisal 3D con arpón y descenso progresivo',
        description: 'Accede desde la nueva pestaña «Submarino» en el Muelle de Alta Mar. Baja poco a poco desde 80 m hasta la Fosa Macabra (-1.450 m) con focos dobles, sonar (R), cañón de arpón articulado con cable retráctil y 9 especies (Pez Linterna, Calamar Vampiro, Tiburón Duende, Pulpo Kraken y más).',
      },
      {
        icon: Shield,
        title: 'Balance por rareza, sustos del 5% y tope de 5.000 GZC',
        description: 'Especies equilibradas de Común a Legendario con pagos entre 65 y 1.350 GZC, sustos abisales del 5% y límite diario estricto de 5.000 GZC que se reinicia cada día a las 10:00 (España).',
      },
    ],
  },
  {
    version: 'v4.13-mina-tiburon-playa-sur-3d',
    label: 'Playa del Sur, Barcos y Surf 3D · Tiburón Global y Mina Visible',
    tag: 'Anterior',
    summary: 'Abren la Playa del Sur y el Muelle de Alta Mar con barcos, motos de agua, tablas de surf y regata oceánica en 3D con límites diarios equilibrados. Además, el tiburón del mar ya es el mismo para todos los jugadores y se ha corregido la visibilidad de mineros en cualquier altura de la Mina.',
    items: [
      {
        icon: Anchor,
        title: 'Playa del Sur, Muelle de Alta Mar y Regata 3D',
        description: 'Estrena tablas de surf, motos de agua, pesquero y yate deportivo para navegar por el océano del mapa o competir en circuitos 3D de olas, aros y cardúmenes con pagos y topes diarios balanceados (2.200 – 5.400 GZC/día).',
      },
      {
        icon: Waves,
        title: 'Tiburón sincronizado para todo el servidor',
        description: 'Todos los jugadores ven al mismo tiburón patrullando y persiguiendo en tiempo real a los bañistas o surfistas sin protección de casco.',
      },
      {
        icon: Shield,
        title: 'Jugadores siempre visibles en la Mina de la Sierra',
        description: 'Corregida la desaparicion de mineros a distintas alturas y galerías con niebla suavizada, faroles profundos, linterna mejorada y baliza de casco.',
      },
    ],
  },
  {
    version: 'v4.12-combate-20gzc-y-tiempos-cofres',
    label: '20 GZC Sin Límite por Matar y Tiempos de Todos los Cofres',
    tag: 'Anterior',
    summary: 'Eliminar vecinos o jugadores atropellando con el coche o disparando con la pistola ya no tiene tope diario y paga siempre 20 GZC reales. Además, el desplegable de la barra derecha ahora muestra el tiempo restante de todos los cofres.',
    items: [
      {
        icon: Zap,
        title: '20 GZC sin límite con el coche y la pistola',
        description: 'Cada eliminación con coche o arma suma +20 GZC al instante sin límite diario ni bloqueos por el tope de paseo.',
      },
      {
        icon: Clock,
        title: 'Temporizador de todos los cofres en la barra derecha',
        description: 'Al abrir el desplegable junto a los iconos de cofres ves cuánto falta en vivo para cada cofre diario (24h), horario (1h) y el cofre de clanes.',
      },
    ],
  },
  {
    version: 'v4.11-multijugador-biomas-sincronizados',
    label: 'Multijugador Sincronizado en Todos los Biomas (y Futuros Biomas)',
    tag: 'Anterior',
    summary: 'Solucionado el error que dejaba a los demás jugadores atrapados en una pared invisible al entrar en la Sierra Norte, el Gran Pinar del Sur o el Océano. Ahora la posición en vivo se sincroniza sin barreras en todo el mapa actual y en futuras expansiones.',
    items: [
      {
        icon: Compass,
        title: 'Sin pared invisible en montañas, bosque ni mar',
        description: 'Corregidos los límites antiguos del servidor multijugador para que todos vean en tiempo real tu posición exacta en Sierra Norte, Gran Pinar y Costa Oeste.',
      },
      {
        icon: Users,
        title: 'Preparado automáticamente para futuros biomas',
        description: 'La sincronización de movimiento y guardado de posición usa límites dinámicos con amplio margen para que ninguna nueva zona vuelva a cortar la visibilidad entre jugadores.',
      },
    ],
  },
  {
    version: 'v4.10-salon-apuesta-libre',
    label: 'Apuesta Libre en Todos los Juegos del Salón',
    tag: 'Anterior',
    summary: 'Corregido el bug del campo de apuesta que saltaba a 10 en 10 o bloqueaba cifras exactas: ahora puedes escribir libremente cualquier cantidad (por ejemplo 3580) y apostar todo tu saldo disponible en todos los juegos.',
    items: [
      {
        icon: Sparkles,
        title: 'Escribe la cifra exacta que quieras sin saltos',
        description: 'Solucionado el bloqueo al borrar o teclear dígitos en Ruleta, Moneda, Tómbola, Dados, Galgos, Rasca, Póquer y Predicciones.',
      },
      {
        icon: Wallet,
        title: 'Sin límite artificial de 5.000 GZC y botón Todo',
        description: 'Apuesta libremente desde 1 GZC hasta el máximo de tu saldo disponible con entrada manual directa o acceso rápido a Todo.',
      },
    ],
  },
  {
    version: 'v4.9-autovia-reparacion-proporcional',
    label: 'Autovía: Desgaste Proporcional a los Km y Mayor Premio por Distancia',
    tag: 'Anterior',
    summary: 'Ajustado el desgaste, la gasolina y las reparaciones para que dependan estrictamente de los kilómetros recorridos, aumentando además la ganancia por cada kilómetro y segundo conducido.',
    items: [
      {
        icon: Gauge,
        title: 'Desgaste y gasolina 100% proporcionales a los km',
        description: 'Si te chocas al principio apenas se desgasta el coche (0–2%), y cada kilómetro real de recorrido consume una parte justa de mecánica y depósito.',
      },
      {
        icon: Wallet,
        title: 'Reparación y repostaje justos por cada % perdido',
        description: 'El taller y la gasolinera cobran exactamente en proporción al porcentaje que hayas gastado, sin costes mínimos inflados.',
      },
      {
        icon: TrendingUp,
        title: 'Más GZC por kilómetro y tiempo en carretera',
        description: 'Suben los pagos por kilómetro recorrido, por tiempo conduciendo y los bonus progresivos en tiradas largas para sacar mucho más beneficio neto.',
      },
    ],
  },
  {
    version: 'v4.8-autovia-desgaste-gasolina',
    label: 'Desgaste y Gasolina en los Coches de la Autovía',
    tag: 'Anterior',
    summary: 'Cada pasada por la Autovía A-375 desgasta poco a poco la mecánica y consume gasolina de tu coche propio. Tras 5 o 6 tiradas tendrás que repararlo y repostar.',
    items: [
      {
        icon: Gauge,
        title: 'Desgaste y consumo progresivo en cada tirada',
        description: 'Al terminar cada trayecto en la Autovía tu coche pierde entre un 15% y un 24% de estado mecánico y gasolina según los metros recorridos.',
      },
      {
        icon: Lock,
        title: 'Parada obligatoria al llegar al 0%',
        description: 'Si el estado mecánico o la gasolina caen a 0%, no podrás volver a entrar a la Autovía hasta que repares la avería o eches combustible.',
      },
      {
        icon: Wallet,
        title: 'Reparación y repostaje rápido con GZC',
        description: 'Puedes reparar, echar gasolina o dejarlo todo al 100% al instante desde el propio acceso de la Autovía, en el Taller de tu casa o desde Mi Garaje en la mochila.',
      },
    ],
  },
  {
    version: 'v4.7-autovia-bonus-por-coche',
    label: 'Plus y Tope Diario Progresivo por Coche en la Autovía',
    tag: 'Anterior',
    summary: 'Cada coche en propiedad del concesionario ahora marca cuánto ganas y hasta dónde llega tu límite diario en la Autovía de Alcalá.',
    items: [
      {
        icon: Car,
        title: 'Más dinero según la gama de tu coche',
        description: 'La gama inicial (Citroën Saxo) empieza por debajo (-15%, máx. 380 GZC/carrera) y cada salto de coche sube el multiplicador: Clio x1.00, León +15%, Golf GTI +30%, BMW M3 +45%, Porsche 911 +65% y Lamborghini Huracán +85% (hasta 840 GZC/carrera).',
      },
      {
        icon: TrendingUp,
        title: 'Tope diario superior con cada coche',
        description: 'El límite diario en Autovía también sube progresivamente por vehículo: desde 2.500 GZC al día en el Saxo hasta 5.200 GZC al día con el Lamborghini Huracán.',
      },
      {
        icon: Gauge,
        title: 'Visible en el Concesionario y en la Autovía',
        description: 'Consulta el plus y el límite diario de cada modelo directamente al comparar coches en el Concesionario y antes o después de cada carrera en la A-375.',
      },
    ],
  },
  {
    version: 'v4.6-cupos-exactos-bloqueo',
    label: 'Cupos Diarios Exactos a 10.000 GZC y Bloqueo Completo',
    tag: 'Anterior',
    summary: 'Corregido el fallo que dejaba tus ventas atascadas en 9.980 GZC o permitía seguir pescando, cazando, picando o plantando cuando ya tenías el cupo diario listo para completar.',
    items: [
      {
        icon: Wallet,
        title: 'Ventas exactas hasta completar el 100% del tope',
        description: 'En Pesca, Caza, Mina y Polen ya nunca te quedarás a medias por culpa del precio de la última pieza: siempre podrás vender hasta clavar los 10.000 GZC (o 4.000 GZC en polen).',
      },
      {
        icon: Lock,
        title: 'Bloqueo automático al llenar bolsa o alcanzar el cupo',
        description: 'En cuanto tus capturas, minerales o polen acumulados bastan para completar tu límite diario —o cuando ya has cobrado el tope— se bloquea pesca, caza, minería y cultivo hasta que vendas o llegue el reinicio de las 10:00 h.',
      },
      {
        icon: CheckCircle2,
        title: 'Avisos claros en tienda, muelles, pinar, mina y piso',
        description: 'Cada actividad te indica si ya tienes suficiente mercancía para cobrar el cupo completo en el pueblo o en La Coracha sin desperdiciar tiempo ni usos.',
      },
    ],
  },
  {
    version: 'v4.5-mina-ranking-semanal',
    label: 'Ranking Semanal en la Entrada de la Mina',
    tag: 'Anterior',
    summary: 'Ya está disponible el tablón del Ranking Semanal justo en la entrada de la Mina de la Sierra, mostrando en tiempo real todo lo que ha vendido cada jugador durante la semana.',
    items: [
      {
        icon: TrendingUp,
        title: 'Tablón 3D en la entrada segura de la mina',
        description: 'Al entrar en la cueva encontrarás un cartel iluminado con los 6 mejores mineros de la semana, sus nombres y los GZC acumulados vendiendo minerales.',
      },
      {
        icon: CheckCircle2,
        title: 'Clasificación completa y tu posición exacta',
        description: 'Pulsa [E] frente al tablón, [K] en cualquier momento o el botón Ranking arriba para ver todos los jugadores clasificados, cuántas ventas llevan y tu puesto semanal.',
      },
      {
        icon: Clock,
        title: 'Reinicio semanal cada lunes a las 10:00 h',
        description: 'El ranking suma automáticamente todas tus ventas reales de minerales desde el lunes a las 10:00 (hora peninsular) y vuelve a empezar en cada nueva semana.',
      },
    ],
  },
  {
    version: 'v4.4-mina-movimiento-vetas',
    label: 'Mina Mejorada: Más Minerales, Salto Fluido y Picos más Exigentes',
    tag: 'Anterior',
    summary: 'Gran mejora de jugabilidad en la Mina de la Sierra: muchos más minerales en vetas de 2 a 5 bloques, usos de pico más ajustados y movimiento/salto totalmente corregidos en móvil y ordenador.',
    items: [
      {
        icon: Sparkles,
        title: 'Muchos más minerales en la cueva',
        description: 'Aumenta la aparición de vetas por toda la montaña y ahora aparecen en grupos de 2, 3, 4 e incluso 5 bloques conectados, con mejor presencia de hierro, plata, oro, esmeralda, rubí, diamante y amatista.',
      },
      {
        icon: Gauge,
        title: 'Movimiento y salto mucho más fluidos (PC y móvil)',
        description: 'Corregido el fallo por el que pulsar Espacio disparaba el arma del pueblo detrás de la mina. Ahora hay mejor respuesta al saltar, subida automática en escalones de 1 bloque, liberación automática si te atascas y joystick móvil con centro dinámico que no se queda pillado.',
      },
      {
        icon: Shield,
        title: 'Durabilidad de picos mucho más ajustada',
        description: 'Los usos se han reducido (Madera 18, Piedra 32, Bronce 48, Hierro 68, Oro 85 y Diamante 125) para hacer más emocionante la progresión. El de madera sigue renovándose gratis.',
      },
    ],
  },
  {
    version: 'v4.3-modo-practica-global',
    label: 'Modo Práctica Automático en Mina, Caza, Pesca y Cultivo',
    tag: 'Anterior',
    summary: 'Al alcanzar el límite diario de ventas en cualquier actividad, ya no se pueden guardar más recompensas y se activa automáticamente el modo práctica hasta el reinicio de las 10:00 h.',
    items: [
      {
        icon: Shield,
        title: 'Mina de la Sierra en modo práctica al llegar a 10.000 GZC',
        description: 'Cuando alcanzas el tope diario de minerales, puedes seguir probando tus picos sin guardar minerales, sin gastar usos y sin romper bloques para los demás jugadores.',
      },
      {
        icon: CheckCircle2,
        title: 'Doble protección en caza y pesca',
        description: 'Se refuerza el control también al terminar cada captura: si alcanzas el límite diario a mitad de un lance o cacería, se activa el modo práctica al instante sin guardar piezas ni gastar balas.',
      },
      {
        icon: Sparkles,
        title: 'Cultivo y polen protegidos al límite diario',
        description: 'Si ya vendiste el tope diario de polen (4.000 GZC), el cuarto de cultivo pasa a modo práctica: no se guarda más polen y tus plantas listas se conservan intactas hasta las 10:00 h.',
      },
    ],
  },
  {
    version: 'v4.2-mina-vetas-durabilidad',
    label: 'Mejoras en la Mina: Vetas Grandes, Durabilidad y Cámara Móvil',
    tag: 'Anterior',
    summary: 'Ajustes clave en la Mina de la Sierra: cartel del mapa despejado, vetas más generosas de 2 a 4 bloques, durabilidad balanceada en cada pico y giro de cámara mientras pulsas picar en móvil.',
    items: [
      {
        icon: Sparkles,
        title: 'Vetas agrupadas de 2, 3 y 4 minerales',
        description: 'Los minerales ahora aparecen en grupos conectados mucho más gratificantes en lugar de bloques sueltos, manteniendo la generación aleatoria de cada reinicio diario.',
      },
      {
        icon: Gauge,
        title: 'Usos balanceados en todos los picos',
        description: 'Cada pico tiene una durabilidad acorde a su nivel con barra de usos en la barra inferior y en la tienda. Si el pico de madera se gasta, se renueva gratis para que nunca te quedes sin picar.',
      },
      {
        icon: Shield,
        title: 'Girar cámara al picar y cartel despejado',
        description: 'En móvil puedes deslizar el mismo dedo sobre el botón PICAR para apuntar sin soltarlo. Además, el cartel y el nombre de la Mina de la Sierra en el mapa ya no se solapan con la cueva.',
      },
    ],
  },
  {
    version: 'v4.1-mina-3d-compartida',
    label: '¡Mina de la Sierra Abierta! Cueva 3D Compartida',
    tag: 'Anterior',
    summary: 'Entra en la Mina de la Sierra en primera persona y excava bloques junto a otros jugadores en un mismo mundo compartido que se reinicia cada día a las 10:00 h.',
    items: [
      {
        icon: Sparkles,
        title: 'Excavación en 1ª persona estilo Minecraft',
        description: 'Pica hacia abajo, izquierda o derecha en una cueva enorme repleta de vetas aleatorias de carbón, bronce, hierro, plata, oro, esmeralda, rubí, diamante y amatista.',
      },
      {
        icon: Shield,
        title: 'Mundo compartido y zona segura',
        description: 'Cada bloque roto desaparece para todos en tiempo real: ¡quien llega antes se lleva el mineral! La entrada tiene zona segura protegida, portal de salida y botón para volver arriba.',
      },
      {
        icon: TrendingUp,
        title: 'Tienda de Picos y venta hasta 10.000 GZC/día',
        description: 'Mejora tu pico (Madera, Piedra, Bronce, Hierro, Oro y Diamante) en la Forja junto a la entrada y vende tus minerales hasta el tope diario de 10.000 GZC.',
      },
    ],
  },
  {
    version: 'v4.0-coches-showroom-3d',
    label: 'Coches de Lujo en 3D + Concesionario y Taller Interactivos',
    tag: 'Anterior',
    summary: 'Todos los coches del concesionario estrenan carrocería realista diferenciada de los coches robados de la calle, además de nuevas salas 3D interactivas para el concesionario y tu taller.',
    items: [
      {
        icon: Car,
        title: 'Coches comprados con diseño exclusivo en el mapa',
        description: 'Cada modelo del concesionario ahora luce carrocería esculpida, faros LED, pinzas de freno, escape deportivo, llantas detalladas y acabado en fibra de carbono, muy distintos a los coches normales de la calle.',
      },
      {
        icon: Sparkles,
        title: 'Concesionario 3D con plataforma giratoria',
        description: 'Gira y haz zoom alrededor de cualquier vehículo bajo iluminación de estudio antes de comprarlo o sacarlo a la calle.',
      },
      {
        icon: Gauge,
        title: 'Taller 3D con vista previa al instante',
        description: 'Tu coche sube al elevador del garaje en 3D real: prueba pinturas, llantas, alerones, lunas tintadas, escapes y neones con reflejos en el suelo antes de instalarlos.',
      },
    ],
  },
  {
    version: 'v3.9-joystick-flotante',
    label: 'Nuevo Joystick Flotante y Más Discreto',
    tag: 'Anterior',
    summary: 'Control táctil mucho más cómodo en cualquier tamaño de pantalla: el joystick ya no se corta en los bordes, es más transparente y se recoloca justo donde pulsas.',
    items: [
      {
        icon: Gauge,
        title: 'Centro dinámico donde apoyas el dedo',
        description: 'Ahora al pulsar dentro de la zona inferior izquierda, ese punto exacto se convierte en el nuevo centro del joystick, sin tirones ni movimientos bruscos.',
      },
      {
        icon: Shield,
        title: 'Adaptado a todos los móviles y pantallas',
        description: 'Respeta los márgenes seguros de cada dispositivo para que nunca quede cortado en esquinas ni tape botones del menú.',
      },
      {
        icon: Sparkles,
        title: 'Más translúcido y limpio',
        description: 'En reposo es mucho más sutil para no estorbar la vista del mapa y solo cobra protagonismo mientras lo usas.',
      },
    ],
  },
  {
    version: 'v3.8-cultivo-3d-polen',
    label: 'Plantación y Caja Fuerte en 3D + Nuevo Mercado de Polen',
    tag: 'Anterior',
    summary: 'Escenas 3D interactivas con animaciones para tu cuarto de cultivo y tu cámara acorazada, más corrección del bloqueo al vender polen y cosechas mucho más rentables.',
    items: [
      {
        icon: Sparkles,
        title: 'Cuarto de cultivo y caja fuerte en 3D real',
        description: 'Gira y observa tus 3 plantas en crecimiento bajo focos LED con ventilador oscilante, gotas de riego y chispas al cortar. La caja fuerte muestra puerta blindada móvil, rueda giratoria, lingotes de oro y billetes reales según tu saldo.',
      },
      {
        icon: TrendingUp,
        title: 'Cosecha ~2.500 GZC y ofertas distintas por vecino',
        description: 'Las 3 macetas producen entre 15g y 21g de polen y cada vecino del pueblo paga un precio distinto cada día (115–165 GZC/g). Compara ofertas antes de vender.',
      },
      {
        icon: Shield,
        title: 'Arreglado bloqueo al vender polen',
        description: 'Los vecinos esperan quietos y mirándote mientras negocias, y el diálogo nunca vuelve a dejar el personaje bloqueado aunque cambie la distancia o pulses Escape.',
      },
    ],
  },
  {
    version: 'v3.7-topes-economia',
    label: 'Economía Blindada: Topes Diarios y Sin Brechas',
    tag: 'Anterior',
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

export { LATEST_PATCH_VERSION };

export interface PatchNotesModalProps {
  onClose: () => void;
}

export const PatchNotesModal: React.FC<PatchNotesModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4 select-none animate-fadeIn"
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
