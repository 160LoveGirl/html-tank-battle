/**
 * HTML 坦克大战
 * 单人模式：方向键 / WASD 移动，空格射击
 * 目标：消灭所有敌人坦克
 */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const TILE = 40;
const COLS = 20;
const ROWS = 15;
const WIDTH = COLS * TILE;
const HEIGHT = ROWS * TILE;

canvas.width = WIDTH;
canvas.height = HEIGHT;

const DIR = { UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 };
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

const TILE_EMPTY = 0;
const TILE_STEEL = 1;
const TILE_BRICK = 2;

const OVERLAY = document.getElementById('overlay');
const TITLE = document.getElementById('overlay-title');
const DESC = document.getElementById('overlay-desc');
const BTN = document.getElementById('overlay-btn');
const SCORE_P = document.getElementById('score-display');
const HUD = document.getElementById('hud');
const SCORE_EL = document.getElementById('score');
const LIVES_EL = document.getElementById('lives');
const ENEMY_COUNT_EL = document.getElementById('enemy-count');

let state = 'start'; // start | playing | gameover | win
let score = 0;
let keys = {};
let map = [];
let player;
let enemies = [];
let bullets = [];
let particles = [];
let shake = 0;

/* ---------- 初始化 ---------- */

function initGame() {
  score = 0;
  generateMap();
  spawnPlayer();
  spawnEnemies(5);
  bullets = [];
  particles = [];
  shake = 0;
  updateHUD();
}

function generateMap() {
  map = [];
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) {
      row.push(x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1 ? TILE_STEEL : TILE_EMPTY);
    }
    map.push(row);
  }

  // 内部固定钢墙，形成简单掩体
  for (let y = 3; y < ROWS - 3; y += 4) {
    for (let x = 3; x < COLS - 3; x += 4) {
      if ((x + y) % 2 === 0) {
        map[y][x] = TILE_STEEL;
        if (x + 1 < COLS - 1) map[y][x + 1] = TILE_STEEL;
        if (y + 1 < ROWS - 1) map[y + 1][x] = TILE_STEEL;
      }
    }
  }

  // 随机砖墙，避开出生点
  for (let y = 2; y < ROWS - 2; y++) {
    for (let x = 2; x < COLS - 2; x++) {
      if (map[y][x] !== TILE_EMPTY) continue;
      if (y > ROWS - 5 && x > COLS / 2 - 3 && x < COLS / 2 + 3) continue;
      if (y < 4 && (x < 4 || x > COLS - 5)) continue;
      if (Math.random() < 0.22) map[y][x] = TILE_BRICK;
    }
  }

  // 确保玩家和敌人出生区域为空
  const px = Math.floor(COLS / 2);
  const py = ROWS - 2;
  for (let dy = -1; dy <= 0; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = px + dx, ty = py + dy;
      if (inBounds(tx, ty)) map[ty][tx] = TILE_EMPTY;
    }
  }
  map[1][1] = map[1][COLS - 2] = map[2][Math.floor(COLS / 2)] = TILE_EMPTY;
  map[1][Math.floor(COLS / 3)] = map[1][Math.floor((COLS * 2) / 3)] = TILE_EMPTY;
}

function inBounds(x, y) {
  return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

function spawnPlayer() {
  player = createTank(Math.floor(COLS / 2) * TILE + TILE / 2, (ROWS - 2) * TILE + TILE / 2, 'player');
  player.dir = DIR.UP;
}

function spawnEnemies(count) {
  enemies = [];
  const spawns = [
    { x: 1 * TILE + TILE / 2, y: 1 * TILE + TILE / 2 },
    { x: (COLS - 2) * TILE + TILE / 2, y: 1 * TILE + TILE / 2 },
    { x: Math.floor(COLS / 2) * TILE + TILE / 2, y: 2 * TILE + TILE / 2 },
    { x: Math.floor(COLS / 3) * TILE + TILE / 2, y: 1 * TILE + TILE / 2 },
    { x: Math.floor((COLS * 2) / 3) * TILE + TILE / 2, y: 1 * TILE + TILE / 2 },
  ];
  for (let i = 0; i < count && i < spawns.length; i++) {
    const e = createTank(spawns[i].x, spawns[i].y, 'enemy');
    e.dir = DIR.DOWN;
    e.aiTimer = randInt(30, 90);
    e.aiDir = DIR.DOWN;
    enemies.push(e);
  }
}

function createTank(cx, cy, owner) {
  const size = TILE * 0.75;
  return {
    x: cx,
    y: cy,
    w: size,
    h: size,
    dir: DIR.UP,
    speed: owner === 'player' ? 3.2 : 1.4 + Math.random() * 0.6,
    color: owner === 'player' ? '#4ade80' : '#f87171',
    owner,
    hp: owner === 'player' ? 3 : 1,
    maxHp: owner === 'player' ? 3 : 1,
    cooldown: 0,
    maxCooldown: owner === 'player' ? 14 : randInt(50, 90),
    alive: true,
    invulnerable: 0,
    aiTimer: 0,
    aiDir: DIR.DOWN,
  };
}

/* ---------- 工具函数 ---------- */

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getRect(tank) {
  return {
    x: tank.x - tank.w / 2,
    y: tank.y - tank.h / 2,
    w: tank.w,
    h: tank.h,
  };
}

function rectIntersect(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function getTilesForRect(r) {
  const x1 = Math.floor(r.x / TILE);
  const y1 = Math.floor(r.y / TILE);
  const x2 = Math.floor((r.x + r.w - 0.001) / TILE);
  const y2 = Math.floor((r.y + r.h - 0.001) / TILE);
  const tiles = [];
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      tiles.push({ x, y });
    }
  }
  return tiles;
}

function canMove(tank, nx, ny) {
  const r = {
    x: nx - tank.w / 2,
    y: ny - tank.h / 2,
    w: tank.w,
    h: tank.h,
  };
  if (r.x < 0 || r.y < 0 || r.x + r.w > WIDTH || r.y + r.h > HEIGHT) return false;

  for (const t of getTilesForRect(r)) {
    if (inBounds(t.x, t.y) && map[t.y][t.x] !== TILE_EMPTY) return false;
  }

  const all = [player, ...enemies];
  for (const other of all) {
    if (other !== tank && other.alive && rectIntersect(r, getRect(other))) return false;
  }
  return true;
}

/* ---------- 更新逻辑 ---------- */

function update() {
  if (state !== 'playing') return;

  updatePlayer();
  updateEnemies();
  updateBullets();
  updateParticles();
  if (shake > 0) shake--;

  if (player.invulnerable > 0) player.invulnerable--;

  const aliveEnemies = enemies.filter(e => e.alive).length;
  if (aliveEnemies === 0) {
    state = 'win';
    showOverlay('胜利！', `最终得分: ${score}`, '再玩一次');
  }
  updateHUD();
}

function updatePlayer() {
  if (!player.alive) return;

  let moved = false;
  if (keys['ArrowUp'] || keys['KeyW']) { player.dir = DIR.UP; moved = true; }
  else if (keys['ArrowRight'] || keys['KeyD']) { player.dir = DIR.RIGHT; moved = true; }
  else if (keys['ArrowDown'] || keys['KeyS']) { player.dir = DIR.DOWN; moved = true; }
  else if (keys['ArrowLeft'] || keys['KeyA']) { player.dir = DIR.LEFT; moved = true; }

  if (moved) {
    const nx = player.x + DX[player.dir] * player.speed;
    const ny = player.y + DY[player.dir] * player.speed;
    if (canMove(player, nx, ny)) {
      player.x = nx;
      player.y = ny;
    }
  }

  if (player.cooldown > 0) player.cooldown--;
  if ((keys['Space'] || keys['Enter']) && player.cooldown <= 0) {
    if (bullets.filter(b => b.owner === 'player').length < 3) {
      spawnBullet(player);
      player.cooldown = player.maxCooldown;
    }
  }
}

function updateEnemies() {
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.cooldown > 0) e.cooldown--;

    e.aiTimer--;
    if (e.aiTimer <= 0) {
      e.aiDir = randInt(0, 3);
      e.aiTimer = randInt(45, 150);
    }
    e.dir = e.aiDir;

    const nx = e.x + DX[e.aiDir] * e.speed;
    const ny = e.y + DY[e.aiDir] * e.speed;
    if (canMove(e, nx, ny)) {
      e.x = nx;
      e.y = ny;
    } else {
      e.aiDir = randInt(0, 3);
      e.aiTimer = randInt(20, 60);
    }

    // 射击：随机射击，或在同一直线上时大概率射击
    if (e.cooldown <= 0) {
      let shouldShoot = Math.random() < 0.015;
      if (!shouldShoot && alignedWithPlayer(e)) {
        shouldShoot = Math.random() < 0.08;
      }
      if (shouldShoot) {
        spawnBullet(e);
        e.cooldown = e.maxCooldown;
      }
    }
  }
}

function alignedWithPlayer(enemy) {
  const dx = Math.abs(enemy.x - player.x);
  const dy = Math.abs(enemy.y - player.y);
  return dx < TILE * 0.5 || dy < TILE * 0.5;
}

function spawnBullet(tank) {
  const r = 3;
  const offset = tank.w / 2 + r + 4;
  const bx = tank.x + DX[tank.dir] * offset;
  const by = tank.y + DY[tank.dir] * offset;
  bullets.push({
    x: bx,
    y: by,
    dir: tank.dir,
    speed: 7,
    owner: tank.owner,
    r,
    alive: true,
  });
}

function updateBullets() {
  for (const b of bullets) {
    if (!b.alive) continue;
    b.x += DX[b.dir] * b.speed;
    b.y += DY[b.dir] * b.speed;

    if (b.x < 0 || b.x > WIDTH || b.y < 0 || b.y > HEIGHT) {
      b.alive = false;
      continue;
    }

    const tx = Math.floor(b.x / TILE);
    const ty = Math.floor(b.y / TILE);
    if (inBounds(tx, ty)) {
      const tile = map[ty][tx];
      if (tile === TILE_BRICK) {
        map[ty][tx] = TILE_EMPTY;
        b.alive = false;
        createParticles(b.x, b.y, '#b45309', 6);
        shake = 4;
        continue;
      } else if (tile === TILE_STEEL) {
        b.alive = false;
        createParticles(b.x, b.y, '#64748b', 3);
        continue;
      }
    }

    for (const tank of [player, ...enemies]) {
      if (!tank.alive || b.owner === tank.owner) continue;
      const rect = getRect(tank);
      if (b.x > rect.x && b.x < rect.x + rect.w && b.y > rect.y && b.y < rect.y + rect.h) {
        b.alive = false;
        hitTank(tank);
        break;
      }
    }
  }

  bullets = bullets.filter(b => b.alive);
}

function hitTank(tank) {
  if (tank.invulnerable > 0) return;
  tank.hp--;
  createParticles(tank.x, tank.y, tank.color, 10);
  shake = 6;
  if (tank.hp <= 0) {
    tank.alive = false;
    createParticles(tank.x, tank.y, '#fbbf24', 24);
    if (tank.owner === 'enemy') {
      score += 100;
    } else {
      state = 'gameover';
      showOverlay('游戏结束', `最终得分: ${score}`, '重新开始');
    }
  } else if (tank.owner === 'player') {
    tank.invulnerable = 90;
  }
}

function createParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 20 + randInt(0, 20),
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

function updateParticles() {
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
    p.size *= 0.95;
  }
  particles = particles.filter(p => p.life > 0 && p.size > 0.5);
}

/* ---------- 绘制 ---------- */

function draw() {
  ctx.save();
  if (shake > 0) {
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    ctx.translate(sx, sy);
  }

  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawMap();
  drawTanks();
  drawBullets();
  drawParticles();
  ctx.restore();
}

function drawMap() {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const tile = map[y][x];
      const px = x * TILE;
      const py = y * TILE;
      if (tile === TILE_STEEL) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
      } else if (tile === TILE_BRICK) {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + TILE / 2, py + 4);
        ctx.lineTo(px + TILE / 2, py + TILE - 4);
        ctx.moveTo(px + 4, py + TILE / 2);
        ctx.lineTo(px + TILE - 4, py + TILE / 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#020617';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, TILE, TILE);
      }
    }
  }
}

function drawTanks() {
  for (const tank of [player, ...enemies]) {
    if (!tank.alive) continue;
    if (tank.invulnerable > 0 && Math.floor(Date.now() / 80) % 2 === 0) continue;

    const rect = getRect(tank);
    ctx.save();
    ctx.translate(tank.x, tank.y);

    // 履带
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-tank.w / 2, -tank.h / 2, tank.w, tank.h);

    // 车身
    ctx.fillStyle = tank.color;
    ctx.fillRect(-tank.w / 2 + 3, -tank.h / 2 + 3, tank.w - 6, tank.h - 6);

    // 炮塔
    ctx.fillStyle = tank.owner === 'player' ? '#22c55e' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 0, tank.w / 4, 0, Math.PI * 2);
    ctx.fill();

    // 炮管
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(DX[tank.dir] * tank.w / 2, DY[tank.dir] * tank.h / 2);
    ctx.stroke();

    ctx.restore();
  }
}

function drawBullets() {
  for (const b of bullets) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / 30);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---------- UI 控制 ---------- */

function updateHUD() {
  SCORE_EL.textContent = score;
  LIVES_EL.textContent = player ? Math.max(0, player.hp) : 0;
  ENEMY_COUNT_EL.textContent = enemies.filter(e => e.alive).length;
}

function showOverlay(title, desc, btnText) {
  TITLE.textContent = title;
  DESC.textContent = desc;
  BTN.textContent = btnText;
  SCORE_P.textContent = `得分: ${score}`;
  SCORE_P.classList.remove('hidden');
  OVERLAY.classList.remove('hidden');
  HUD.classList.add('hidden');
}

function hideOverlay() {
  OVERLAY.classList.add('hidden');
  HUD.classList.remove('hidden');
}

BTN.addEventListener('click', () => {
  initGame();
  state = 'playing';
  hideOverlay();
});

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
    e.preventDefault();
  }
  keys[e.code] = true;
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

/* ---------- 主循环 ---------- */

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

initGame();
updateHUD();
loop();
