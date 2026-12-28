/* The header animation. Points of mixed colour and size drift in from the left, pass through
   a ring, and come out the same size, sorted into rows by colour. It runs the full width of
   the header and is shaped around the text, so nothing passes behind the words.
   Every position is worked out from the clock, so it can be paused on any frame. */
(() => {
  const box = document.querySelector('.motion');
  if (!box) return;
  const canvas = box.querySelector('canvas');
  const button = box.querySelector('button');
  const g = canvas.getContext('2d');

  const rows = ['#7484f3', '#8f9df7', '#aeb8fa', '#d2d8fd', '#ffffff', '#ffdce5', '#ffc0d0', '#ffa3ba', '#ff86a5'];
  const turns = [4, 0, 7, 2, 5, 8, 1, 6, 3]; // the order in which the rows receive their points
  const beat = 0.95;                         // seconds from one column to the next

  let W, H, gap, column, ringX, midY, ringR, fan, above, below, high, travel;
  let clock = 60, last = 0, frame = 0, playing = true, visible = true;

  const mix = (a, b, u) => a + (b - a) * u;
  const ease = (a, b, x) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return u * u * u * (u * (u * 6 - 15) + 10);
  };
  const random = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const closing = x => ease(ringX * 0.06, ringX, x);     // the cloud: 0 wide open, 1 in the ring
  const opening = x => ease(ringX, ringX + fan, x);    // the rows: 0 in the ring, 1 fully spread
  const rowY = (row, x) => midY + (mix(-above, below, row / (rows.length - 1))
    + Math.sin(x / gap / 3.4 - clock * 0.55) * gap * 0.2) * opening(x);

  function measure() {
    const size = box.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = size.width; H = size.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Find the text, so that the cloud and the rows can use the space beside it but stay clear of it
    const text = [...box.parentElement.querySelectorAll('h1, p, .actions')].map(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      return { left: r.left - size.left, right: r.right - size.left, bottom: r.bottom - size.top };
    });
    const end = Math.max(...text.map(t => t.bottom)), room = H - end, edge = Math.min(24, room * 0.1);
    const limit = (spare, share) => Math.min(...text.map(t => (midY - t.bottom - spare) / Math.max(0.001, share(t))));

    ringX = W / 2;
    fan = Math.min(W * 0.3, 470);
    midY = end + room * mix(0.5, 0.31, ease(800, 1400, W)); // close under the buttons on a wide screen
    below = H - midY - edge;
    above = Math.min(352 - below, limit(edge, t => opening(t.right)));
    gap = (above + below) / (rows.length - 1);
    high = Math.min(midY - edge, limit(edge, t => 1 - closing(t.left - gap * 0.4)));
    column = gap * 0.92;
    ringR = gap * 0.6;
    box.style.setProperty('--x', ringX + 'px');
    box.style.setProperty('--y', midY + 'px');
    box.style.setProperty('--reach', gap * 5.5 + 'px');
    // How far a point has moved after each sixtieth of a second:
    // slow in the cloud, quick through the ring, steady in its row.
    const steady = column / beat, slow = steady * 0.8, quick = steady * 2.6;
    travel = [];
    for (let x = 0; x < W + gap * 2;) {
      travel.push(x);
      const near = Math.exp(-(((x - ringX) / (gap * 2.8)) ** 2));
      x += mix(x < ringX ? slow : steady, quick, near) / 60;
    }
  }

  // Where a point is, `age` seconds after it appeared
  function place(age, row, seed) {
    const step = age * 60, n = Math.floor(step);
    if (n < 0 || n + 1 >= travel.length) return null;
    let x = mix(travel[n], travel[n + 1], step - n);
    const held = closing(x), out = opening(x);
    const sway = Math.sin(x / gap * 0.8 + random(seed + 1) * 6.283) * gap * 0.6;
    const cloud = mix(-high, below, random(seed)) + sway;
    const hoop = (random(seed + 2) - 0.5) * ringR * 0.9;
    const from = midY + mix(cloud, hoop, held);
    x += (random(seed + 3) - 0.5) * gap * 2.4 * (1 - held) + column * turns[row] / rows.length * out;
    return { x, y: out ? mix(from, rowY(row, x), ease(0, 0.25, out)) : from, held, out };
  }

  function draw() {
    g.clearRect(0, 0, W, H);

    // The rows
    rows.forEach((colour, row) => {
      g.beginPath();
      for (let x = ringX + ringR; x <= W + 8; x += 8) g.lineTo(x, rowY(row, x));
      g.globalAlpha = 0.28; g.strokeStyle = colour; g.lineWidth = 1; g.stroke();
    });

    // The points, each with a short tail until it settles
    const life = travel.length / 60;
    rows.forEach((colour, row) => {
      g.fillStyle = g.strokeStyle = colour; g.lineCap = 'round';
      const wait = beat * turns[row] / rows.length;
      const newest = Math.floor((clock - wait) / beat);
      for (let k = newest; k >= newest - Math.ceil(life / beat); k--) {
        const seed = k * 7 + row * 13.7, age = clock - wait - k * beat;
        const p = place(age, row, seed);
        if (!p) continue;
        const r = mix(gap * mix(0.03, 0.13, random(seed + 4) ** 3), gap * 0.078, p.held);
        const alpha = mix(mix(0.5, 1, random(seed + 5)), 1, p.held) * ease(0, Math.min(ringX * 0.34, 150), p.x);
        if (p.out < 1) {
          let end = p;
          g.beginPath(); g.moveTo(p.x, p.y);
          for (let j = 1; j <= 8; j++) {
            const b = place(age - j * 0.075, row, seed);
            if (!b) break;
            g.lineTo(b.x, b.y); end = b;
          }
          const fade = g.createLinearGradient(p.x, p.y, end.x, end.y);
          fade.addColorStop(0, colour + '99'); fade.addColorStop(1, colour + '00');
          g.globalAlpha = alpha * (1 - p.out); g.strokeStyle = fade; g.lineWidth = r * 1.3; g.stroke();
        }
        g.globalAlpha = alpha;
        g.beginPath(); g.arc(p.x, p.y, r, 0, 6.284); g.fill();
      }
    });

    // Slow ripples, then the ring itself
    g.strokeStyle = '#b9c2ee'; g.lineWidth = 1;
    for (const start of [0, 0.5]) {
      const u = (clock / 5 + start) % 1;
      g.globalAlpha = 0.3 * (1 - u) ** 2;
      g.beginPath(); g.arc(ringX, midY, ringR * (1 + u * 1.7), 0, 6.284); g.stroke();
    }
    g.globalAlpha = 1; g.strokeStyle = '#eef0ff'; g.lineWidth = Math.max(1.5, gap * 0.036);
    g.beginPath(); g.arc(ringX, midY, ringR, 0, 6.284); g.stroke();
  }

  function tick(now) {
    clock += Math.min(0.05, (now - last) / 1000); last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function run() {
    cancelAnimationFrame(frame);
    if (playing && visible) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  function label() {
    box.classList.toggle('paused', !playing);
    button.setAttribute('aria-label', playing ? 'Pause the animation' : 'Play the animation');
  }

  playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  button.hidden = false;
  button.addEventListener('click', () => { playing = !playing; label(); run(); });
  new ResizeObserver(() => { measure(); draw(); }).observe(box);
  new IntersectionObserver(([seen]) => { visible = seen.isIntersecting; run(); }).observe(box);
  measure(); draw(); label(); run();
  document.fonts.ready.then(() => { measure(); draw(); });
})();
