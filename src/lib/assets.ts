export const GAME_ASSETS = {
  heroPanorama: '/src/assets/images/gta_alcala_loading_screen_1798332320822.jpg',
  castle: '/src/assets/images/castle_alcala_card_1798021683350.jpg',
  alameda: '/src/assets/images/plaza_alameda_card_1798021683423.jpg',
  salon: '/src/assets/images/salon_juegos_card_1798021683923.jpg',
  coracha: '/src/assets/images/coracha_nature_card_1798021684469.jpg',
  appIcon: '/src/assets/images/app_icon_alcala_1798021684532.jpg',
  fishingLakeDay: '/src/assets/images/fishing_lake_day_1798373819670.jpg',
  fishingAbyssBoss: '/src/assets/images/fishing_abyss_boss_1798373820466.jpg',
  fishMegalodon: '/src/assets/images/fish_megalodon_photo_1798373821117.jpg',
  fishReyBarbate: '/src/assets/images/fish_rey_barbate_photo_1798373821263.jpg',
  fishCarpaImperial: '/src/assets/images/fish_carpa_imperial_photo_1798373822332.jpg',
  fishTruchaArcoiris: '/src/assets/images/fish_trucha_arcoiris_photo_1798373822760.jpg',
  huntingForestDay: '/src/assets/images/hunting_forest_day_1798374135419.jpg',
  huntingForestMythic: '/src/assets/images/hunting_forest_mythic_1798374135458.jpg',
  huntEspiritu: '/src/assets/images/hunt_espiritu_photo_1798374135471.jpg',
  huntCiervoAlbino: '/src/assets/images/hunt_ciervo_albino_photo_1798374136335.jpg',
  huntLince: '/src/assets/images/hunt_lince_photo_1798374137585.jpg',
  huntOso: '/src/assets/images/hunt_oso_photo_1798374137902.jpg',
} as const;

export const FISH_PHOTO_URLS: Record<string, string> = {
  'megalodon-abismal': GAME_ASSETS.fishMegalodon,
  'rey-del-barbate': GAME_ASSETS.fishReyBarbate,
  'carpa-imperial-coracha': GAME_ASSETS.fishCarpaImperial,
  'trucha-arcoiris-real': GAME_ASSETS.fishTruchaArcoiris,
};

export function getFishPhotoUrl(slug: string): string | null {
  return FISH_PHOTO_URLS[slug] ?? null;
}

export const HUNT_PHOTO_URLS: Record<string, string> = {
  'espiritu-alcornocal': GAME_ASSETS.huntEspiritu,
  'ciervo-albino': GAME_ASSETS.huntCiervoAlbino,
  'lince-iberico': GAME_ASSETS.huntLince,
  'oso-pardo': GAME_ASSETS.huntOso,
};

export function getHuntPhotoUrl(slug: string): string | null {
  return HUNT_PHOTO_URLS[slug] ?? null;
}

export function getPropertyImage(imageKey: string): string {
  switch (imageKey) {
    case 'castle':
      return GAME_ASSETS.castle;
    case 'salon':
      return GAME_ASSETS.salon;
    case 'coracha':
      return GAME_ASSETS.coracha;
    default:
      return GAME_ASSETS.alameda;
  }
}
