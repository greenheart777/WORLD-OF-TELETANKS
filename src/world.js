import * as T from 'three'
import { batch } from './model.js'
import { blocks, extent } from './game.js'

let seed = 42984
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const range = (min, max) => min + (max - min) * rand()
const choose = (a) => a[Math.floor(rand() * a.length)]
export function setup(scene) {
  scene.fog = new T.FogExp2(0xffc19b, 0.012)
  scene.add(new T.HemisphereLight(0xfff6ff, 0xa99bbf, 1.51))
  const sun = new T.DirectionalLight(0xffe2b9, 3.05)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.bias = -0.00032
  sun.shadow.normalBias = 0.027
  scene.add(sun, sun.target)
  // Sky gradient and sun are rendered beyond the fog.
  const sky = new T.Mesh(
    new T.SphereGeometry(290, 40, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        float h=max(d.y,0.);
        vec3 c=mix(vec3(1.,.51,.274),vec3(1.,.79,.52),smoothstep(.0,.115,h));
        c=mix(c,vec3(.048,.321,.64),smoothstep(.036,.174,h));
        c=mix(c,vec3(.026,.12,.32),smoothstep(.36,.9,h));
        float r=distance(d,normalize(vec3(-.999,.132,.276)));
        c+=vec3(.8,.33,.13)*exp(-r*6.)+vec3(2.,2.,1.)*(1.-smoothstep(.047,.048,r));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    })
  )
  sky.renderOrder = -2
  scene.add(sky)
  const far = batch(),
    perimeter = batch(),
    detail = batch(),
    arena = batch(),
    yard = batch(),
    clouds = batch(new T.MeshBasicMaterial({ vertexColors: true, fog: false }))
  const colors = [0xa54e37, 0xc86a40, 0xb05a3f, 0x964431, 0xe3874f]
  function cliff(b, x, z, h, r) {
    let bottom = -2
    for (const f of [0.34, 0.43, 0.83, 0.94, 1]) {
      const top = f * h,
        radius = r * (1.12 - 0.46 * f)
      const geo = new T.CylinderGeometry(
        radius * (f === 1 ? 0.92 : 1),
        radius + (f === 0.34 ? 0.39 : 0.085) * r,
        top - bottom,
        8
      )
      geo.scale(1, 1, 0.85)
      b.add(geo, f === 0.43 || f === 1 ? 0xe58a53 : choose(colors), x, (bottom + top) / 2, z)
      bottom = top
    }
  }
  for (let i = 0; i < 78; i++) {
    const a = (6.28 * i) / 78,
      r = range(78, 123)
    const h = range(6, 19)
    cliff(far, r * Math.sin(a), r * Math.cos(a), h, range(7, 20))
  }
  for (let i = 0; i < 44; i++) {
    const a = range(0, 6.28),
      y = range(17, 48)
    for (let j = 0; j < 4; j++)
      clouds.add(
        new T.DodecahedronGeometry(1).scale(range(6, 23), range(0.34, 2), range(5, 15)),
        0xfff6df,
        Math.sin(a) * 130 + j * 4,
        y + range(-1, 1),
        Math.cos(a) * 130
      )
  }
  function rock(b, x, z, w) {
    b.add(
      new T.DodecahedronGeometry(1).scale(w, w * range(0.44, 0.94), w * 0.86),
      choose(colors),
      x,
      0.04,
      z,
      0,
      rand() * 3,
      rand()
    )
  }
  function grass(b, x, z, h) {
    for (let j = -2; j < 3; j++)
      b.drum(
        choose([0xe5ad44, 0xb06728, 0xffd865, 0x907536]),
        x + j * h * 0.178,
        h * 0.35,
        z + range(-0.16, 0.16),
        0.093 * h,
        h * range(0.7, 1.26),
        4,
        rand() - 0.5,
        j * -0.395,
        0.002
      )
  }
  function cactus(b, x, z, h) {
    b.drum(0x5c7757, x, h / 2, z, h * 0.09, h, 7, 0, 0, h * 0.073)
    for (const s of [-1, 1]) {
      const y = h * range(0.29, 0.57)
      b.drum(0x678551, x + s * h * 0.13, y, z, 0.052 * h, h * 0.25, 6, 0, s * 1.35)
      b.drum(0x758644, x + s * h * 0.232, y + 0.156 * h, z, 0.063 * h, 0.336 * h, 7, 0, 0, 0.048 * h)
    }
  }
  for (let i = 0; i < 1600; i++) {
    const x = range(-70, 70),
      z = range(-70, 70)
    if (Math.hypot(x, z) < 5) continue
    rock(detail, x, z, range(0.035, 0.21))
    if (i % 8 === 0) grass(detail, x, z, range(0.17, 0.57))
  }
  for (let i = -62; i <= 62; i += 2.75) {
    for (const s of [-1, 1])
      for (const [x, z] of [
        [i, s * 62],
        [s * 62, i],
      ]) {
        rock(perimeter, x, z, range(2, 5))
        if (rand() < 0.18) cactus(perimeter, x, z, range(3, 6))
      }
  }
  const yardSeed = seed
  for (const { x, z, w, d, h, kind } of blocks) {
    if (!kind) {
      arena.plate(0xb55d3b, x, h * 0.23, z, w, h * 0.48, d, 0.85, 0.96)
      arena.plate(0xe19461, x, h * 0.51, z, w * 0.96, h * 0.08, d * 0.96, 0.82, 0.97)
      arena.plate(0xcd7549, x, h * 0.757, z, w * 0.93, h * 0.42, d * 0.93, 1, 0.93)
      arena.plate(0xefaa71, x, h * 0.968, z, w * 0.87, h * 0.072, d * 0.87, 0.93, 0.95)
      cactus(arena, x + w / 2 + 0.24, z + 1, range(1.7, 3.8))
    } else {
      const paint = kind === 'crate' ? 0x567985 : 0xc46337
      arena.box(paint, x, h / 2, z, w, h, d)
      for (const s of [-1, 1]) {
        for (let i = -w / 2 + 0.35; i < w / 2; i += 0.57)
          arena.box(paint, x + i, h / 2, z + (s * d) / 2, 0.132, h, 0.22)
        for (let i = -d / 2 + 0.35; i < d / 2; i += 0.57)
          arena.box(paint, x + (s * w) / 2, h / 2, z + i, 0.22, h, 0.142)
        arena.box(0xebe0c2, x, h * 0.72, z + (s * d) / 2, w, 0.36, 0.25)
      }
      arena.box(0x4a4741, x, h, z, w + 0.32, 0.23, d + 0.32)
    }
    for (let i = 0; i < 15; i++)
      rock(arena, x + range(-w * 0.6, w * 0.6), z + choose([-1, 1]) * d * 0.51, range(0.16, 0.84))
  }
  // Coordinates relative to the showcase camera.
  seed = yardSeed
  const at = (u, v) => [-0.59 * u - 0.807 * v, -0.807 * u + 0.59 * v]
  for (let i = 0; i < 95; i++) {
    const [x, z] = at(choose([-1, 1]) * range(5.3, 18), range(-5, 17))
    if (i % 3 === 0) grass(yard, x, z, range(0.32, 0.85))
    else rock(yard, x, z, range(0.15, 1.28))
  }
  for (const [u, v, h] of [
    [-8, 3, 3.2],
    [11, 8, 2.5],
    [8, 2, 1.5],
    [-5, 1, 1.1],
    [-13, 11, 4],
  ]) {
    const [x, z] = at(u, v)
    cactus(yard, x, z, h)
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 10; i++) {
      const [x, z] = at(s * range(19, 38), range(24, 49))
      cliff(yard, x, z, range(5, 11), range(4, 10))
    }
  const blades = []
  for (const [u, v, h] of [
    [-14, 22, 10.7],
    [-10, 29, 8],
    [24, 44, 13],
    [-21, 32, 12],
  ]) {
    const [x, z] = at(u, v)
    yard.drum(0xdec4ae, x, h / 2, z, 0.33, h, 9, 0, 0, 0.143)
    yard.box(0xeee1bc, x, h, z, 0.91, 0.494, 0.62)
    const rotor = batch()
    for (let j = 0; j < 3; j++) {
      const a = j * 2.094
      rotor.drum(
        0xe5ded1,
        -Math.sin(a) * h * 0.195,
        Math.cos(a) * h * 0.195,
        0,
        h * 0.021,
        h * 0.38,
        5,
        0,
        a,
        0.063
      )
      rotor.box(0xb14a30, -Math.sin(a) * h * 0.34, Math.cos(a) * h * 0.34, 0, 0.178, 0.5, 0.136, 0, 0, a)
    }
    rotor.drum(0xb74226, 0, 0, 0, 0.295, 0.46, 8, Math.PI / 2)
    const m = rotor.mesh()
    m.position.set(x + 0.45, h, z - 0.26)
    m.rotation.y = 2.1
    m.rotation.z = rand() * 6.28
    blades.push(m)
    scene.add(m)
  }
  for (const s of [-1, 1]) {
    let prev
    for (let i = 0; i < 6; i++) {
      const [x, z] = at(s * (10 + i * 3), 10 + 8 * i),
        h = 5.5 + i * 0.63
      yard.box(0x604438, x, h / 2, z, 0.22, h, 0.21)
      yard.box(0x51362b, x, h - 0.55, z, 0.24, 0.221, 3.22)
      if (prev)
        for (const d of [-1, 1]) {
          const curve = new T.QuadraticBezierCurve3(
            new T.Vector3(x, h - 0.41, z + d),
            new T.Vector3((x + prev.x) / 2, h - 2.37, (z + prev.z) / 2 + d),
            new T.Vector3(prev.x, prev.h - 0.41, prev.z + d)
          )
          yard.add(new T.TubeGeometry(curve, 10, 0.027, 4), 0x43332a, 0, 0, 0)
        }
      prev = { x, z, h }
    }
  }
  const distant = far.mesh(),
    border = perimeter.mesh(),
    cloudLayer = clouds.mesh(),
    land = detail.mesh(),
    cover = arena.mesh(),
    background = yard.mesh()
  distant.castShadow = land.castShadow = border.castShadow = false
  scene.add(distant, border, land, cover, background, cloudLayer)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#d79358'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 24500; i++) {
    ctx.fillStyle = choose(['#7a311124', '#ffeabf31', '#ffc27e53', '#c6663526'])
    const w = i < 1300 ? rand() * 56 : rand() * 8
    ctx.beginPath()
    ctx.ellipse(rand() * 1024, rand() * 1024, w, w * range(0.12, 0.48), -0.36, 0, 6.29)
    ctx.fill()
  }
  const sand = new T.CanvasTexture(canvas)
  sand.wrapS = sand.wrapT = T.RepeatWrapping
  sand.repeat.set(30, 30)
  sand.colorSpace = T.SRGBColorSpace
  sand.anisotropy = 4
  const ground = new T.Mesh(new T.PlaneGeometry(690, 690), new T.MeshLambertMaterial({ map: sand }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)
  return function world(camera, battle, center, dt) {
    sky.position.copy(camera.position)
    scene.fog.density = battle ? 0.0031 : 0.012
    const scale = battle ? extent / 58 : 1
    border.scale.set(scale, battle ? 1.55 : 1, scale)
    distant.scale.setScalar(battle ? 4.4 : 1)
    land.scale.set(scale, 1, scale)
    cloudLayer.scale.setScalar(scale)
    cover.visible = battle
    background.visible = !battle
    for (const rotor of blades) {
      rotor.visible = !battle
      rotor.rotation.z += dt * 0.32
    }
    const r = battle ? 32 : 10,
      c = sun.shadow.camera
    if (c.right !== r) {
      Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 110 })
      c.updateProjectionMatrix()
    }
    sun.target.position.copy(center)
    sun.position.copy(center).add(new T.Vector3(26, 41, -32))
  }
}
