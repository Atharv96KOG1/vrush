import { Game } from './game.js';
import { UI } from './ui.js';

import { preloadRealCar } from './realcar.js';

const game = new Game(document.getElementById('game'));
// The realistic car model loads before the menus; if it can't, cars use procedural bodies.
await preloadRealCar(game.renderer);
game.menu.current = null;
game.ui = new UI(game);
game.ui.initSocial();
game.ui.showMain();
document.getElementById('loading').remove();

// Exposed for debugging from the devtools console.
window.velocity = game;
