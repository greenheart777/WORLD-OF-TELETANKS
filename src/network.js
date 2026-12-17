import { createGame, types, clamp, wrap, minPitch, maxPitch } from './game.js'

export class Session {
  constructor(callbacks, type) {
    this.callbacks = callbacks
    this.type = type
    this.inputs = new Map()
    this.picks = new Map()
    this.received = new Map()
    this.sequence = 0
    this.firing = false
    this.closed = false
  }
  async open(mode, name, code) {
    const server = SOUKAI_ORIGIN
    const { Soukai } = await import(server + '/soukai.js')
    if (this.closed) return
    const client = (this.client = new Soukai({
      server,
      game: 'teletanks-3v3-v3',
      name,
    }))
    await client.ready
    if (this.closed) return client.destroy()
    this.quick = mode === 'quick'
    client.on('disconnected', () => {
      if (!this.closed && !this.room) this.callbacks.failed('DISCONNECTED')
    })
    const room = (this.room = await (this.quick
      ? client.quickMatch({ players: 2 })
      : mode === 'host'
        ? client.createRoom({ maxPlayers: 6 })
        : client.joinRoom(code)))
    if (this.closed) return client.destroy()
    this.picks.set(room.me.id, this.type)
    room.on('pick', (type, from) => {
      if (!room.isHost || !Number.isInteger(type) || !types[type]) return
      this.picks.set(from.id, type)
      this.refresh()
    })
    room.on('control', (input, from) => {
      if (
        !room.isHost ||
        !Number.isFinite(input?.aim) ||
        !Number.isFinite(input.pitch) ||
        !Number.isFinite(input.drive) ||
        !Number.isFinite(input.turn) ||
        !Number.isSafeInteger(input.seq)
      )
        return
      if (input.seq <= (this.received.get(from.id) ?? -1)) return
      this.received.set(from.id, input.seq)
      const previous = this.inputs.get(from.id)
      this.inputs.set(from.id, {
        drive: clamp(input.drive, -1, 1),
        turn: clamp(input.turn, -1, 1),
        tap: previous?.tap || (!previous?.fire && input.fire === true),
        aim: wrap(input.aim),
        pitch: clamp(input.pitch, minPitch, maxPitch),
        fire: input.fire === true,
        expires: performance.now() + 400,
      })
    })
    room.on('state', (state) => {
      if (!room.isHost && state.game) this.callbacks.snapshot(state.game, room.me.id)
    })
    room.on('close', () => {
      if (!this.closed) this.callbacks.failed('DISCONNECTED')
    })
    room.on('host-lost', () => this.callbacks.migrating(true))
    room.on('host-change', () => {
      this.callbacks.migrating(false)
      if (!room.state.game && !room.isHost) room.sendTo(room.host.id, 'pick', this.type)
      this.refresh()
    })
    room.on('join', () => this.refresh())
    room.on('leave', () => this.refresh())
    if (!room.isHost) room.sendTo(room.host.id, 'pick', this.type)
    if (room.state.game) this.callbacks.snapshot(room.state.game, room.me.id)
    else this.refresh()
  }
  refresh() {
    const r = this.room
    if (this.closed || r.state.game) return
    const ready = r.players.every((p) => this.picks.has(p.id))
    if (this.quick && r.isHost && ready && r.players.length === 2) this.start()
    else this.callbacks.lobby(r, this.quick, ready)
  }
  start() {
    const r = this.room
    if (!r?.isHost || r.state.game) return
    r.lock(true)
    const game = createGame(
      r.players.map((p) => ({ id: p.id, name: p.name, type: this.picks.get(p.id) ?? 0 }))
    )
    r.setState({ game })
    this.callbacks.snapshot(game, r.me.id)
  }
  send(input) {
    const r = this.room
    const fire = !!input.fire
    if (!r.isHost && r.host)
      r.sendTo(
        r.host.id,
        'control',
        { drive: 0, turn: 0, ...input, seq: ++this.sequence },
        { reliable: fire !== this.firing }
      )
    this.firing = fire
  }
  publish(game) {
    const r = this.room,
      now = performance.now()
    const ids = new Set(r.players.map((p) => p.id))
    for (const t of game.tanks) {
      if (t.id && !ids.has(t.id)) t.id = null
      if (this.inputs.get(t.id)?.expires < now) this.inputs.delete(t.id)
    }
    r.setState({ game })
  }
  close() {
    this.closed = true
    this.client?.cancelQuickMatch()
    this.client?.destroy()
  }
}
