/**
 * A hand-written stand-in game used when no ANTHROPIC_API_KEY is configured
 * (or MOCK_CLAUDE=1). It follows every rule of the real system prompt, so it
 * exercises the same validation, sandbox and touch-control paths.
 */
export function mockGameHtml(opts: { title?: string; hard?: boolean } = {}): string {
  const title = (opts.title || "Doodle Dash").replace(/[<>&"]/g, "");
  const speedScale = opts.hard ? 1.35 : 1;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#fbfaf6}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
(function () {
  var W = 1024, H = 768, SPEED = ${speedScale};
  var cv = document.getElementById('c'), ctx = cv.getContext('2d');
  var scale = 1, ox = 0, oy = 0;
  function resize() {
    var dpr = window.devicePixelRatio || 1, w = window.innerWidth, h = window.innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    scale = Math.min(w / W, h / H); ox = (w - W * scale) / 2; oy = (h - H * scale) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize); resize();

  var plats = [[40,690,944,20],[180,560,180,16],[430,470,170,16],[680,380,170,16],[520,250,140,16]];
  var spikes = [[400,690,90],[620,690,90]];
  var coinsInit = [[270,520],[515,430],[765,340],[590,210],[860,640]];
  var flag = {x: 900, y: 590};
  var keys = {}, state = 'start', p, coins, lives, time, shake, parts, enemy, invuln;

  function reset() {
    p = {x: 80, y: 600, vx: 0, vy: 0, w: 28, h: 46, ground: false, coyote: 0, buffer: 0};
    coins = coinsInit.map(function (c) { return {x: c[0], y: c[1], got: false}; });
    lives = 3; time = 0; shake = 0; parts = []; invuln = 0;
    enemy = {x: 700, y: 352, dir: 1, min: 690, max: 830};
  }
  reset();

  function setKey(k, down) {
    if (k === 'a' || k === 'A') k = 'ArrowLeft';
    if (k === 'd' || k === 'D') k = 'ArrowRight';
    if (k === 'w' || k === 'W' || k === ' ' || k === 'ArrowUp') k = 'Space';
    if (down && k === 'Space' && !keys.Space) p.buffer = 0.12;
    keys[k] = down;
  }
  function start() { if (state !== 'play') { reset(); state = 'play'; } }
  window.addEventListener('keydown', function (e) {
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].indexOf(e.key) >= 0) e.preventDefault();
    if (e.key === 'r' || e.key === 'R') { reset(); state = 'play'; return; }
    if (state !== 'play') { start(); return; }
    setKey(e.key, true);
  });
  window.addEventListener('keyup', function (e) { setKey(e.key, false); });
  window.addEventListener('pointerdown', start);
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.type !== 'key') return;
    if (d.key !== 'ArrowLeft' && d.key !== 'ArrowRight' && d.key !== 'Space') return;
    if (state !== 'play') { if (d.down) start(); return; }
    setKey(d.key === 'Space' ? ' ' : d.key, !!d.down);
  });

  function hit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function burst(x, y, col) { for (var i = 0; i < 12; i++) parts.push({x: x, y: y, vx: (Math.random() - .5) * 300, vy: -Math.random() * 300, t: .6, c: col}); }
  function hurt() {
    if (invuln > 0) return;
    lives--; invuln = 1.2; shake = .3; burst(p.x + 14, p.y + 23, '#e11d1d');
    if (lives <= 0) { state = 'lose'; return; }
    p.x = 80; p.y = 600; p.vx = p.vy = 0; keys = {};
  }

  function update(dt) {
    var dir = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
    p.vx += (dir * 330 * SPEED - p.vx) * Math.min(1, dt * 12);
    p.vy += 1700 * dt;
    p.coyote -= dt; p.buffer -= dt;
    if (p.buffer > 0 && (p.ground || p.coyote > 0)) { p.vy = -720; p.buffer = 0; p.coyote = 0; p.ground = false; }
    p.x += p.vx * dt;
    plats.forEach(function (q) { var b = {x: q[0], y: q[1], w: q[2], h: q[3]}; if (hit(p, b)) { p.x = p.vx > 0 ? b.x - p.w : b.x + b.w; p.vx = 0; } });
    p.y += p.vy * dt; p.ground = false;
    plats.forEach(function (q) {
      var b = {x: q[0], y: q[1], w: q[2], h: q[3]};
      if (hit(p, b)) {
        if (p.vy > 0) { p.y = b.y - p.h; p.vy = 0; p.ground = true; p.coyote = .1; }
        else { p.y = b.y + b.h; p.vy = 0; }
      }
    });
    p.x = Math.max(0, Math.min(W - p.w, p.x));
    if (p.y > H + 100) hurt();
    spikes.forEach(function (s) { if (hit(p, {x: s[0] + 6, y: s[1] - 26, w: s[2] - 12, h: 26})) hurt(); });
    enemy.x += enemy.dir * 90 * SPEED * dt;
    if (enemy.x < enemy.min || enemy.x > enemy.max) enemy.dir *= -1;
    if (hit(p, {x: enemy.x - 16, y: enemy.y - 16, w: 32, h: 28})) {
      if (p.vy > 0 && p.y + p.h < enemy.y) { p.vy = -500; enemy.x = -999; burst(p.x, p.y + p.h, '#000'); } else hurt();
    }
    coins.forEach(function (c) { if (!c.got && hit(p, {x: c.x - 12, y: c.y - 12, w: 24, h: 24})) { c.got = true; burst(c.x, c.y, '#e0a400'); } });
    if (hit(p, {x: flag.x, y: flag.y, w: 40, h: 100})) state = 'win';
    parts.forEach(function (q) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 900 * dt; q.t -= dt; });
    parts = parts.filter(function (q) { return q.t > 0; });
    time += dt; shake = Math.max(0, shake - dt); invuln = Math.max(0, invuln - dt);
  }

  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function text(t, x, y, size) { ctx.font = 'bold ' + size + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#111'; ctx.fillText(t, x, y); }

  function draw() {
    var w = window.innerWidth, h = window.innerHeight;
    ctx.fillStyle = '#fbfaf6'; ctx.fillRect(0, 0, w, h);
    ctx.save();
    var s = shake > 0 ? (Math.random() - .5) * 12 : 0;
    ctx.translate(ox + s, oy + s); ctx.scale(scale, scale);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = '#111';
    plats.forEach(function (q) { line(q[0], q[1], q[0] + q[2], q[1]); });
    ctx.strokeStyle = '#e11d1d';
    spikes.forEach(function (sp) { ctx.beginPath(); for (var i = 0; i <= 6; i++) ctx.lineTo(sp[0] + i * sp[2] / 6, sp[1] - (i % 2 ? 26 : 0)); ctx.stroke(); });
    ctx.strokeStyle = '#e0a400';
    coins.forEach(function (c) { if (!c.got) { ctx.beginPath(); ctx.arc(c.x, c.y + Math.sin(time * 4 + c.x) * 3, 10, 0, 7); ctx.stroke(); } });
    ctx.strokeStyle = '#111';
    line(flag.x, flag.y + 100, flag.x, flag.y); ctx.strokeStyle = '#15803d';
    ctx.beginPath(); ctx.moveTo(flag.x, flag.y); ctx.lineTo(flag.x + 40, flag.y + 14); ctx.lineTo(flag.x, flag.y + 28); ctx.stroke();
    ctx.strokeStyle = '#1d4ed8'; ctx.beginPath(); ctx.arc(enemy.x, enemy.y, 14, 0, 7); ctx.stroke();
    line(enemy.x - 5, enemy.y - 3, enemy.x - 5, enemy.y + 1); line(enemy.x + 5, enemy.y - 3, enemy.x + 5, enemy.y + 1);
    ctx.strokeStyle = '#111';
    ctx.globalAlpha = invuln > 0 && Math.floor(invuln * 10) % 2 ? .35 : 1;
    var cx = p.x + 14, top = p.y, sq = p.ground ? 0 : Math.min(6, Math.abs(p.vy) / 120);
    ctx.beginPath(); ctx.arc(cx, top + 9, 9, 0, 7); ctx.stroke();
    line(cx, top + 18, cx, top + 32 + sq); line(cx - 11, top + 24, cx + 11, top + 24);
    var leg = Math.sin(time * 14) * (Math.abs(p.vx) > 20 && p.ground ? 7 : 0);
    line(cx, top + 32 + sq, cx - 8 + leg, top + 46); line(cx, top + 32 + sq, cx + 8 - leg, top + 46);
    ctx.globalAlpha = 1;
    parts.forEach(function (q) { ctx.fillStyle = q.c; ctx.globalAlpha = q.t / .6; ctx.fillRect(q.x, q.y, 5, 5); });
    ctx.globalAlpha = 1;
    ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#111';
    var got = coins.filter(function (c) { return c.got; }).length;
    ctx.fillText('Lives ' + lives + '   Coins ' + got + '/' + coins.length + '   ' + time.toFixed(1) + 's', 24, 40);
    if (state !== 'play') {
      ctx.fillStyle = 'rgba(251,250,246,.88)'; ctx.fillRect(0, 0, W, H);
      if (state === 'start') { text('${title}', W / 2, 300, 56); text('\\u2190 \\u2192 or A D to move, Space to jump, R to restart', W / 2, 370, 24); text('Press any key or tap to start', W / 2, 430, 24); }
      if (state === 'win') { text('You win!', W / 2, 330, 64); text(got + ' coins in ' + time.toFixed(1) + 's. Press R to play again', W / 2, 400, 24); }
      if (state === 'lose') { text('Game over', W / 2, 330, 64); text('Press R to play again', W / 2, 400, 24); }
    }
    ctx.restore();
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(1 / 30, (now - last) / 1000); last = now;
    if (state === 'play') update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`;
}
