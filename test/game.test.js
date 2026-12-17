import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createGame,
  tick,
  trace,
  types,
  goal,
  extent,
  radius,
  blocks,
  gravity,
  minPitch,
  maxPitch,
  zeroPitch,
  ricochetAngle,
  shellSpeed,
} from '../src/game.js'

const dt = 1 / 60
function match() {
  const game = createGame(Array.from({ length: 6 }, (_, i) => ({ id: String(i), type: 0 })))
  for (const t of game.tanks) t.shield = 0
  return game
}
function run(game, seconds, input = {}) {
  const controls = new Map([['0', input]])
  for (let n = 0; n < seconds * 60; n++) tick(game, controls, dt)
}

test('Spawn protection, reload, armour and friendly fire', () => {
  const game = match(),
    [a, b, c] = game.tanks
  b.shield = 2
  run(game, 1.8, { fire: true })
  assert.equal(b.hp, types[0].hp)
  assert.deepEqual(
    game.events.map((e) => e.kind),
    ['fire', 'impact']
  )
  run(game, 2.1, { fire: true })
  assert.equal(game.events.filter((e) => e.kind === 'fire').length, 2)
  const front = types[0].hp - b.hp
  assert.ok(front > 0 && front < types[0].damage)
  b.yaw = 0
  b.aim = 0
  run(game, 2.1, { fire: true })
  assert.ok(game.events.at(-1).dmg > types[0].damage)
  c.x = 0
  c.z = -120
  assert.equal(trace(game, a).target, c)
  run(game, 2.1, { fire: true })
  assert.equal(c.hp, types[0].hp)
  assert.equal(game.events.at(-1).dmg, 0)
})
test('Cover blocks shells and movement', () => {
  const game = match(),
    [a, b] = game.tanks
  const cover = blocks.find((b) => b.x === -16 && b.z > 0)
  a.z = 48
  a.x = b.x = cover.x
  assert.equal(trace(game, a).target, null)
  run(game, 5, { fire: true, drive: 1 })
  assert.equal(b.hp, types[0].hp)
  assert.ok(a.z >= cover.z + cover.d / 2 + radius)
  assert.ok(a.z < 38)
})
test('A destroyed tank respawns, team reaches the goal only once', () => {
  const game = match(),
    [a, b] = game.tanks
  b.hp = 15
  run(game, 1.75, { fire: true })
  assert.equal(a.kills, 1)
  assert.equal(a.damage, 15)
  assert.equal(b.hp, 0)
  run(game, 5)
  assert.equal(b.hp, types[0].hp)
  assert.ok(b.shield > 0)
  game.score[0] = goal - 1
  b.hp = 1
  b.shield = 0
  run(game, 1.75, { fire: true })
  assert.ok(game.over)
  assert.equal(game.score[0], goal)
  const result = structuredClone(game)
  run(game, 5, { fire: true })
  assert.deepEqual(game, result)
})
test('Timer stops a tied match', () => {
  const game = match()
  game.time = 0.01
  run(game, 1)
  assert.ok(game.over)
  assert.equal(game.time, 0)
  assert.deepEqual(game.score, [0, 0])
})

test('Hull armor depends on the face, slope, angle and gun, independently of turret yaw', () => {
  const game = match(),
    [a, b] = game.tanks
  b.z = 30
  const inspect = (yaw, pitch = 0.001) => {
    b.yaw = yaw
    return trace(game, a, 0, pitch).armor
  }
  const front = inspect(Math.PI),
    side = inspect(Math.PI / 2),
    rear = inspect(0)
  assert.deepEqual([front.face, side.face, rear.face], ['front', 'side', 'rear'])
  assert.equal(front.part, 'hull')
  assert.ok(front.dmg < side.dmg && side.dmg < rear.dmg && rear.dmg > 1.9 * front.dmg)
  assert.ok(inspect(Math.PI + 0.5).dmg < front.dmg)
  const upper = inspect(Math.PI, 0.005)
  assert.equal(upper.outcome, 'blocked')
  assert.ok(upper.angle > front.angle && upper.dmg === 0)
  const slope = inspect(Math.PI + 0.68, 0.005)
  assert.equal(slope.outcome, 'ricochet')
  assert.ok(slope.angle >= ricochetAngle)
  run(game, 0.62, { fire: true, pitch: 0.005 })
  assert.equal(game.events.at(-1).outcome, 'ricochet')
  assert.ok(game.shells[0].vy > 0)
  assert.equal(b.hp, types[0].hp)
  a.type = 1
  assert.equal(inspect(Math.PI).outcome, 'blocked')
  assert.equal(inspect(0).outcome, 'penetrated')
})

test('A hull turn does not expose the rear of a forward-facing turret', () => {
  const game = match(),
    [a, b] = game.tanks
  b.yaw = 0
  const front = trace(game, a).armor
  assert.equal(front.part, 'turret')
  assert.equal(front.face, 'front')
  b.aim = 0
  const rear = trace(game, a).armor
  assert.equal(rear.face, 'rear')
  assert.ok(rear.dmg > 2 * front.dmg)
  b.aim = Math.PI
  b.type = 2
  run(game, 1.8, { fire: true })
  assert.equal(game.events.at(-1).outcome, 'blocked')
  assert.equal(game.shells.length, 0)
  assert.equal(a.damage, 0)
})

test('Grazing shot reflects once, retains less speed, and can hit a second tank after migration', () => {
  const game = match(),
    [a, b, , other] = game.tanks
  Object.assign(b, { x: -2.25, z: 30, yaw: Math.PI + Math.PI / 12 })
  Object.assign(other, { x: 5, z: 21.64, yaw: Math.PI / 6 })
  const prediction = trace(game, a, 0, 0.001)
  assert.equal(prediction.armor.outcome, 'ricochet')
  assert.equal(prediction.armor.face, 'side')
  assert.equal(prediction.armor.angle, 75)
  run(game, 35 / 60, { fire: true, pitch: 0.001 })
  const shell = game.shells[0]
  assert.ok(shell.vx > 0 && shell.vz < 0)
  assert.ok(Math.hypot(shell.vx, shell.vy, shell.vz) < 0.7 * shellSpeed)
  assert.equal(shell.bouncedFrom, b.i)
  assert.equal(b.hp, types[0].hp)
  assert.equal(a.damage, 0)
  assert.ok(Math.abs(prediction.z - game.events.at(-1).z) < 1e-6)
  const migrated = JSON.parse(JSON.stringify(game))
  for (const g of [game, migrated]) {
    run(g, 0.5)
    assert.equal(g.shells.length, 0)
    assert.equal(g.events.filter((e) => e.outcome === 'ricochet').length, 1)
    const hit = g.events.at(-1)
    assert.equal(hit.hit, other.i)
    assert.equal(hit.outcome, 'penetrated')
    assert.ok(hit.dmg > 0 && hit.dmg < types[0].damage)
    assert.equal(g.tanks[0].damage, hit.dmg)
  }
  assert.deepEqual(migrated.events, game.events)
})
test('Bot match stays in bounds, survives state transfer and finishes', () => {
  let game = createGame([{ id: 'me', type: 1 }])
  const inputs = new Map()
  for (let i = 0; i < 60 * 181 && !game.over; i++) {
    tick(game, inputs, dt)
    if (i === 600) game = JSON.parse(JSON.stringify(game))
    for (const t of game.tanks) {
      assert.ok(Math.max(Math.abs(t.x), Math.abs(t.z)) <= extent - radius)
      assert.ok(t.hp >= 0 && t.hp <= types[t.type].hp)
    }
  }
  assert.ok(game.over && game.serial > 10)
  assert.ok(Math.max(...game.score) === goal || game.time === 0)
  assert.ok(game.events.length <= 16)
})

test('A 260 m shot climbs, falls, survives host migration and strikes at the predicted position', () => {
  const game = match(),
    [a, b] = game.tanks
  const prediction = trace(game, a)
  assert.equal(a.pitch, zeroPitch)
  assert.equal(prediction.target, b)
  run(game, 0.5, { fire: true })
  const shell = game.shells[0]
  assert.ok(shell.y > game.events[0].y && shell.vy > 0)
  assert.ok(Math.abs(shell.y - (game.events[0].y + shell.vy * 0.5 + (gravity * 0.5 * 0.5) / 2)) < 1e-8)
  const migrated = JSON.parse(JSON.stringify(game))
  for (const g of [game, migrated]) {
    run(g, 0.8, { aim: Math.PI, pitch: minPitch })
    assert.ok(g.shells[0].vy < 0)
    assert.equal(g.tanks[1].hp, types[0].hp)
    run(g, 0.4)
    const impact = g.events.at(-1)
    assert.equal(impact.hit, 1)
    assert.ok(g.tanks[1].hp < types[0].hp)
    for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(impact[axis] - prediction[axis]) < 1e-6)
  }
  assert.deepEqual(game.events, migrated.events)
})
test('A moving target can evade a shell and a high shot clears the map', () => {
  const game = match(),
    [a, b] = game.tanks
  b.yaw = Math.PI / 2
  const inputs = new Map([
    ['0', { fire: true }],
    ['1', { drive: 1 }],
  ])
  for (let i = 0; i < 120; i++) tick(game, inputs, dt)
  assert.ok(b.x > 5)
  assert.equal(b.hp, types[0].hp)
  assert.equal(game.shells.length, 0)
  assert.ok(trace(game, a, 0, maxPitch).edge)
  const low = trace(game, a, 0, minPitch)
  assert.ok(low.length < 20 && low.y < 1e-8)
})
test('Roof collision, point blank obstruction and firing over cover', () => {
  const game = match(),
    a = game.tanks[0]
  a.x = -16
  a.z = 130
  const cover = blocks.find((b) => b.x === -16 && b.z === -76)
  const p = trace(game, a, 0, 0.0513)
  assert.ok(Math.abs(p.y - cover.h) < 1e-6)
  assert.ok(Math.abs(p.z - cover.z) < cover.d / 2)
  run(game, 1.4, { fire: true, pitch: 0.0513 })
  assert.ok(Math.abs(game.events.at(-1).y - cover.h) < 1e-6)
  assert.ok(trace(game, a, 0, 0.095).length > 110)
  a.z = 37
  assert.ok(trace(game, a, 0, 0).length < 3)
})
test('Weight limits acceleration, braking and reverse speed, independently of turret rotation', () => {
  const game = match(),
    a = game.tanks[0]
  run(game, 0.5, { drive: 1, aim: 20 * Math.PI + 0.2, pitch: 5 })
  assert.ok(a.v > 0 && a.v < 2)
  assert.ok(Math.abs(a.aim - 0.2) < 1e-8)
  assert.equal(a.pitch, maxPitch)
  assert.equal(a.yaw, 0)
  run(game, 3, { drive: 1 })
  assert.equal(a.v, 8)
  run(game, 0.25)
  assert.ok(a.v > 0 && a.v < 8)
  run(game, 3, { drive: -1, pitch: -2 })
  assert.equal(a.pitch, minPitch)
  assert.ok(a.v < 0 && a.v >= -4)
})
