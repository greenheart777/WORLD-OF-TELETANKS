import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { types, pivot, gunHeight } from './game.js'

export const solid = new T.MeshLambertMaterial({
  vertexColors: true,
  flatShading: true,
  side: T.DoubleSide,
})
const unlit = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
export function batch(material = solid) {
  const shapes = []
  function add(geo, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    g.computeVertexNormals()
    const rgb = new T.Color(c),
      colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    shapes.push(g)
  }
  function box(c, x, y, z, w, h, d, ...rot) {
    add(new T.BoxGeometry(w, h, d), c, x, y, z, ...rot)
  }
  function drum(c, x, y, z, r, h, n = 12, rx = 0, rz = 0, top = r) {
    add(new T.CylinderGeometry(top, r, h, n), c, x, y, z, rx, 0, rz)
  }
  // Bevelled armour with independent upper and lower profiles.
  function plate(c, x, y, z, w, h, d, cut = 0.18, taper = 0.88, offset = 0) {
    const a = w / 2,
      b = d / 2,
      k = Math.min(cut, a, b)
    const ring = [
      [-a + k, -b],
      [a - k, -b],
      [a, -b + k],
      [a, b - k],
      [a - k, b],
      [-a + k, b],
      [-a, b - k],
      [-a, -b + k],
    ]
    const vs = []
    for (const f of [0, 1])
      for (const [u, v] of ring)
        vs.push(u * (f ? taper : 1), h * (f - 0.5), v * (f ? taper : 1) + offset * f)
    const idx = []
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      idx.push(i, i + 8, j, j, i + 8, j + 8)
      if (i > 0 && i < 7) idx.push(0, i, j, 8, j + 8, i + 8)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vs, 3))
    g.setIndex(idx)
    add(g, c, x, y, z)
  }
  function mesh() {
    const m = new T.Mesh(mergeGeometries(shapes), material)
    m.castShadow = m.receiveShadow = material === solid
    return m
  }
  return { add, box, plate, drum, mesh }
}
const dark = 0x252731,
  black = 0x141923,
  steel = 0x505054,
  bolt = 0x99938c,
  cream = 0xffefce
const models = new Map()
function buildTank(type, team) {
  const base = types[type].paint
  const shade = new T.Color(base).multiplyScalar(0.55),
    pale = new T.Color(base).multiplyScalar(1.16)
  const trim = team ? 0xd33c22 : cream
  const hull = batch(),
    top = batch(),
    light = batch(unlit)
  const { box, plate, drum } = hull,
    half = Math.PI / 2
  // Suspension, track plates, hubs and drive sprockets.
  box(black, 0, 0.92, 0, 3.55, 0.93, 5.75)
  plate(shade, 0, 1.18, 0, 3.62, 0.8, 6.12, 0.42, 1.05)
  for (const s of [-1, 1]) {
    const x = s * 1.67
    box(black, x, 0.76, 0, 0.88, 1.13, 5.2)
    for (let i = 0; i < 7; i++) {
      const z = (i - 3) * 0.875,
        y = i === 0 || i === 6 ? 0.87 : 0.65
      drum(dark, x, y, z, 0.54, 0.91, 14, 0, half)
      drum(steel, x + s * 0.47, y, z, 0.412, 0.07, 12, 0, half)
      drum(black, x + s * 0.512, y, z, 0.34, 0.06, 12, 0, half)
      drum(i % 2 ? shade : base, x + s * 0.55, y, z, 0.28, 0.05, 12, 0, half)
      drum(steel, x + s * 0.59, y, z, 0.148, 0.06, 8, 0, half)
      for (let j = 0; j < 6; j++)
        drum(
          bolt,
          x + s * 0.581,
          y + 0.215 * Math.cos(j * 1.047),
          z + 0.215 * Math.sin(j * 1.047),
          0.03,
          0.024,
          5,
          0,
          half
        )
    }
    function tread(y, z, angle, i) {
      box(i % 2 ? dark : 0x363539, x, y, z, 1.09, 0.185, 0.294, angle)
      box(steel, x, y - 0.109 * Math.cos(angle), z - 0.109 * Math.sin(angle), 0.98, 0.068, 0.072, angle)
      box(0x736962, x + s * 0.535, y, z, 0.082, 0.14, 0.12, angle)
    }
    for (let i = 0; i < 17; i++) tread(0.126, (i - 8) * 0.29, 0, i)
    for (const f of [-1, 1])
      for (let i = 1; i <= 7; i++) {
        const a = i * 0.34
        tread(0.9 - 0.774 * Math.cos(a), f * (2.32 + 0.774 * Math.sin(a)), -f * a, i)
      }
    box(dark, x, 1.51, 0, 1.25, 0.25, 6.64)
    box(shade, x, 1.66, 0, 1.24, 0.12, 6.56)
    box(base, x, 1.47, -3.35, 1.23, 0.16, 0.63, -0.52)
    for (let j = 0; j < 6; j++) {
      const z = (j - 2.5) * 1.02,
        color = j === 1 || j === 4 ? shade : base
      box(dark, s * 2.15, 1.37, z, 0.22, 0.71, 0.99)
      box(color, s * 2.27, 1.4, z, 0.15, 0.65, 0.95, 0, 0, -s * 0.13)
      box(pale, s * 2.27, 1.71, z, 0.14, 0.055, 0.95)
      for (const f of [-1, 1]) box(steel, s * 2.36, 1.56, z + f * 0.34, 0.045, 0.086, 0.085)
      if (j === 0 || j === 3) box(trim, s * 2.355, 1.4, z, 0.016, 0.65, 0.16, 0, 0, -s * 0.13)
    }
    box(dark, x, 1.81, -2.83, 0.56, 0.27, 0.39)
    for (const f of [-1, 1]) box(0xffdda0, x + 0.132 * f, 1.81, -3.04, 0.18, 0.13, 0.046)
    box(0xe83e20, x, 1.6, 3.29, 0.43, 0.14, 0.03)
    for (let i = 0; i < 9; i++) box(dark, s * 0.7, 1.91, 2.1 + i * 0.1, 1.01, 0.07, 0.058)
    drum(dark, s * 1.26, 1.038, -3.13, 0.14, 0.26, 8, half)
    box(steel, s * 1.28, 1.31, 3.2, 0.51, 0.42, 0.3)
  }
  plate(base, 0, 1.66, 0, 3.38, 0.49, 6.68, 0.37, 0.79, 0.19)
  box(shade, 0, 1.165, -3.102, 2.4, 0.51, 0.18, 0.27)
  box(dark, 0, 1.27, -3.25, 1.75, 0.28, 0.12, 0.32)
  for (let j = -4; j <= 4; j++) box(steel, j * 0.18, 1.27, -3.33, 0.115, 0.26, 0.054, 0.32)
  for (const s of [-1, 1]) {
    box(trim, s * 0.93, 1.675, -2.86, 0.16, 0.032, 1.16, -0.51)
    box(shade, s * 1.03, 1.95, -1.7, 0.45, 0.12, 0.45)
  }
  const heavy = type === 2,
    scout = type === 1
  const { turretWidth: width, turretHeight: height } = types[type]
  top.drum(dark, 0, 0.085, 0, 1.38, 0.24, 16)
  top.plate(shade, 0, 0.264, 0, width, 0.3, 3.59, 0.48, 0.99)
  top.plate(base, 0, 0.32 + height / 2, 0, width, height, 3.66, 0.56, 0.77, 0.13)
  const roof = 0.32 + height
  top.plate(pale, 0, roof, 0.12, width * 0.78, 0.09, 2.86, 0.35, 0.95)
  // Side armour, stowage boxes and recognition bands.
  for (const s of [-1, 1]) {
    const x = s * (width / 2 - 0.08)
    top.box(shade, x, 0.705, 0.78, 0.34, 0.72, 1.91, 0, 0, -s * 0.16)
    top.box(base, x + s * 0.085, 0.73, 0.77, 0.25, 0.68, 1.84, 0, 0, -s * 0.16)
    for (let j = 0; j < 2; j++)
      top.box(trim, x + s * 0.217, 0.73, 1.02 + j * 0.265, 0.024, 0.69, 0.15, 0, 0, -s * 0.16)
    if (type === 0) {
      for (const f of [-1, 1]) {
        top.box(
          cream,
          x + s * (0.24 + f * 0.024),
          0.735 + f * 0.15,
          0.723,
          0.027,
          0.065,
          0.244,
          0,
          0,
          -s * 0.16
        )
        top.box(cream, x + s * 0.24, 0.735, 0.723 + f * 0.092, 0.027, 0.31, 0.06, 0, 0, -s * 0.16)
      }
      top.box(cream, x + s * 0.264, 0.885, 0.419, 0.027, 0.065, 0.242, 0, 0, -s * 0.16)
      top.box(cream, x + s * 0.24, 0.727, 0.389, 0.027, 0.356, 0.075, -0.36, 0, -s * 0.16)
    }
    top.box(dark, x, 0.745, -0.68, 0.31, 0.63, 0.94, 0, s * 0.14, -s * 0.25)
    for (let j = 0; j < 3; j++)
      top.drum(steel, x + s * 0.18, 0.825, -0.92 + j * 0.23, 0.092, 0.52, 8, 0, -s * 0.81)
    top.box(shade, s * 0.94, 0.75, -1.47, 0.74, 0.72, 0.55, 0.31, s * 0.29)
    top.box(base, s * 0.94, 0.78, -1.57, 0.64, 0.65, 0.49, 0.31, s * 0.29)
    top.box(trim, s * 0.92, 0.8, -1.84, 0.151, 0.64, 0.022, 0.31, s * 0.29)
    top.box(dark, s * 0.88, 0.688, 1.79, 1.32, 0.68, 0.44)
    top.box(shade, s * 0.88, 0.732, 1.86, 1.22, 0.56, 0.43)
    for (const f of [-1, 1]) top.box(steel, s * 0.88 + f * 0.39, 0.732, 1.89, 0.084, 0.59, 0.45)
    // Aerials
    top.drum(dark, s * 0.98, roof + 0.1, 1.13, 0.083, 0.32, 8)
    const len = s > 0 ? 1.76 : 1.04
    top.drum(steel, s * 0.98, roof + 0.19 + len / 2, 1.13, 0.021, len, 5, 0.075, 0, 0.009)
  }
  top.drum(shade, 0.61, roof + 0.12, 0.23, 0.544, 0.2)
  top.drum(dark, 0.61, roof + 0.248, 0.23, 0.51, 0.103)
  top.drum(base, 0.61, roof + 0.345, 0.23, 0.55, 0.12)
  top.box(steel, 0.61, roof + 0.45, 0.23, 0.21, 0.122, 0.091)
  top.box(dark, -0.66, roof + 0.18, -0.21, 0.69, 0.375, 0.63)
  top.box(shade, -0.66, roof + 0.351, -0.21, 0.74, 0.106, 0.66)
  light.box(0x65faff, -0.66, roof + 0.174, -0.535, 0.5, 0.136, 0.04)
  light.box(0x71edff, 0.61, roof + 0.238, -0.28, 0.33, 0.09, 0.04)
  // A stepped gun barrel with a bored muzzle brake.
  const barrel = batch()
  const length = types[type].barrel,
    caliber = heavy ? 0.23 : scout ? 0.132 : 0.168
  const pipe = (c, start, end, r, r2 = r) =>
    barrel.drum(c, 0, 0, pivot - (start + end) / 2, r, end - start, 12, -half, 0, r2)
  top.plate(steel, 0, 0.774, -1.66, 1.22, 0.934, 0.96, 0.21, 0.8)
  pipe(dark, 1.94, 2.4, 0.465, 0.396)
  pipe(shade, 2.36, 3.04, 0.367, 0.312)
  pipe(steel, 3, length - 0.55, caliber + 0.042, caliber)
  pipe(base, 3.27, length - 1.09, caliber + 0.058, caliber + 0.026)
  pipe(team ? trim : 0xffae24, 3.52, 3.86, caliber + 0.06)
  pipe(dark, length - 0.88, length - 0.55, caliber + 0.048)
  pipe(steel, length - 0.63, length, caliber + 0.107)
  pipe(black, length, length + 0.016, caliber + 0.034)
  for (const s of [-1, 1])
    for (let j = 0; j < 3; j++)
      barrel.box(
        black,
        s * (caliber + 0.097),
        0,
        pivot - length + 0.146 + j * 0.154,
        0.024,
        0.205,
        0.079
      )
  const turret = new T.Group()
  turret.add(top.mesh(), light.mesh())
  turret.position.y = 1.92
  const gun = barrel.mesh()
  gun.name = 'barrel'
  gun.position.set(0, gunHeight - turret.position.y, -pivot)
  turret.add(gun)
  const body = hull.mesh()
  return { body, turret }
}
export function tankModel(type = 0, team = 0) {
  const key = type + team * 3
  if (!models.has(key)) models.set(key, buildTank(type, team))
  const parts = models.get(key)
  const root = new T.Group(),
    body = parts.body.clone(),
    turret = parts.turret.clone()
  root.add(body, turret)
  return { root, body, turret, gun: turret.getObjectByName('barrel') }
}
