export const GAME_ASSETS = {
  heroPanorama: '/src/assets/images/gta_alcala_loading_screen_1798332320822.jpg',
  castle: '/src/assets/images/castle_alcala_card_1798021683350.jpg',
  alameda: '/src/assets/images/plaza_alameda_card_1798021683423.jpg',
  salon: '/src/assets/images/salon_juegos_card_1798021683923.jpg',
  coracha: '/src/assets/images/coracha_nature_card_1798021684469.jpg',
  appIcon: '/src/assets/images/app_icon_alcala_1798021684532.jpg',
} as const;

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
