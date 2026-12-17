const $ = (id) => document.getElementById(id)
let tg,
  audio,
  engine,
  volume,
  noise,
  lastPulse = 0
function load(key) {
  try {
    return localStorage.getItem(key) !== 'off'
  } catch {
    return true
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, value ? 'on' : 'off')
  } catch {}
  $(key).setAttribute('aria-pressed', String(value))
}
let sound = load('sound'),
  haptic = load('haptic')
save('sound', sound)
save('haptic', haptic)

function landscape() {
  if (tg?.isVersionAtLeast('8.0') && innerWidth > innerHeight && !tg.isOrientationLocked)
    tg.lockOrientation()
}
function setup() {
  tg = window.Telegram?.WebApp
  if (!tg) return
  $('full').hidden = !tg.isVersionAtLeast('8.0')
  tg.ready()
  tg.expand()
  if (tg.isVersionAtLeast('7.7')) tg.disableVerticalSwipes()
  if (tg.isVersionAtLeast('8.0')) {
    tg.requestFullscreen()
    tg.onEvent('fullscreenChanged', landscape)
    landscape()
  }
}
window.addEventListener('telegram-ready', setup)
window.addEventListener('resize', landscape)
setup()

export async function full() {
  try {
    if (tg?.isVersionAtLeast('8.0')) {
      if (tg.isFullscreen) tg.exitFullscreen()
      else tg.requestFullscreen()
    } else if (document.fullscreenElement) await document.exitFullscreen()
    else {
      await document.documentElement.requestFullscreen()
      await screen.orientation?.lock?.('landscape').catch(() => {})
    }
  } catch {}
}
$('full').hidden = !document.fullscreenEnabled && !tg?.isVersionAtLeast('8.0')
$('full').onclick = full
$('sound').onclick = () => {
  sound = !sound
  save('sound', sound)
  if (sound) {
    unlock()
    tone(490, 0.12, 0.08)
  } else drive(0, false)
}
$('haptic').onclick = () => {
  haptic = !haptic
  save('haptic', haptic)
  if (haptic) pulse('medium')
  else navigator.vibrate?.(0)
}

export function pulse(style) {
  if (!haptic || document.hidden) return
  if (tg?.isVersionAtLeast('6.1')) tg.HapticFeedback.impactOccurred(style)
  else
    navigator.vibrate?.(
      { soft: 9, light: 15, medium: 32, heavy: [65, 26, 34], rigid: [30, 32, 55] }[style]
    )
  lastPulse = performance.now()
}
export function unlock() {
  if (!sound || !window.AudioContext) return
  if (audio) {
    if (audio.state === 'suspended') audio.resume()
    return
  }
  audio = new AudioContext()
  volume = audio.createGain()
  volume.gain.value = 0
  engine = audio.createOscillator()
  engine.type = 'triangle'
  engine.connect(volume).connect(audio.destination)
  engine.start()
  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
}
document.addEventListener('pointerdown', unlock)
document.addEventListener('keydown', unlock)
export function drive(speed, active) {
  const v = Math.abs(speed)
  if (active && v > 0.45 && performance.now() - lastPulse > Math.max(108, 230 - 14 * v))
    pulse(v > 5 ? 'light' : 'soft')
  if (!audio) return
  volume.gain.setTargetAtTime(sound && active ? 0.018 + 0.003 * v : 0, audio.currentTime, 0.08)
  engine.frequency.setTargetAtTime(38 + v * 4.5, audio.currentTime, 0.1)
}
export function tone(hz, life, gain, boom = false) {
  if (!sound || !audio) return
  const time = audio.currentTime,
    amp = audio.createGain()
  amp.connect(audio.destination)
  amp.gain.setValueAtTime(gain, time)
  amp.gain.exponentialRampToValueAtTime(0.0001, time + life)
  const osc = audio.createOscillator()
  osc.frequency.setValueAtTime(hz, time)
  osc.frequency.exponentialRampToValueAtTime(hz * (boom ? 0.21 : 0.73), time + life)
  osc.connect(amp)
  osc.start()
  osc.stop(time + life)
  if (boom) {
    const src = audio.createBufferSource(),
      low = audio.createBiquadFilter()
    src.buffer = noise
    low.frequency.value = 1050
    src.connect(low).connect(amp)
    src.start()
  }
}
