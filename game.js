// Small match-3 demo. grid[r][c] holds { el, t } where t indexes KINDS.
(async () => {
  // PIECES (pieces.js) is one scrambled sheet with all six pieces side by side.
  const SIZE = 112;
  async function loadSheet() {
    let x = 0x5EED;
    const bytes = Uint8Array.from(atob(PIECES), ch => {
      x = Number((BigInt(x) * 1103515245n + 12345n) & 0x7fffffffn);
      return ch.charCodeAt(0) ^ ((x >> 16) & 255);
    });
    return createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
  }
  const sheet = await loadSheet();
  const KINDS = ['fire', 'water', 'leaf', 'earth', 'heart', 'butterfly'];
  const N = 7;
  const board = document.getElementById('board');
  const scoreEl = document.getElementById('score');
  const msg = document.getElementById('msg');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const near = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;
  let grid = [], score = 0, busy = false, picked = null, drag = null;

  const kind = (r, c) => grid[r]?.[c]?.t ?? -1;

  function place(p, r, c) {
    p.r = r; p.c = c;
    p.el.style.transform = `translate(${c * 100}%,${r * 100}%)`;
    p.el.tabIndex = r || c ? -1 : 0;
    p.el.setAttribute('aria-label', `${KINDS[p.t]}, row ${r + 1}, column ${c + 1}`);
  }

  function make(t) {
    const el = document.createElement('button'), art = document.createElement('canvas');
    el.type = 'button';
    art.width = art.height = SIZE;
    art.getContext('2d').drawImage(sheet, t * SIZE, 0, SIZE, SIZE, 0, 0, SIZE, SIZE);
    el.append(art);
    const p = { el, t };
    el.piece = p;
    board.append(el);
    return p;
  }

  function matches() {
    const hit = new Set();
    for (let a = 0; a < N; a++) for (const down of [false, true]) {
      const at = i => down ? grid[i]?.[a] : grid[a][i];
      for (let i = 0, j; i < N; i = j) {
        for (j = i + 1; j < N && at(j).t === at(i).t; j++);
        if (j - i > 2) for (let k = i; k < j; k++) hit.add(at(k));
      }
    }
    return hit;
  }

  function trade(a, b) {
    const { r, c } = a, R = b.r, C = b.c;
    grid[r][c] = b; grid[R][C] = a;
    place(a, R, C); place(b, r, c);
  }

  // Is there any swap that would make a match?
  function hasMove() {
    const flip = (r, c, R, C) => { [grid[r][c], grid[R][C]] = [grid[R][C], grid[r][c]]; };
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [R, C] of [[r, c + 1], [r + 1, c]]) {
      if (R >= N || C >= N) continue;
      flip(r, c, R, C);
      const ok = matches().size > 0;
      flip(r, c, R, C);
      if (ok) return true;
    }
    return false;
  }

  function deal() {
    pick(null);
    do {
      board.replaceChildren();
      grid = [];
      for (let r = 0; r < N; r++) {
        grid.push([]);
        for (let c = 0; c < N; c++) {
          let t;
          do t = Math.floor(Math.random() * KINDS.length);
          while ((kind(r, c - 1) === t && kind(r, c - 2) === t) || (kind(r - 1, c) === t && kind(r - 2, c) === t));
          place(grid[r][c] = make(t), r, c);
        }
      }
    } while (!hasMove());
  }

  function pick(p) {
    picked?.el.classList.remove('on');
    picked = p;
    p?.el.classList.add('on');
  }

  async function swap(a, b) {
    if (busy) return;
    busy = true;
    pick(null);
    trade(a, b);
    await wait(220);
    let hit = matches();
    if (!hit.size) { trade(a, b); await wait(220); }
    let chain = 0;
    while (hit.size) {
      chain++;
      score += hit.size;
      scoreEl.textContent = score;
      msg.textContent = chain > 1 ? `Chain of ${chain}! The gods approve.` : hit.size > 3 ? `${hit.size} at once. Divine!` : 'Nice match.';
      hit.forEach(p => p.el.classList.add('pop'));
      await wait(200);
      const focused = [...hit].find(p => p.el === document.activeElement);
      const spot = focused && [focused.r, focused.c];
      hit.forEach(p => p.el.remove());
      const fresh = [];
      for (let c = 0; c < N; c++) {
        const col = [];
        for (let r = 0; r < N; r++) if (!hit.has(grid[r][c])) col.push(grid[r][c]);
        const gap = N - col.length;
        for (let i = 0; i < gap; i++) {
          const p = make(Math.floor(Math.random() * KINDS.length));
          place(p, i - gap, c);
          p.el.style.opacity = 0;
          fresh.push(p);
          col.splice(i, 0, p);
        }
        col.forEach((p, r) => { grid[r][c] = p; });
      }
      board.offsetWidth; // start new pieces above the board before they fall
      fresh.forEach(p => { p.el.style.opacity = ''; });
      grid.forEach((row, r) => row.forEach((p, c) => place(p, r, c)));
      if (spot) grid[spot[0]][spot[1]].el.focus({ preventScroll: true });
      await wait(260);
      hit = matches();
    }
    if (!hasMove()) { msg.textContent = 'No moves left, so here is a fresh board.'; deal(); }
    busy = false;
  }

  function choose(p) {
    if (busy) return;
    if (picked && picked !== p && near(picked, p)) swap(picked, p);
    else pick(picked === p ? null : p);
  }

  board.addEventListener('pointerdown', e => {
    const p = e.target.closest('button')?.piece;
    if (p && !busy) drag = { p, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < board.clientWidth / N / 3) return;
    const { p } = drag, wide = Math.abs(dx) > Math.abs(dy);
    const to = grid[p.r + (wide ? 0 : Math.sign(dy))]?.[p.c + (wide ? Math.sign(dx) : 0)];
    drag = null;
    if (to) swap(p, to);
  });
  addEventListener('pointerup', () => { if (drag) choose(drag.p); drag = null; });
  addEventListener('pointercancel', () => { drag = null; });
  board.addEventListener('click', e => { // keyboard and screen readers; pointers are handled above
    const p = e.target.closest('button')?.piece;
    if (p && e.detail === 0) choose(p);
  });
  board.addEventListener('keydown', e => {
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    const p = e.target.piece;
    if (!step || !p) return;
    e.preventDefault();
    grid[p.r + step[0]]?.[p.c + step[1]]?.el.focus();
  });
  document.getElementById('again').addEventListener('click', () => {
    if (busy) return;
    score = 0; scoreEl.textContent = 0; msg.textContent = 'Fresh board. Off you go!';
    deal();
  });
  deal();
})();
