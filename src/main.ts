import './styles.css';
import { Game } from './game/Game';

function showStartupError(err: unknown): void {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;inset:16px;z-index:9999;display:flex;align-items:center;justify-content:center;pointer-events:auto;';
  box.innerHTML = `<div style="max-width:520px;padding:22px 24px;border-radius:14px;background:rgba(15,18,28,0.96);border:1px solid rgba(255,90,90,0.65);color:#fff;font-family:Inter,system-ui,sans-serif;line-height:1.5;">
    <strong style="color:#ff6b6b;font-size:15px;">WebGL / Browser Compatibility Error</strong>
    <p style="margin:10px 0 12px;font-size:13px;color:#d6e0f0;">${msg}</p>
    <p style="font-size:12px;color:#9eb0c9;">In <b>Brave</b>: enable <code>Use graphics acceleration</code> in <code>brave://settings/system</code> and ensure Brave Shields is not blocking scripts or WebGL for this site.</p>
  </div>`;
  document.body.appendChild(box);
}

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');

if (!canvas) {
  throw new Error('Missing #game-canvas element.');
}

try {
  const game = new Game(canvas);
  game.start();

  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      game.dispose();
    });
  }
} catch (err) {
  console.error('[APEX DRIVE startup error]', err);
  showStartupError(err);
}
