import { wrap, clamp, minPitch, maxPitch, zeroPitch } from './game.js'

export function controls({ active, inGarage, rotate, zoom, menu }) {
  const $ = (id) => document.getElementById(id)
  const held = new Set()
  let stickId,
    drag,
    fireId,
    moveX = 0,
    moveY = 0,
    lastX = 0,
    lastY = 0,
    edge = 0,
    pitch = zeroPitch,
    fired = false,
    aim = 0
  function reset() {
    held.clear()
    stickId = drag = fireId = undefined
    moveX = moveY = edge = 0
    fired = false
    $('stick').firstElementChild.style.transform = ''
  }
  const locked = () => document.pointerLockElement === $('hud')
  const precision = () => ($('hud').classList.contains('scoped') ? 0.21 : 1)
  function lock() {
    if (!matchMedia('(pointer:fine)').matches || locked()) return
    try {
      $('hud')
        .requestPointerLock?.()
        ?.catch(() => {})
    } catch {}
  }
  function unlock() {
    if (locked()) document.exitPointerLock()
  }
  document.addEventListener('pointerlockchange', () => {
    edge = 0
    if (!locked() && active()) menu()
  })
  function adjust(dx, dy, mouse) {
    const scale = precision()
    aim = wrap(aim + dx * scale * (mouse ? 0.0034 : 4.5 / innerWidth))
    pitch = clamp(pitch - dy * scale * (mouse ? 0.0014 : 0.8 / innerHeight), minPitch, maxPitch)
  }
  document.addEventListener('mousemove', (e) => {
    if (locked() && active()) adjust(e.movementX, e.movementY, true)
  })
  window.addEventListener('blur', reset)
  document.addEventListener('visibilitychange', reset)
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) {
      menu()
      return
    }
    if (!active()) return
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) fired = true
    }
    if (e.code.startsWith('Shift') && !e.repeat) zoom()
    if (e.code === 'KeyR') pitch = zeroPitch
    held.add(e.code)
  })
  window.addEventListener('keyup', (e) => held.delete(e.code))
  function joystick(e) {
    const r = $('stick').getBoundingClientRect()
    const dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2
    const scale = Math.max(r.width * 0.32, Math.hypot(dx, dy))
    moveX = dx / scale
    moveY = -dy / scale
    $('stick').firstElementChild.style.transform = 'translate(' + moveX * 70 + '%,' + -moveY * 70 + '%)'
  }
  // Browsers can suppress synthetic clicks right after a rapid pan.
  function battleButton(id, action) {
    const button = $(id)
    let touchTime = -Infinity
    button.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch') return
      touchTime = performance.now()
      action()
    })
    button.onclick = (e) => {
      if (!e.detail || performance.now() - touchTime > 600) action()
    }
  }
  battleButton('zoom', zoom)
  battleButton('pause', menu)
  window.addEventListener('pointerdown', (e) => {
    if (drag == null) {
      lastX = e.clientX
      lastY = e.clientY
    }
    if (active()) {
      if (e.target.closest('#stick')) {
        stickId = e.pointerId
        joystick(e)
      } else if (e.target.closest('#fire')) {
        fireId = e.pointerId
        fired = true
      } else if (e.target.closest('button')) return
      else if (e.button === 2) {
        zoom()
        return
      } else if (e.pointerType === 'mouse') {
        lock()
        fireId = e.pointerId
        fired = true
      } else if (drag == null) drag = e.pointerId
      else return
    } else if (inGarage() && !e.target.closest('button')) drag = e.pointerId
    else return
    if (!locked()) e.target.setPointerCapture(e.pointerId)
  })
  window.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) return joystick(e)
    if (drag !== e.pointerId && e.pointerType !== 'mouse') return
    const dx = e.clientX - lastX,
      dy = e.clientY - lastY
    lastX = e.clientX
    lastY = e.clientY
    if (active()) {
      if (e.pointerType === 'mouse') {
        if (locked()) return
        edge = e.clientX < 5 ? -1 : e.clientX > innerWidth - 6 ? 1 : 0
        if (!e.target.closest('button')) adjust(e.movementX, e.movementY, true)
      } else adjust(dx, dy, false)
    } else if (inGarage() && e.pointerId === drag) rotate((dx * 6) / innerWidth)
  })
  function end(e) {
    if (e.pointerId === stickId) {
      stickId = undefined
      moveX = moveY = 0
      $('stick').firstElementChild.style.transform = ''
    }
    if (e.pointerId === drag) drag = undefined
    if (e.pointerId === fireId) fireId = undefined
  }
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
  document.addEventListener('pointerleave', () => (edge = 0))
  const down = (...codes) => Number(codes.some((c) => held.has(c)))
  return {
    reset,
    lock,
    unlock,
    setAim(a, p = zeroPitch) {
      aim = a
      pitch = p
    },
    get pitch() {
      return pitch
    },
    get aim() {
      return aim
    },
    read(dt) {
      if (!active()) return { aim, pitch }
      aim = wrap(
        aim +
          clamp(edge + down('ArrowRight', 'KeyE') - down('ArrowLeft', 'KeyQ'), -1, 1) *
            dt *
            1.65 *
            precision()
      )
      pitch = clamp(
        pitch + (down('ArrowUp') - down('ArrowDown')) * dt * 0.31 * precision(),
        minPitch,
        maxPitch
      )
      const fire = fired || fireId != null || !!down('Space')
      fired = false
      return {
        drive: clamp(moveY + down('KeyW') - down('KeyS'), -1, 1),
        turn: clamp(moveX + down('KeyD') - down('KeyA'), -1, 1),
        aim,
        pitch,
        fire,
      }
    },
  }
}
