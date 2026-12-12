import { SundarpurGame } from './game';

function bootstrap(): void {
  const mount = document.getElementById('viewport');
  if (!mount) return;
  const game = new SundarpurGame(mount);
  window.addEventListener('beforeunload', () => game.dispose());
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
