// input.js — keyboard and mouse for Starlane Survey. Held keys feed
// the thrust physics; taps trigger scans, landings, surface site
// surveys, the starmap and pause; mouse clicks set courses and
// press the panels' and the rover view's buttons.

export function createInput(canvas, game, actions) {
  const held = { up: false, down: false, left: false, right: false };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function setHeld(code, value) {
    if (code === 'KeyW' || code === 'ArrowUp') held.up = value;
    if (code === 'KeyS' || code === 'ArrowDown') held.down = value;
    if (code === 'KeyA' || code === 'ArrowLeft') held.left = value;
    if (code === 'KeyD' || code === 'ArrowRight') held.right = value;
  }

  window.addEventListener('keydown', (event) => {
    setHeld(event.code, true);
    if (event.repeat) return;
    const key = event.code;
    if (key === 'Enter' || key === 'NumpadEnter' || key === 'Space') actions.onConfirm();
    else if (key === 'KeyE') actions.onScan();
    else if (key === 'KeyF') actions.onLandOrDock();
    else if (key === 'KeyM') actions.onToggleMap();
    else if (key === 'KeyP') actions.onPause();
    else if (key === 'KeyR') actions.onRestart();
    else if (key === 'KeyN') actions.onToggleSound();
    else if (key === 'Escape') actions.onEscape();
    else if (key === 'Digit1') actions.onNumberKey(0);
    else if (key === 'Digit2') actions.onNumberKey(1);
    else if (key === 'Digit3') actions.onNumberKey(2);
    else if (key === 'Digit4') actions.onNumberKey(3);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(key)) {
      event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => setHeld(event.code, false));
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(event);
    actions.onClick(point.x, point.y);
  });

  return { held };
}

// Find the topmost enabled button under a point, if any.
export function buttonAt(game, x, y) {
  for (let i = game.buttons.length - 1; i >= 0; i--) {
    const button = game.buttons[i];
    if (!button.enabled) continue;
    if (x >= button.x && x <= button.x + button.w
      && y >= button.y && y <= button.y + button.h) {
      return button;
    }
  }
  return null;
}

// Which planet (if any) sits under a sector-view click. The
// flight view draws planets larger than their world radius, so
// the click target follows the drawn disc, rings included.
export function planetAtPoint(game, x, y) {
  const worldX = x + game.camera.x;
  const worldY = y + game.camera.y;
  const system = game.galaxy.systems[game.systemId];
  for (const planet of system.planets) {
    if (Math.hypot(planet.x - worldX, planet.y - worldY) <= planet.radius * 1.5 + 12) {
      return planet;
    }
  }
  return null;
}
