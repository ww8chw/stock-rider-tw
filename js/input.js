// js/input.js — 統一鍵盤 / 觸控輸入
export function createInput() {
  const state = { throttle: false, brake: false, leanLeft: false, leanRight: false, jump: false, nitro: false };

  const keyMap = {
    ArrowUp: 'throttle', ArrowDown: 'brake',
    ArrowLeft: 'leanLeft', ArrowRight: 'leanRight',
    Space: 'jump',
    ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro',
  };

  function onKey(down) {
    return (e) => {
      const act = keyMap[e.code];
      if (act) { state[act] = down; e.preventDefault(); }
    };
  }
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));

  // 觸控按鈕（index.html 內 data-act）
  document.querySelectorAll('#touch button[data-act]').forEach((btn) => {
    const act = btn.dataset.act;
    const set = (v) => (e) => { state[act] = v; e.preventDefault(); };
    btn.addEventListener('touchstart', set(true), { passive: false });
    btn.addEventListener('touchend', set(false), { passive: false });
    btn.addEventListener('mousedown', set(true));
    btn.addEventListener('mouseup', set(false));
    btn.addEventListener('mouseleave', set(false));
  });

  return state;
}
