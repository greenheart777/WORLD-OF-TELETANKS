import * as T from 'three'
import { setup } from './world.js'
import { tankModel } from './model.js'
import {
  wall,
  wrap,
  trace,
  types,
  zeroPitch,
  gunHeight,
  clamp,
  pivot,
  gravity,
  shellSpeed,
} from './game.js'

export function createView(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.12, 850)
  const world = setup(scene)
  const contact = new T.Mesh(
    new T.PlaneGeometry(6.6, 8.5),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 p; void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 p; void main(){gl_FragColor=vec4(.1,.045,.02,.72*(1.-smoothstep(.46,1.,length(p*p))));}',
    })
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.018
  scene.add(contact)
  const temp = new T.Vector3(),
    center = new T.Vector3()
  const models = [],
    labels = []
  // A bounded ring of instanced tread prints avoids a draw call per mark.
  const prints = new T.InstancedMesh(
    new T.PlaneGeometry(1.03, 0.33),
    new T.MeshBasicMaterial({ color: 0x68351b, transparent: true, opacity: 0.32, depthWrite: false }),
    480
  )
  prints.frustumCulled = false
  prints.count = 0
  scene.add(prints)
  const stamp = new T.Object3D()
  let printIndex = 0
  function tracks(m, t, snap) {
    if (snap) {
      m.px = t.x
      m.pz = t.z
      return
    }
    const dx = t.x - m.px,
      dz = t.z - m.pz,
      length = Math.hypot(dx, dz)
    if (length < 0.46) return
    stamp.rotation.set(-Math.PI / 2, -t.yaw, 0, 'YXZ')
    for (let d = 0.46; d <= length; d += 0.46) {
      for (const s of [-1.67, 1.67]) {
        stamp.position.set(
          m.px + (dx * d) / length + s * Math.cos(t.yaw),
          0.024,
          m.pz + (dz * d) / length + s * Math.sin(t.yaw)
        )
        stamp.updateMatrix()
        prints.setMatrixAt(printIndex, stamp.matrix)
        printIndex = (printIndex + 1) % prints.instanceMatrix.count
        prints.count = Math.min(prints.count + 1, prints.instanceMatrix.count)
      }
    }
    m.px = t.x - (dx * (length % 0.46)) / length
    m.pz = t.z - (dz * (length % 0.46)) / length
    prints.instanceMatrix.needsUpdate = true
  }
  let kick = 0,
    lastShot = 0,
    rotation = 0,
    zoom = false
  const particles = [],
    puff = new T.DodecahedronGeometry(1)
  // Keep the tip and short tail aligned with the velocity of each live projectile.
  const tracers = []
  const tip = puff.clone().scale(0.145, 0.145, 0.145)
  const hot = new T.MeshBasicMaterial({ color: 0xfff6af, fog: false })
  const glow = new T.PointsMaterial({
    size: 2.6,
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: false,
    fog: false,
  })
  const samples = 24
  const scaleLines = [100, 200, 300, 400].map((range) => {
    const line = document.createElement('span')
    line.className = 'graduation'
    line.textContent = range
    document.getElementById('hud').append(line)
    return { range, line }
  })
  function drawShells(shells) {
    for (const m of tracers) m.visible = false
    shells.forEach((s, i) => {
      if (!tracers[i]) {
        const m = new T.Mesh(tip, hot)
        const tail = new T.BufferGeometry()
        const colors = []
        for (let j = 0; j < samples; j++) {
          const power = (1 - j / samples) ** 2
          colors.push(power, power * 0.63, power * 0.21)
        }
        tail.setAttribute('position', new T.BufferAttribute(new Float32Array(samples * 3), 3))
        tail.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
        const points = new T.Points(tail, glow)
        points.frustumCulled = false
        m.add(points)
        tracers.push(m)
        scene.add(m)
      }
      const m = tracers[i]
      m.visible = true
      m.position.set(s.x, s.y, s.z)
      const positions = m.children[0].geometry.attributes.position
      for (let j = 0; j < samples; j++) {
        const time = (-Math.min(s.age, 0.135) * j) / samples
        positions.setXYZ(j, s.vx * time, s.vy * time - (gravity * time * time) / 2, s.vz * time)
      }
      positions.needsUpdate = true
    })
  }
  const mobile = matchMedia('(pointer:coarse)').matches
  let budget = mobile ? 1180000 : 2350000,
    sampleTime = 0,
    frames = 0
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(budget / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  window.addEventListener('resize', resize)
  function model(i, type, team) {
    if (models[i]?.type !== type || models[i]?.team !== team) {
      if (models[i]) scene.remove(models[i].root)
      models[i] = { ...tankModel(type, team), type, team }
      scene.add(models[i].root)
    }
    const m = models[i]
    m.root.visible = true
    return m
  }
  function particle(geo, c, x, y, z, life, size, velocity) {
    const p = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false })
    )
    p.position.set(x, y, z)
    p.scale.setScalar(size)
    scene.add(p)
    particles.push({ p, life, total: life, velocity })
    return p
  }
  function effects(e, me) {
    if (e.kind === 'fire') {
      if (e.i === me.i) kick = 1
      particle(puff, 0xffe682, e.x, e.y, e.z, 0.19, 1.15)
      return
    }
    if (e.outcome === 'ricochet' || e.outcome === 'blocked') {
      const direction = e.deflection
        ? new T.Vector3(...e.deflection).normalize()
        : new T.Vector3(0, 1, 0)
      particle(puff, 0xfffbdc, e.x, e.y, e.z, 0.16, 0.78)
      for (let j = 0; j < 12; j++) {
        const velocity = new T.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5)
        velocity
          .addScaledVector(direction, e.deflection ? 1.2 : 0.26)
          .multiplyScalar(5 + Math.random() * 10)
        const spark = particle(
          puff,
          j % 3 ? 0xffbe38 : 0xffffff,
          e.x,
          e.y,
          e.z,
          0.22 + Math.random() * 0.28,
          0.075,
          velocity
        )
        spark.lookAt(e.x + velocity.x, e.y + velocity.y, e.z + velocity.z)
        spark.scale.z = 0.35 + Math.random() * 0.38
      }
      return
    }
    for (let i = 0; i < (e.kill ? 24 : 8); i++) {
      particle(
        puff,
        [0xff9f28, 0xffde69, 0x44332f, 0x936750][i % 4],
        e.x,
        e.y,
        e.z,
        0.25 + Math.random() * (e.kill ? 1.06 : 0.38),
        e.kill ? 1.3 : 0.55,
        new T.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(7)
      )
    }
  }
  function clear() {
    drawShells([])
    for (const m of models) {
      m.root.visible = m.active = false
    }
    prints.count = printIndex = 0
    document.getElementById('hud').classList.remove('scoped')
    for (const l of labels) if (l) l.hidden = true
    for (const a of particles) {
      scene.remove(a.p)
      a.p.material.dispose()
    }
    particles.length = 0
    rotation = kick = lastShot = 0
    zoom = false
  }
  function show(type, dt) {
    const { root, body, turret, gun } = model(0, type, 0)
    gun.rotation.x = 0.111
    root.position.set(0, 0, 0)
    body.rotation.y = rotation
    contact.visible = true
    contact.rotation.z = rotation
    turret.rotation.y = rotation + 0.19
    turret.position.z = 0
    camera.fov = 34
    const dist = Math.max(15.1, 26.4 / camera.aspect)
    camera.position.set(dist * 0.807, 1.7 + dist * 0.088, -dist * 0.59)
    camera.lookAt(-0.62, 1.57, -0.85)
    camera.updateProjectionMatrix()
    world(camera, false, center.set(0, 0, 0), dt)
    renderer.render(scene, camera)
  }
  function point(x, y, z) {
    temp.set(x, y, z).project(camera)
    if (temp.z > 1 || temp.z < -1) return null
    return [((temp.x + 1) * innerWidth) / 2, ((1 - temp.y) * innerHeight) / 2]
  }
  function battle(game, me, aim, pitch, dt, onShot) {
    if (mobile && budget > 490000) {
      sampleTime += dt
      frames++
      if (sampleTime >= 3) {
        if (frames / sampleTime < 28) {
          budget = Math.max(490000, budget * 0.68)
          resize()
        }
        sampleTime = frames = 0
      }
    }
    contact.visible = false
    drawShells(game.shells)
    for (const e of game.events)
      if (e.n > lastShot) {
        effects(e, me)
        onShot(e)
        lastShot = e.n
      }
    const smooth = 1 - Math.exp(-dt * 22)
    for (const t of game.tanks) {
      const team = +(me.team !== t.team)
      const m = model(t.i, t.type, team)
      const { root, body, turret } = m
      const snap = !m.active || Math.hypot(t.x - root.position.x, t.z - root.position.z) > 6
      m.active = !t.dead
      if (!t.dead) tracks(m, t, snap)
      root.visible = !t.dead
      root.position.lerp(temp.set(t.x, 0, t.z), snap ? 1 : smooth)
      body.rotation.y += wrap(-t.yaw - body.rotation.y) * (snap ? 1 : smooth)
      turret.rotation.y +=
        wrap(-(t === me ? aim : t.aim) - turret.rotation.y) * (snap || t === me ? 1 : smooth)
      m.gun.rotation.x +=
        ((t === me ? pitch : t.pitch) - m.gun.rotation.x) * (snap || t === me ? 1 : smooth)
      if (!t.dead && Math.abs(t.v) > 3 && Math.random() < dt * 14) {
        const s = Math.random() < 0.5 ? 1.7 : -1.7
        particle(
          puff,
          0xf6bc7e,
          t.x + s * Math.cos(t.yaw) - 2 * Math.sin(t.yaw),
          0.31,
          t.z + s * Math.sin(t.yaw) + 2 * Math.cos(t.yaw),
          0.53,
          0.58,
          new T.Vector3(0, 1.25, 0)
        )
      }
    }
    const player = models[me.i].root
    center.copy(player.position)
    const dx = Math.sin(aim),
      dz = -Math.cos(aim)
    const dist = Math.min(zoom ? 0 : 11.5, Math.max(0, wall(center.x, center.z, -dx, -dz) - 0.36))
    player.visible = !me.dead && dist > 4.4
    camera.fov = zoom ? 10.5 : 56
    const sight = pitch - zeroPitch
    const tilt = sight - (0.135 * dist) / 11.5 + kick * (zoom ? 0.008 : 0.022)
    camera.position.set(
      center.x - dx * dist,
      gunHeight + dist * (0.395 - 0.5 * Math.sin(sight)),
      center.z - dz * dist
    )
    camera.lookAt(camera.position.x + dx, camera.position.y + Math.tan(tilt), camera.position.z + dz)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const hit = trace(game, me, aim, pitch)
    const cross = point(center.x + dx * 260, gunHeight + 260 * Math.tan(sight), center.z + dz * 260)
    const reticle = document.getElementById('reticle')
    reticle.style.top = cross[1] + 'px'
    reticle.dataset.armor = hit.armor?.outcome ?? ''
    const plate = document.getElementById('plate')
    plate.hidden = !hit.armor
    if (hit.armor) {
      const { part, face, angle } = hit.armor
      const zone = { front: 'Лоб', side: 'Борт', rear: 'Корма', roof: 'Крыша' }[face]
      plate.textContent = zone + (part === 'turret' ? ' башни' : ' корпуса') + ' · ' + angle + '°'
    }
    const mark = document.getElementById('impact')
    const projected = point(hit.x, hit.y, hit.z)
    mark.hidden = !!me.dead || hit.edge || !projected
    if (!mark.hidden) {
      mark.style.left = projected[0] + 'px'
      mark.style.top = clamp(projected[1], 5, innerHeight - 5) + 'px'
    }
    document.getElementById('range').textContent = (hit.edge ? '> ' : '') + Math.round(hit.length) + ' м'
    // Project the same ballistic curve into the scope at known horizontal ranges.
    if (zoom)
      for (const { range, line } of scaleLines) {
        const time = ((range - pivot) / Math.cos(pitch) - types[me.type].barrel + pivot) / shellSpeed
        const height = gunHeight + (range - pivot) * Math.tan(pitch) - (gravity * time * time) / 2
        const p = point(center.x + range * dx, height, center.z + range * dz)
        line.hidden = !!me.dead || !p
        if (p) line.style.top = p[1] + 'px'
      }
    for (const t of game.tanks) {
      if (t === me) continue
      if (!labels[t.i]) {
        const el = document.createElement('div')
        el.className = 'label'
        el.innerHTML = '<span></span><i></i>'
        document.getElementById('labels').append(el)
        labels[t.i] = el
      }
      const el = labels[t.i],
        p = point(t.x, 4.2, t.z),
        x = t.x - me.x,
        z = t.z - me.z,
        r = Math.hypot(x, z)
      el.hidden = !!t.dead || !p || (t.team !== me.team && wall(me.x, me.z, x / r, z / r) < r - 1)
      if (el.hidden) continue
      el.style.transform = 'translate(-50%,-100%) translate(' + p[0] + 'px,' + p[1] + 'px)'
      el.classList.toggle('red', me.team !== t.team)
      el.classList.toggle('protected', t.shield > 0)
      el.firstElementChild.textContent = t.name + '  ' + t.hp
      el.lastElementChild.style.width = (t.hp / types[t.type].hp) * 100 + '%'
    }
    kick = Math.max(0, kick - dt * 4)
    for (let i = particles.length - 1; i >= 0; i--) {
      const a = particles[i]
      a.life -= dt
      if (a.velocity) a.p.position.addScaledVector(a.velocity, dt)
      a.p.material.opacity = Math.max(0, a.life / a.total)
      if (a.life <= 0) {
        scene.remove(a.p)
        a.p.material.dispose()
        particles.splice(i, 1)
      }
    }
    world(camera, true, center, dt)
    renderer.render(scene, camera)
  }
  function toggleZoom() {
    zoom = !zoom
    document.getElementById('hud').classList.toggle('scoped', zoom)
  }
  return { show, battle, clear, rotate: (delta) => (rotation += delta), toggleZoom }
}
