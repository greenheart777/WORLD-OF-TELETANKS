import './style.css'
import { createView } from './view.js'
import { types, goal, createGame, tick, blocks, extent, ricochetAngle } from './game.js'
import { Session } from './network.js'
import { controls } from './input.js'
import { paintIcons, silhouette } from './icons.js'
import { pulse, drive, tone, full } from './platform.js'

const $ = (id) => document.getElementById(id)
paintIcons()
let selected = 0,
  game,
  playerId,
  session,
  migrating = false,
  noticeUntil = 0,
  hitUntil = 0,
  dead = false,
  bumped = false
let view
try {
  view = createView($('scene'))
} catch (error) {
  $('garage').hidden = true
  modal(
    '<h2>Не удалось запустить 3D</h2><p>Проверьте поддержку WebGL 2 и аппаратное ускорение браузера.</p>'
  )
  $('close').hidden = true
  throw error
}
const localInputs = new Map()
const input = controls({
  active: () => game && !game.over && $('overlay').hidden && !migrating && !dead,
  inGarage: () => !game && $('overlay').hidden,
  rotate: view.rotate,
  zoom: view.toggleZoom,
  menu,
})
function select(index) {
  selected = (index + types.length) % types.length
  const t = types[selected]
  $('role').textContent = t.role
  $('tankName').textContent = t.name
  $('armor').textContent = t.hp
  $('damage').textContent = t.damage
  $('speed').textContent = Math.round(t.speed * 3.6)
  Array.from($('selector').children).forEach((b, i) => b.classList.toggle('active', i === selected))
  view.clear()
}
types.forEach((t, i) => {
  const btn = document.createElement('button')
  btn.innerHTML = silhouette(i)
  btn.title = t.name
  btn.ariaLabel = t.name
  btn.onclick = () => select(i)
  $('selector').append(btn)
})
select(0)
$('prev').onclick = () => select(selected - 1)
$('next').onclick = () => select(selected + 1)
document.addEventListener('click', (e) => {
  if (e.target.closest('button') && !e.target.closest('#fire,#sound,#haptic')) {
    pulse('light')
    tone(350, 0.065, 0.045)
  }
})
function modal(html) {
  $('content').innerHTML = html
  $('overlay').hidden = false
}
function hide() {
  $('overlay').hidden = true
  $('content').replaceChildren()
  input.reset()
}
function garage() {
  input.unlock()
  session?.close()
  session = game = null
  migrating = dead = bumped = false
  drive(0, false)
  $('garage').hidden = false
  $('hud').hidden = true
  hide()
  select(selected)
}
function menu() {
  if (!game || game.over) return garage()
  if (!$('overlay').hidden) {
    hide()
    input.lock()
    return
  }
  input.unlock()
  input.reset()
  drive(0, false)
  modal(`<h2>${session ? 'Сетевой бой' : 'Пауза'}</h2><p>Красный каньон · 3 × 3 · До ${goal} уничтожений</p>
  ${session ? '<p>Бой продолжается. При выходе вас заменит бот.</p>' : ''}
  <button class="gold" id="resume">ПРОДОЛЖИТЬ</button><button id="leave">В АНГАР</button>`)
  $('resume').onclick = menu
  $('leave').onclick = garage
}
$('close').onclick = menu
$('help').onclick = () =>
  modal(`<h2>Как играть</h2>
  <p><em>Красный каньон · 3 × 3</em><br>Уничтожьте ${goal} танков или опередите другую команду за 3 минуты. Ромб рядом с именем означает временную защиту.</p>
  <p><em>Броня</em><br>Лоб прочнее бортов и кормы. Зелёный прицел — пробитие, красный — непробой, жёлтый — рикошет. Угол отсчитывается от перпендикуляра к броне. От ${ricochetAngle}° снаряд отскакивает.</p>
  <p><em>Наведение</em><br>Ромб на земле или цели показывает ожидаемую точку попадания. Снаряд летит по дуге. Берите упреждение по движущейся цели.</p>
  <p><em>Телефон</em><br>Левый джойстик управляет корпусом. Свайп в стороны вращает башню, вверх и вниз — наклоняет ствол. Удерживайте снаряд для огня. Кнопка прицела включает оптику.</p>
  <p><em>Клавиатура и мышь</em><br>WASD — движение. Мышь или стрелки — наведение. R — исходная высота. Клик или пробел — огонь. Shift — прицел. Esc — меню.</p>
  <p>«В бой» запускает бой с ботами. Для игры с друзьями выберите «Играть по сети».</p>`)
function landscape() {
  if (matchMedia('(pointer:coarse)').matches && !window.Telegram?.WebApp && !document.fullscreenElement)
    full()
}
$('play').onclick = () => {
  landscape()
  begin(createGame([{ id: 'me', name: 'Вы', type: selected }]), 'me')
  input.lock()
}
let nickname = 'Танкист ' + Math.floor(100 + Math.random() * 900)
function online(error = '') {
  modal(`<h2>Игра по сети</h2>
    <input id="name" maxlength="16" placeholder="Позывной" aria-label="Позывной">
    <button class="gold" id="quick">НАЙТИ СОПЕРНИКА</button>
    <button id="host">СОЗДАТЬ КОМНАТУ</button>
    <div class="join"><input id="code" placeholder="Код" aria-label="Код комнаты" maxlength="8" autocapitalize="characters"><button id="join">ВОЙТИ</button></div>
    <p id="error"></p><p>Soukai · 3 × 3 · Свободные места займут боты.</p>`)
  $('name').value = nickname
  $('error').textContent = error
  for (const mode of ['quick', 'host', 'join']) $(mode).onclick = () => connect(mode)
}
$('online').onclick = () => online()
function failed(code) {
  const messages = {
    ROOM_NOT_FOUND: 'Комната не найдена.',
    ROOM_LOCKED: 'Бой уже начался.',
    ROOM_FULL: 'Комната заполнена.',
    CONNECT_TIMEOUT: 'Не удалось связаться с хостом.',
    DISCONNECTED: 'Соединение прервано.',
  }
  garage()
  online(messages[code] || 'Нет подключения к Soukai. Повторите попытку.')
}
function lobby(r, quick, ready) {
  if (quick) {
    modal('<h2>Соперник найден</h2><p>Соединяем игроков…</p>')
    return
  }
  modal(`<h2>Комната <em id="roomCode"></em></h2>
    <p>Передайте код друзьям. Игроки по очереди попадают в разные команды.</p>
    <div id="roster"></div>
    ${r.isHost && ready ? '<button id="launch" class="gold">НАЧАТЬ БОЙ</button>' : '<p>Ожидание старта…</p>'}`)
  $('roomCode').textContent = r.code
  r.players.forEach((p, i) => {
    const row = document.createElement('p')
    row.style.color = i % 2 ? '#ff9b80' : '#7fe4f1'
    row.textContent = (i % 2 ? 'Б · ' : 'А · ') + p.name + (p.id === r.me.id ? ' (вы)' : '')
    $('roster').append(row)
  })
  if ($('launch')) $('launch').onclick = () => session.start()
}
async function connect(mode) {
  const code = $('code').value.trim().toUpperCase()
  if (mode === 'join' && !code) {
    $('error').textContent = 'Введите код комнаты.'
    return
  }
  nickname = $('name').value.trim() || nickname
  landscape()
  modal(
    '<h2>' +
      (mode === 'quick' ? 'Поиск соперника' : 'Подключение') +
      '</h2><p>Soukai · Ожидаем соединения…</p><button id="cancel">ОТМЕНА</button>'
  )
  $('cancel').onclick = garage
  const s = (session = new Session(
    {
      failed,
      lobby,
      migrating: (value) => {
        migrating = value
      },
      snapshot: (state, id) => {
        if (!game) begin(state, id)
        else game = state
      },
    },
    selected
  ))
  try {
    await s.open(mode, nickname, code)
  } catch (e) {
    if (session === s) failed(e.code)
  }
}
function begin(state, id) {
  game = state
  playerId = id
  ended = false
  view.clear()
  hide()
  $('garage').hidden = true
  $('hud').hidden = false
  const me = game.tanks.find((t) => t.id === id)
  input.setAim(me.aim, me.pitch)
  note('3 × 3   •   До ' + goal + ' уничтожений', 2200)
  hitUntil = 0
}
function finish(me) {
  input.unlock()
  drive(0, false)
  const diff = game.score[me.team] - game.score[1 - me.team]
  pulse('heavy')
  modal(`<h2>${diff > 0 ? 'Победа' : diff < 0 ? 'Поражение' : 'Ничья'} · ${game.score[me.team]} – ${game.score[1 - me.team]}</h2>
    <p>Уничтожено · ${me.kills}<br>Урон · ${me.damage}<br>Потеряно машин · ${me.deaths}</p>
    ${session ? '' : '<button id="again" class="gold">ЕЩЁ БОЙ</button>'}
    <button id="leave">В АНГАР</button>`)
  $('leave').onclick = garage
  if ($('again'))
    $('again').onclick = () => {
      garage()
      $('play').click()
    }
}
function note(text, ms = 950) {
  $('notice').textContent = text
  noticeUntil = performance.now() + ms
}
function onShot(e, me) {
  if (e.kind === 'fire') {
    if (e.i === me.i) {
      pulse('heavy')
      tone(135, 0.72, 0.48, true)
    } else tone(100, 0.27, 0.04, true)
  } else if ((e.i === me.i || e.hit === me.i) && (e.outcome === 'ricochet' || e.outcome === 'blocked')) {
    const bounce = e.outcome === 'ricochet'
    const text = bounce ? 'Рикошет' : e.hit === me.i ? 'Броня выдержала' : 'Не пробил'
    note(text + ' · ' + e.angle + '°', 1250)
    pulse(bounce ? 'light' : 'medium')
    tone(bounce ? 1480 : 510, bounce ? 0.39 : 0.18, 0.11)
  } else if (e.i === me.i && e.dmg) {
    note(e.kill ? 'Цель уничтожена' : 'Пробитие · −' + e.dmg)
    pulse('medium')
    tone(360, 0.2, 0.11)
  } else if (e.hit === me.i) {
    hitUntil = performance.now() + 350
    pulse('rigid')
    tone(96, 0.52, 0.36, true)
  } else tone(100, 0.27, 0.04, true)
}
const ctx = $('map').getContext('2d')
function map(me) {
  ctx.clearRect(0, 0, 216, 216)
  ctx.save()
  ctx.translate(108, 108)
  ctx.scale(106 / extent, 106 / extent)
  ctx.fillStyle = '#ffddb855'
  for (const b of blocks) ctx.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
  for (const t of game.tanks) {
    if (t.dead) continue
    ctx.fillStyle = t === me ? '#ffd656' : t.team === me.team ? '#57e4ec' : '#ff715c'
    ctx.beginPath()
    ctx.arc(t.x, t.z, t === me ? 8 : 5.7, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.translate(me.x, me.z)
  ctx.save()
  ctx.rotate(me.yaw)
  ctx.fillStyle = '#ffdc61'
  ctx.beginPath()
  ctx.moveTo(0, -18)
  ctx.lineTo(-7, -6)
  ctx.lineTo(7, -6)
  ctx.fill()
  ctx.restore()
  ctx.rotate(input.aim)
  ctx.fillStyle = '#ffd65660'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(-23, -44)
  ctx.lineTo(23, -44)
  ctx.fill()
  ctx.restore()
}
function hud(me, now) {
  $('us').textContent = game.score[me.team]
  $('them').textContent = game.score[1 - me.team]
  const sec = Math.ceil(game.time)
  $('time').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
  const hp = types[me.type].hp
  $('health').firstElementChild.style.width = (me.hp / hp) * 100 + '%'
  $('health').lastElementChild.textContent = me.hp + ' / ' + hp
  $('velocity').textContent = Math.round(me.v * 3.6) + ' км/ч'
  $('reticle').lastElementChild.textContent = me.cool > 0 ? me.cool.toFixed(1) : ''
  $('fire').style.setProperty('--charge', 100 * (1 - Math.max(0, me.cool) / types[me.type].reload) + '%')
  $('reticle').hidden = dead
  $('notice').hidden = now > noticeUntil
  $('hud').classList.toggle('hit', now < hitUntil)
  $('revive').textContent = migrating
    ? 'Смена хоста…'
    : dead
      ? 'Возрождение через ' + Math.ceil(me.dead)
      : ''
  map(me)
}
let last = performance.now(),
  nextSend = 0,
  ended = false
function frame(now) {
  const dt = Math.max(0, Math.min(0.2, (now - last) / 1000))
  last = now
  if (!game) {
    ended = false
    view.show(selected, dt)
  } else if (!ended) {
    const inputs = session?.inputs || localInputs
    const action = input.read(dt)
    if (!migrating && (session || $('overlay').hidden)) {
      if (!session || session.room.isHost) {
        inputs.set(playerId, action)
        let remaining = dt
        while (remaining > 0) {
          const step = Math.min(remaining, 1 / 60)
          tick(game, inputs, step)
          remaining -= step
        }
        if (session && (now >= nextSend || game.over)) {
          session.publish(game)
          nextSend = now + 50
        }
      } else if (now >= nextSend || !!action.fire !== session.firing) {
        session.send(action)
        nextSend = now + 45
      }
    }
    const me = game.tanks.find((t) => t.id === playerId)
    if (!me) {
      failed('DISCONNECTED')
      return requestAnimationFrame(frame)
    }
    if (!dead && me.dead) {
      input.reset()
      input.setAim(me.team ? Math.PI : 0)
    }
    dead = !!me.dead
    if (!bumped && me.bump) pulse('medium')
    bumped = !!me.bump
    drive(me.v, !dead && !migrating && $('overlay').hidden)
    view.battle(game, me, input.aim, input.pitch, dt, (e) => onShot(e, me))
    hud(me, now)
    if (game.over) {
      ended = true
      finish(me)
    }
  }
  requestAnimationFrame(frame)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) drive(0, false)
})
requestAnimationFrame(frame)
