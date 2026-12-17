export const types = [
  {
    name: 'БАРС-7',
    role: 'Средний танк',
    hp: 1050,
    speed: 8,
    damage: 270,
    penetration: 158,
    hull: { front: 124, side: 64, rear: 32, roof: 22 },
    turret: { front: 142, side: 76, rear: 38, roof: 24 },
    turretWidth: 3.56,
    turretHeight: 0.97,
    reload: 2.1,
    turn: 0.88,
    barrel: 5.94,
    paint: 0x758676,
  },
  {
    name: 'КОРШУН',
    role: 'Лёгкий танк',
    hp: 750,
    speed: 11,
    damage: 190,
    penetration: 110,
    hull: { front: 76, side: 40, rear: 22, roof: 14 },
    turret: { front: 86, side: 46, rear: 24, roof: 16 },
    turretWidth: 2.85,
    turretHeight: 0.73,
    reload: 1.45,
    turn: 1.16,
    barrel: 4.8,
    paint: 0x829c99,
  },
  {
    name: 'ГРАНИТ',
    role: 'Тяжёлый танк',
    hp: 1450,
    speed: 5.8,
    damage: 410,
    penetration: 220,
    hull: { front: 182, side: 92, rear: 44, roof: 30 },
    turret: { front: 208, side: 105, rear: 52, roof: 34 },
    turretWidth: 3.92,
    turretHeight: 1.13,
    reload: 3.3,
    turn: 0.63,
    barrel: 5.55,
    paint: 0x879057,
  },
]
export const extent = 160,
  goal = 10,
  duration = 180,
  radius = 2.25
export const minPitch = (-10 * Math.PI) / 180,
  maxPitch = (28 * Math.PI) / 180
export const gravity = 9.81,
  shellSpeed = 165,
  gunHeight = 2.731,
  pivot = 1.5
// The starting sight setting is zeroed for the centre lane, without locking onto targets.
export const zeroPitch = 0.042
export const ricochetAngle = 65
const grazingCos = Math.cos((ricochetAngle * Math.PI) / 180)
export const clamp = (x, l, h) => Math.min(h, Math.max(l, x))
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export const blocks = []
for (const s of [-1, 1]) {
  for (const [x, z, w, d, h, kind] of [
    [-16, 31, 13, 7, 5],
    [28, 33, 12, 5, 4, 'depot'],
    [45, 16, 6, 12, 6],
    [-36, 9, 10, 7, 4, 'depot'],
    [9, 12, 9, 7, 3.8],
    [-20, 2, 6, 13, 5],
    [-44, 40, 5, 6, 3],
    [26, 16, 6, 5, 3, 'crate'],
    [-42, 105, 22, 14, 8],
    [35, 115, 15, 8, 5, 'depot'],
    [96, 95, 24, 16, 7],
    [-114, 117, 18, 8, 5, 'depot'],
    [137, 61, 14, 24, 9],
    [-130, 53, 12, 14, 6],
    [16, 76, 14, 11, 6],
    [-29, 65, 12, 8, 4, 'crate'],
    [-73, 79, 10, 18, 7],
    [64, 56, 20, 10, 5, 'depot'],
    [-87, 30, 18, 14, 8],
    [109, 27, 16, 10, 5, 'depot'],
    [69, 2, 14, 13, 6],
    [-54, 140, 13, 9, 5],
    [109, 143, 12, 6, 4, 'crate'],
  ])
    blocks.push({ x: x * s, z: z * s, w, d, h, kind })
}

export function createGame(roster = []) {
  const tanks = Array.from({ length: 6 }, (_, i) => {
    const player = roster[i],
      team = i % 2,
      type = player?.type ?? [0, 0, 1, 1, 2, 2][i]
    const tank = {
      id: player?.id ?? null,
      name: player?.name ?? ['Рысь', 'Буран', 'Ветер', 'Шторм', 'Скала', 'Гром'][i],
      i,
      team,
      type,
      kills: 0,
      damage: 0,
      deaths: 0,
    }
    spawn(tank)
    return tank
  })
  return { tanks, time: duration, score: [0, 0], over: false, shells: [], events: [], serial: 0 }
}
function spawn(t) {
  const sign = t.team ? -1 : 1,
    yaw = t.team ? Math.PI : 0
  Object.assign(t, {
    x: [0, -83, 72][t.i >> 1] * sign,
    z: 130 * sign,
    yaw,
    aim: yaw,
    pitch: zeroPitch,
    steering: 0,
    route: null,
    flank: 0,
    hp: types[t.type].hp,
    v: 0,
    dead: 0,
    shield: 2.5,
    cool: 0,
    bump: 0,
  })
}

// Distance along a unit ray to the first solid surface.
export function wall(x, z, dx, dz) {
  dx = dx || 1e-10
  dz = dz || 1e-10
  let best = Math.min((Math.sign(dx) * extent - x) / dx, (Math.sign(dz) * extent - z) / dz)
  for (const b of blocks) {
    const u = (b.x - x) / dx,
      v = (b.z - z) / dz,
      w = b.w / 2 / Math.abs(dx),
      d = b.d / 2 / Math.abs(dz)
    const near = Math.max(u - w, v - d, 0)
    if (near <= Math.min(u + w, v + d)) best = Math.min(best, near)
  }
  return best
}
function sight(game, t, angle) {
  const dx = Math.sin(angle),
    dz = -Math.cos(angle)
  let length = wall(t.x, t.z, dx, dz),
    target = null
  for (const b of game.tanks) {
    if (b === t || b.dead) continue
    const x = b.x - t.x,
      z = b.z - t.z,
      along = x * dx + z * dz,
      side = x * dz - z * dx
    if (along < 0 || Math.abs(side) > radius) continue
    const hit = along - Math.sqrt(radius * radius - side * side)
    if (hit < length) {
      length = hit
      target = b
    }
  }
  return { target, length, x: t.x + dx * length, z: t.z + dz * length }
}

// Intersect the horizontal travel intervals with the vertical parabola.
// The first intersection can be a side or the roof, even between simulation ticks.
function boxTime(s, x, z, vx, vz, w, d, height, limit, acceleration) {
  const tx = x / vx,
    tz = z / vz
  const rx = w / Math.abs(vx),
    rz = d / Math.abs(vz)
  let near = Math.max(0, tx - rx, tz - rz)
  const far = Math.min(limit, tx + rx, tz + rz)
  if (near > far) return Infinity
  if (s.y + near * (s.vy - (acceleration * near) / 2) > height) {
    if (!acceleration) {
      if (s.vy >= 0) return Infinity
      near = (height - s.y) / s.vy
    } else {
      near = (s.vy + Math.sqrt(s.vy * s.vy + 2 * acceleration * (s.y - height))) / acceleration
    }
  }
  return near <= far ? near : Infinity
}
// Test the body and turret in their own frames. Retain the struck face in world space.
function plateContact(s, b, part, limit, acceleration) {
  const turret = part === 'turret'
  const yaw = turret ? b.aim : b.yaw
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  const dx = b.x - s.x,
    dz = b.z - s.z
  const x = dx * cos + dz * sin,
    z = dz * cos - dx * sin
  const vx = s.vx * cos + s.vz * sin || 1e-10,
    vz = s.vz * cos - s.vx * sin || 1e-10
  const spec = types[b.type]
  const w = turret ? spec.turretWidth / 2 : radius,
    d = turret ? 1.83 : 3.2
  const height = turret ? 2.24 + spec.turretHeight : 1.92
  const time = boxTime(s, x, z, vx, vz, w, d, height, limit, acceleration)
  if (!Number.isFinite(time)) return null
  const y = s.y + time * (s.vy - (acceleration * time) / 2)
  if (turret && y < 1.92) return null
  const localX = vx * time - x,
    localZ = vz * time - z
  // Clip the upper nose to the sloping front plate. The gap to this
  // plane is quadratic in time because the projectile is falling.
  const slope = 1.8
  const gap = localZ + d - slope * (y - 1.42)
  if (!turret && gap < 0) {
    const speed = vz - slope * (s.vy - acceleration * time)
    if (!acceleration && speed <= 0) return null
    const root = Math.sqrt(speed * speed - 2 * slope * acceleration * gap)
    const extra = speed >= 0 ? (-2 * gap) / (speed + root) : (root - speed) / (slope * acceleration)
    const entry = time + extra
    if (entry > limit || Math.abs(localX + vx * extra) > w || Math.abs(localZ + vz * extra) > d)
      return null
    const length = Math.hypot(1, slope)
    return { time: entry, part, face: 'front', nx: sin / length, ny: slope / length, nz: -cos / length }
  }
  if (Math.abs(y - height) < 1e-6) return { time, part, face: 'roof', nx: 0, ny: 1, nz: 0 }
  if (Math.abs(localX) - w > Math.abs(localZ) - d) {
    const side = Math.sign(localX)
    return { time, part, face: 'side', nx: side * cos, ny: 0, nz: side * sin }
  }
  const end = Math.sign(localZ)
  return { time, part, face: end < 0 ? 'front' : 'rear', nx: -end * sin, ny: 0, nz: end * cos }
}

// Use the velocity at contact (including shell drop), not the direction at launch.
function resolveArmor(game, s, b, plate) {
  const shooter = game.tanks[s.i]
  if (!b || b.team === shooter.team || b.shield > 0) return null
  const { nx, ny, nz, face, part } = plate
  const dot = s.vx * nx + s.vy * ny + s.vz * nz
  const cosine = clamp(-dot / Math.hypot(s.vx, s.vy, s.vz), 0, 1)
  const angle = (Math.acos(cosine) * 180) / Math.PI
  const gun = types[shooter.type]
  const bounced = s.bouncedFrom != null
  const penetration = gun.penetration * (bounced ? 0.48 : 1)
  const thickness = types[b.type][part][face]
  const result = { part, face, angle: Math.floor(angle + 1e-8), dmg: 0 }
  if (cosine <= grazingCos && !bounced) return { ...result, outcome: 'ricochet' }
  if (cosine <= grazingCos || penetration * cosine < thickness) return { ...result, outcome: 'blocked' }
  const resistance = thickness / (penetration * cosine)
  const damage = gun.damage * (bounced ? 0.55 : 1) * clamp(1.5 - 1.08 * resistance, 0.42, 1.32)
  return { ...result, outcome: 'penetrated', dmg: Math.min(b.hp, Math.round(damage)) }
}

function advance(game, s, dt, acceleration = gravity) {
  const vx = s.vx || 1e-10,
    vz = s.vz || 1e-10
  const edge = Math.min((Math.sign(vx) * extent - s.x) / vx, (Math.sign(vz) * extent - s.z) / vz)
  const ground = acceleration
    ? (s.vy + Math.sqrt(s.vy * s.vy + 2 * acceleration * s.y)) / acceleration
    : Infinity
  let end = Math.min(edge, ground),
    target = null,
    plate = null
  for (const b of blocks) {
    const time = boxTime(
      s,
      b.x - s.x,
      b.z - s.z,
      vx,
      vz,
      b.w / 2,
      b.d / 2,
      b.h,
      Math.min(dt, end),
      acceleration
    )
    if (time < end) end = time
  }
  for (const b of game.tanks) {
    if (b.i === s.i || b.i === s.bouncedFrom || b.dead) continue
    const x = b.x - s.x,
      z = b.z - s.z
    if (Math.abs(x) > Math.abs(vx) * dt + 5 || Math.abs(z) > Math.abs(vz) * dt + 5) continue
    for (const part of ['hull', 'turret']) {
      const contact = plateContact(s, b, part, Math.min(dt, end), acceleration)
      if (contact && contact.time < end) {
        end = contact.time
        target = b
        plate = contact
      }
    }
  }
  const step = Math.min(end, dt)
  s.x += s.vx * step
  s.z += s.vz * step
  s.y = Math.max(0, s.y + step * (s.vy - (acceleration * step) / 2))
  s.vy -= acceleration * step
  if (end <= dt)
    return { target, edge: end === edge, time: step, plate, armor: resolveArmor(game, s, target, plate) }
}

function launch(game, t, angle, pitch) {
  const dx = Math.sin(angle),
    dz = -Math.cos(angle),
    speed = shellSpeed * Math.cos(pitch)
  const s = {
    i: t.i,
    age: 0,
    x: t.x + dx * pivot,
    y: gunHeight,
    z: t.z + dz * pivot,
    vx: speed * dx,
    vy: shellSpeed * Math.sin(pitch),
    vz: speed * dz,
  }
  // Sweep up to the muzzle first so that a protruding barrel cannot shoot through cover.
  const obstruction = advance(game, s, (types[t.type].barrel - pivot) / shellSpeed, 0)
  return { s, obstruction }
}
export function trace(game, t, angle = t.aim, pitch = t.pitch) {
  const { s, obstruction } = launch(game, t, angle, pitch)
  const hit = obstruction ?? advance(game, s, 5)
  return { ...hit, x: s.x, y: s.y, z: s.z, length: distance(s, t) }
}
function event(g, data) {
  g.events.push({ n: ++g.serial, ...data })
  if (g.events.length > 16) g.events.shift()
}
function shoot(g, t) {
  t.cool = types[t.type].reload
  t.shield = 0
  const { s, obstruction } = launch(g, t, t.aim, t.pitch)
  event(g, { kind: 'fire', i: t.i, x: s.x, y: s.y, z: s.z })
  if (!obstruction || impact(g, s, obstruction)) g.shells.push(s)
}
// A single deflection keeps the shell in flight with reduced speed and penetration.
function impact(g, s, { target: b, edge, plate, armor }) {
  if (edge) return false
  const t = g.tanks[s.i]
  const shot = { kind: 'impact', i: t.i, x: s.x, y: s.y, z: s.z, hit: -1, dmg: 0 }
  if (armor) Object.assign(shot, armor, { hit: b.i })
  if (!t.id && armor && !shot.dmg) t.flank = 6
  if (shot.outcome === 'ricochet') {
    const { nx, ny, nz } = plate
    const twiceDot = 2 * (s.vx * nx + s.vy * ny + s.vz * nz)
    s.vx = (s.vx - twiceDot * nx) * 0.67
    s.vy = (s.vy - twiceDot * ny) * 0.67
    s.vz = (s.vz - twiceDot * nz) * 0.67
    s.bouncedFrom = b.i
    s.age = 0
    shot.deflection = [s.vx, s.vy, s.vz]
    event(g, shot)
    return true
  }
  if (shot.dmg) {
    const dmg = shot.dmg
    b.hp -= dmg
    t.damage += dmg
    shot.kill = !b.hp
    if (!b.hp) {
      b.dead = 5
      b.deaths++
      b.v = 0
      t.kills++
      if (++g.score[t.team] >= goal) g.over = true
    }
  }
  event(g, shot)
  return false
}

function valid(x, z, pad = radius) {
  return (
    Math.max(Math.abs(x), Math.abs(z)) <= extent - pad &&
    !blocks.some((b) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad)
  )
}
// Find a route around cover, recalculated only while the target is hidden.
const grid = [],
  cells = new Map()
const key = (x, z) => x * 1024 + z
for (let x = 6 - extent; x < extent - 3; x += 5)
  for (let z = 6 - extent; z < extent - 3; z += 5)
    if (valid(x, z, 2.7)) {
      const p = { x, z, edges: [] }
      for (const k of [key(x - 5, z), key(x, z - 5)]) {
        const q = cells.get(k)
        if (q) {
          p.edges.push(q)
          q.edges.push(p)
        }
      }
      grid.push(p)
      cells.set(key(x, z), p)
    }
function path(t, b) {
  const nearest = (a) => {
    const snap = (n) => Math.round((n + extent - 6) / 5) * 5 + 6 - extent
    return (
      cells.get(key(snap(a.x), snap(a.z))) ??
      grid.reduce((p, q) => (distance(a, p) < distance(a, q) ? p : q))
    )
  }
  const start = nearest(t),
    end = nearest(b),
    prev = new Map([[start, null]]),
    queue = [start]
  for (const node of queue) {
    if (node === end) break
    for (const n of node.edges)
      if (!prev.has(n)) {
        prev.set(n, node)
        queue.push(n)
      }
  }
  let p = end
  while (prev.get(p) && prev.get(p) !== start) p = prev.get(p)
  return { x: p.x, z: p.z }
}
function ai(g, t, dt) {
  const enemies = g.tanks.filter((b) => b.team !== t.team && !b.dead)
  const priority = (b) =>
    distance(t, b) + (sight(g, t, bearing(t, b)).target === b ? 0 : 140) + (b.shield ? 20 : 0)
  const b = enemies.sort((a, b) => priority(a) - priority(b))[0]
  if (!b) return {}
  const a = bearing(t, b),
    clear = sight(g, t, a).target === b
  if (!clear && (!t.route || t.route.until > g.time || distance(t, t.route) < 1.9))
    t.route = { ...path(t, b), until: g.time - 0.8 }
  const flank = clear && t.flank > 0
  const move = clear ? a + (flank ? (t.i % 2 ? 1 : -1) * 0.92 : 0) : bearing(t, t.route)
  const lead = (b.v * distance(t, b)) / shellSpeed
  const future = { x: b.x + lead * Math.sin(b.yaw), z: b.z - lead * Math.cos(b.yaw) }
  const range = Math.max(1, distance(t, future) - pivot)
  const flight = Math.max(0, range - types[t.type].barrel + pivot) / shellSpeed
  const height = 1.3 + 0.38 * Math.sin(t.i + g.time * 0.74)
  const pitch = Math.atan2(height - gunHeight + (gravity * flight * flight) / 2, range)
  const drift = Math.sin(g.time * 1.6 + t.i * 5) * 0.014
  const aim = t.aim + clamp(wrap(bearing(t, future) + drift - t.aim), -1.6 * dt, 1.6 * dt)
  const turn = wrap(move - t.yaw)
  const fire = clear && !b.shield && Math.abs(wrap(aim - a)) < 0.055 && t.cool < -0.55
  return {
    aim,
    pitch,
    turn: turn * 3,
    drive:
      t.bump > 0.15
        ? -0.55
        : Math.abs(turn) > 1
          ? 0
          : clear && !flank && distance(t, b) < [130, 90, 160][t.type]
            ? 0
            : 0.85,
    fire,
  }
}
export function tick(g, inputs, dt) {
  if (g.over) return
  g.time = Math.max(0, g.time - dt)
  for (const t of g.tanks) {
    if (t.dead) {
      t.dead -= dt
      if (t.dead <= 0) spawn(t)
      continue
    }
    const spec = types[t.type],
      control = t.id ? (inputs.get(t.id) ?? {}) : ai(g, t, dt)
    t.cool -= dt
    t.shield = Math.max(0, t.shield - dt)
    t.bump = Math.max(0, t.bump - dt)
    t.flank = Math.max(0, t.flank - dt)
    if (Number.isFinite(control.aim)) t.aim = wrap(control.aim)
    if (Number.isFinite(control.pitch)) t.pitch = clamp(control.pitch, minPitch, maxPitch)
    t.steering += (clamp(control.turn || 0, -1, 1) - t.steering) * Math.min(1, dt * 4)
    t.yaw = wrap(t.yaw + t.steering * spec.turn * (1 - (0.28 * Math.abs(t.v)) / spec.speed) * dt)
    const desired = clamp(control.drive || 0, -0.48, 1) * spec.speed
    const braking = desired * t.v <= 0 || Math.abs(desired) < Math.abs(t.v)
    const change = spec.speed * dt * (braking ? 1.05 : 0.39)
    t.v += clamp(desired - t.v, -change, change)
    const x = t.x + Math.sin(t.yaw) * t.v * dt,
      z = t.z - Math.cos(t.yaw) * t.v * dt
    const free = (x, z) =>
      valid(x, z) &&
      !g.tanks.some(
        (b) => b !== t && !b.dead && Math.hypot(x - b.x, z - b.z) < Math.min(4.6, distance(t, b))
      )
    if (free(x, t.z)) t.x = x
    if (free(t.x, z)) t.z = z
    if ((x !== t.x || z !== t.z) && Math.abs(t.v) > 3) {
      t.bump = 0.38
      t.v *= 0.42
    }
    if ((control.fire || control.tap) && t.cool <= 0) shoot(g, t)
    if (control.tap) control.tap = false
    if (g.over) break
  }
  for (let i = g.shells.length - 1; i >= 0 && !g.over; i--) {
    const shell = g.shells[i]
    let remaining = dt
    while (remaining > 0) {
      const hit = advance(g, shell, remaining)
      if (!hit) {
        shell.age += remaining
        break
      }
      if (!impact(g, shell, hit)) {
        g.shells.splice(i, 1)
        break
      }
      remaining -= hit.time
    }
  }
  if (!g.time) g.over = true
}
