import Phaser from 'phaser'

// ─── Constants ────────────────────────────────────────────────────────────────

const W = 480
const H = 640
const GRAVITY = 1400
const FLAP_VELOCITY = -420
const PIPE_SPEED = 220
const PIPE_GAP = 160
const PIPE_INTERVAL = 1600   // ms between pipe spawns
const GROUND_HEIGHT = 80
const BIRD_X = 100

// Solana purple / green palette
const COLORS = {
  sky_top:    0x0d1b2a,
  sky_bottom: 0x1a0a2e,
  ground:     0x14f195,
  ground_top: 0x0d9e6a,
  pipe:       0x9945ff,
  pipe_cap:   0x7b2fe0,
  bird:       0xffd700,
  bird_eye:   0x0a0a1a,
  bird_beak:  0xff8c00,
  star:       0xffffff,
  score_text: 0xffffff,
}

// ─── Boot Scene ───────────────────────────────────────────────────────────────

class BootScene extends Phaser.Scene {
  constructor() { super('Boot') }

  create() {
    // Generate all textures procedurally — no external assets needed

    // Sky gradient background
    const skyGfx = this.make.graphics({ x: 0, y: 0, add: false })
    for (let y = 0; y < H; y++) {
      const t = y / H
      const r = Phaser.Math.Linear(0x0d, 0x1a, t)
      const g = Phaser.Math.Linear(0x1b, 0x0a, t)
      const b = Phaser.Math.Linear(0x2a, 0x2e, t)
      skyGfx.fillStyle(Phaser.Display.Color.GetColor(r, g, b))
      skyGfx.fillRect(0, y, W, 1)
    }
    skyGfx.generateTexture('sky', W, H)
    skyGfx.destroy()

    // Stars
    const starGfx = this.make.graphics({ x: 0, y: 0, add: false })
    starGfx.fillStyle(0x000000, 0)
    starGfx.fillRect(0, 0, W, H)
    for (let i = 0; i < 60; i++) {
      const sx = Phaser.Math.Between(0, W)
      const sy = Phaser.Math.Between(0, H - GROUND_HEIGHT - 40)
      const size = Math.random() < 0.2 ? 2 : 1
      const alpha = Phaser.Math.FloatBetween(0.3, 1.0)
      starGfx.fillStyle(0xffffff, alpha)
      starGfx.fillRect(sx, sy, size, size)
    }
    starGfx.generateTexture('stars', W, H)
    starGfx.destroy()

    // Bird body (32x32)
    const birdGfx = this.make.graphics({ x: 0, y: 0, add: false })
    // Body
    birdGfx.fillStyle(0xffd700)
    birdGfx.fillEllipse(16, 16, 28, 24)
    // Wing
    birdGfx.fillStyle(0xffa500)
    birdGfx.fillEllipse(12, 20, 16, 10)
    // Eye white
    birdGfx.fillStyle(0xffffff)
    birdGfx.fillCircle(22, 11, 6)
    // Eye pupil
    birdGfx.fillStyle(0x0a0a1a)
    birdGfx.fillCircle(24, 11, 3)
    // Eye shine
    birdGfx.fillStyle(0xffffff)
    birdGfx.fillCircle(25, 10, 1)
    // Beak
    birdGfx.fillStyle(0xff8c00)
    birdGfx.fillTriangle(28, 14, 32, 16, 28, 18)
    birdGfx.generateTexture('bird', 32, 32)
    birdGfx.destroy()

    // Pipe segment (64 wide, 32 tall tile)
    const pipeGfx = this.make.graphics({ x: 0, y: 0, add: false })
    pipeGfx.fillStyle(0x9945ff)
    pipeGfx.fillRect(0, 0, 64, 32)
    // Highlight
    pipeGfx.fillStyle(0xb06aff, 0.5)
    pipeGfx.fillRect(4, 0, 8, 32)
    // Shadow
    pipeGfx.fillStyle(0x6020cc, 0.5)
    pipeGfx.fillRect(52, 0, 12, 32)
    pipeGfx.generateTexture('pipe', 64, 32)
    pipeGfx.destroy()

    // Pipe cap (72 wide, 24 tall)
    const capGfx = this.make.graphics({ x: 0, y: 0, add: false })
    capGfx.fillStyle(0x7b2fe0)
    capGfx.fillRect(0, 0, 72, 24)
    capGfx.fillStyle(0x9945ff, 0.6)
    capGfx.fillRect(4, 2, 10, 20)
    capGfx.fillStyle(0x5010b0, 0.6)
    capGfx.fillRect(58, 2, 14, 20)
    capGfx.generateTexture('pipe_cap', 72, 24)
    capGfx.destroy()

    // Ground (W x GROUND_HEIGHT)
    const groundGfx = this.make.graphics({ x: 0, y: 0, add: false })
    groundGfx.fillStyle(0x14f195)
    groundGfx.fillRect(0, 0, W, GROUND_HEIGHT)
    groundGfx.fillStyle(0x0d9e6a)
    groundGfx.fillRect(0, 0, W, 8)
    // Grass tufts
    for (let x = 0; x < W; x += 20) {
      groundGfx.fillStyle(0x0d9e6a)
      groundGfx.fillTriangle(x, 0, x + 6, -10, x + 12, 0)
    }
    groundGfx.generateTexture('ground', W, GROUND_HEIGHT)
    groundGfx.destroy()

    // Coin (SOL logo placeholder — circle with ◎)
    const coinGfx = this.make.graphics({ x: 0, y: 0, add: false })
    coinGfx.fillStyle(0x14f195)
    coinGfx.fillCircle(12, 12, 12)
    coinGfx.fillStyle(0x0a0a1a)
    coinGfx.fillCircle(12, 12, 8)
    coinGfx.fillStyle(0x14f195)
    coinGfx.fillCircle(12, 12, 5)
    coinGfx.generateTexture('coin', 24, 24)
    coinGfx.destroy()

    this.scene.start('Game')
  }
}

// ─── Game Scene ───────────────────────────────────────────────────────────────

class GameScene extends Phaser.Scene {
  constructor() { super('Game') }

  init() {
    this.score = 0
    this.gameOver = false
    this.gameStarted = false
    this.pipeTimer = null
    this.lastScore = 0
  }

  create() {
    // Background
    this.add.image(W / 2, H / 2, 'sky')
    this.stars = this.add.image(W / 2, H / 2, 'stars')

    // Twinkle stars
    this.tweens.add({
      targets: this.stars,
      alpha: { from: 0.6, to: 1 },
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    })

    // Ground group (scrolling)
    this.grounds = this.physics.add.staticGroup()
    this._spawnGround()

    // Pipes group
    this.pipes = this.physics.add.group()

    // Bird
    this.bird = this.physics.add.sprite(BIRD_X, H / 2 - 60, 'bird')
    this.bird.setCollideWorldBounds(false)
    this.bird.body.setGravityY(GRAVITY)
    this.bird.body.allowGravity = false  // disabled until game starts
    this.bird.setDepth(10)

    // Idle bob animation
    this.idleTween = this.tweens.add({
      targets: this.bird,
      y: this.bird.y + 12,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    })

    // Score text (in-game)
    this.scoreTxt = this.add.text(W / 2, 60, '0', {
      fontSize: '52px',
      fontFamily: 'Arial Black, sans-serif',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 6,
    }).setOrigin(0.5).setDepth(20).setAlpha(0)

    // "Tap to start" overlay
    this.startOverlay = this._createStartOverlay()

    // "Game Over" overlay (hidden initially)
    this.gameOverOverlay = this._createGameOverOverlay()
    this.gameOverOverlay.setVisible(false)

    // Input
    this.input.keyboard.on('keydown-SPACE', this._handleFlap, this)
    this.input.on('pointerdown', this._handleFlap, this)

    // Colliders (registered but inactive until game starts)
    this.physics.add.collider(this.bird, this.grounds, this._onDeath, null, this)
    this.physics.add.overlap(this.bird, this.pipes, this._onDeath, null, this)

    // Particle emitter for flap effect
    this._setupParticles()

    // Expose score callback hook (set by main.js)
    this.onScoreUpdate = null
    this.onGameOver = null
  }

  _setupParticles() {
    // Simple manual particle pool
    this.flapParticles = []
    for (let i = 0; i < 8; i++) {
      const p = this.add.circle(0, 0, 3, 0xffd700, 0)
      this.flapParticles.push({ obj: p, active: false })
    }
  }

  _emitFlapParticles() {
    const inactive = this.flapParticles.filter(p => !p.active)
    const count = Math.min(4, inactive.length)
    for (let i = 0; i < count; i++) {
      const p = inactive[i]
      p.active = true
      p.obj.setPosition(this.bird.x - 10, this.bird.y + 8)
      p.obj.setAlpha(1)
      this.tweens.add({
        targets: p.obj,
        x: p.obj.x - Phaser.Math.Between(20, 50),
        y: p.obj.y + Phaser.Math.Between(-20, 20),
        alpha: 0,
        duration: 400,
        onComplete: () => { p.active = false },
      })
    }
  }

  _createStartOverlay() {
    const container = this.add.container(W / 2, H / 2 - 40)

    const bg = this.add.rectangle(0, 0, 300, 180, 0x000000, 0.6)
    bg.setStrokeStyle(2, 0x9945ff)

    const title = this.add.text(0, -60, '🐦 FLAPPY SOLANA', {
      fontSize: '22px',
      fontFamily: 'Arial Black, sans-serif',
      color: '#14f195',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5)

    const hint = this.add.text(0, -10, 'PRESS SPACE or TAP', {
      fontSize: '18px',
      fontFamily: 'Arial, sans-serif',
      color: '#ffffff',
    }).setOrigin(0.5)

    const sub = this.add.text(0, 30, 'to start flapping!', {
      fontSize: '14px',
      fontFamily: 'Arial, sans-serif',
      color: '#aaaaaa',
    }).setOrigin(0.5)

    const sol = this.add.text(0, 65, '⛓️ Scores saved on Solana', {
      fontSize: '12px',
      fontFamily: 'Arial, sans-serif',
      color: '#9945ff',
    }).setOrigin(0.5)

    container.add([bg, title, hint, sub, sol])

    // Pulse animation
    this.tweens.add({
      targets: hint,
      alpha: { from: 1, to: 0.3 },
      duration: 800,
      yoyo: true,
      repeat: -1,
    })

    return container
  }

  _createGameOverOverlay() {
    const container = this.add.container(W / 2, H / 2 - 60)
    container.setDepth(30)

    const bg = this.add.rectangle(0, 0, 320, 220, 0x000000, 0.8)
    bg.setStrokeStyle(2, 0xff4444)

    const title = this.add.text(0, -80, 'GAME OVER', {
      fontSize: '36px',
      fontFamily: 'Arial Black, sans-serif',
      color: '#ff4444',
      stroke: '#000000',
      strokeThickness: 6,
    }).setOrigin(0.5)

    this.goScoreText = this.add.text(0, -30, 'Score: 0', {
      fontSize: '24px',
      fontFamily: 'Arial, sans-serif',
      color: '#14f195',
    }).setOrigin(0.5)

    this.goBestText = this.add.text(0, 10, 'Best: 0', {
      fontSize: '18px',
      fontFamily: 'Arial, sans-serif',
      color: '#ffffff',
    }).setOrigin(0.5)

    const restart = this.add.text(0, 60, '[ SPACE / TAP to Restart ]', {
      fontSize: '14px',
      fontFamily: 'Arial, sans-serif',
      color: '#aaaaaa',
    }).setOrigin(0.5)

    this.tweens.add({
      targets: restart,
      alpha: { from: 1, to: 0.3 },
      duration: 700,
      yoyo: true,
      repeat: -1,
    })

    const chain = this.add.text(0, 95, '⛓️ Submit score on-chain →', {
      fontSize: '13px',
      fontFamily: 'Arial, sans-serif',
      color: '#9945ff',
    }).setOrigin(0.5)

    container.add([bg, title, this.goScoreText, this.goBestText, restart, chain])
    return container
  }

  _spawnGround() {
    // Two ground tiles for seamless scrolling
    for (let x = 0; x < W * 2; x += W) {
      const g = this.grounds.create(x + W / 2, H - GROUND_HEIGHT / 2, 'ground')
      g.setDisplaySize(W, GROUND_HEIGHT)
      g.refreshBody()
    }
  }

  _startGame() {
    if (this.gameStarted && !this.gameOver) return

    if (this.gameOver) {
      this.scene.restart()
      return
    }

    this.gameStarted = true
    this.startOverlay.setVisible(false)
    this.scoreTxt.setAlpha(1)

    // Enable gravity
    this.bird.body.allowGravity = true
    this.idleTween.stop()
    this._flap()

    // Start pipe spawning
    this.pipeTimer = this.time.addEvent({
      delay: PIPE_INTERVAL,
      callback: this._spawnPipe,
      callbackScope: this,
      loop: true,
    })

    // Spawn first pipe immediately
    this._spawnPipe()
  }

  _handleFlap() {
    if (!this.gameStarted || this.gameOver) {
      this._startGame()
    } else {
      this._flap()
    }
  }

  _flap() {
    this.bird.setVelocityY(FLAP_VELOCITY)
    this._emitFlapParticles()

    // Wing flap tween
    this.tweens.add({
      targets: this.bird,
      angle: -25,
      duration: 80,
      yoyo: true,
      ease: 'Power2',
    })
  }

  _spawnPipe() {
    const minY = 120
    const maxY = H - GROUND_HEIGHT - PIPE_GAP - 120
    const gapY = Phaser.Math.Between(minY, maxY)

    const pipeWidth = 64
    const capWidth = 72

    // ── Top pipe ──
    const topHeight = gapY
    const topPipe = this.add.tileSprite(W + pipeWidth / 2, topHeight / 2, pipeWidth, topHeight, 'pipe')
    this.physics.add.existing(topPipe)
    topPipe.body.setVelocityX(-PIPE_SPEED)
    topPipe.body.allowGravity = false
    topPipe.body.immovable = true

    const topCap = this.physics.add.image(W + pipeWidth / 2, topHeight - 12, 'pipe_cap')
    topCap.body.setVelocityX(-PIPE_SPEED)
    topCap.body.allowGravity = false
    topCap.body.immovable = true
    topCap.setDisplaySize(capWidth, 24)

    // ── Bottom pipe ──
    const bottomY = gapY + PIPE_GAP
    const bottomHeight = H - GROUND_HEIGHT - bottomY
    const bottomPipe = this.add.tileSprite(
      W + pipeWidth / 2,
      bottomY + bottomHeight / 2,
      pipeWidth,
      bottomHeight,
      'pipe'
    )
    this.physics.add.existing(bottomPipe)
    bottomPipe.body.setVelocityX(-PIPE_SPEED)
    bottomPipe.body.allowGravity = false
    bottomPipe.body.immovable = true

    const bottomCap = this.physics.add.image(W + pipeWidth / 2, bottomY + 12, 'pipe_cap')
    bottomCap.body.setVelocityX(-PIPE_SPEED)
    bottomCap.body.allowGravity = false
    bottomCap.body.immovable = true
    bottomCap.setDisplaySize(capWidth, 24)

    // Score trigger (invisible zone between pipes)
    const trigger = this.add.zone(W + pipeWidth / 2, gapY + PIPE_GAP / 2, 4, PIPE_GAP)
    this.physics.add.existing(trigger)
    trigger.body.setVelocityX(-PIPE_SPEED)
    trigger.body.allowGravity = false
    trigger.scored = false

    // Group all parts together for cleanup
    const group = [topPipe, topCap, bottomPipe, bottomCap, trigger]
    group.forEach(obj => {
      this.pipes.add(obj)
      obj._pipeGroup = group
    })
    trigger._isScoreTrigger = true

    // Glow effect on pipes
    this.tweens.add({
      targets: [topPipe, bottomPipe],
      alpha: { from: 1, to: 0.85 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    })
  }

  _onDeath() {
    if (this.gameOver) return
    this.gameOver = true

    if (this.pipeTimer) this.pipeTimer.remove()

    // Stop all pipes
    this.pipes.getChildren().forEach(p => {
      if (p.body) p.body.setVelocityX(0)
    })

    // Bird death animation
    this.bird.body.allowGravity = true
    this.bird.setVelocityY(-200)
    this.tweens.add({
      targets: this.bird,
      angle: 90,
      duration: 400,
      ease: 'Power2',
    })

    // Screen flash
    const flash = this.add.rectangle(W / 2, H / 2, W, H, 0xffffff, 0.6)
    flash.setDepth(50)
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 300,
      onComplete: () => flash.destroy(),
    })

    // Update best score
    const best = Math.max(this.score, parseInt(localStorage.getItem('flappy_best') || '0'))
    localStorage.setItem('flappy_best', best.toString())

    // Show game over overlay
    this.time.delayedCall(500, () => {
      this.goScoreText.setText(`Score: ${this.score}`)
      this.goBestText.setText(`Best: ${best}`)
      this.gameOverOverlay.setVisible(true)

      // Notify main.js
      if (this.onGameOver) this.onGameOver(this.score, best)
    })
  }

  update() {
    if (!this.gameStarted || this.gameOver) return

    // Rotate bird based on velocity
    const vy = this.bird.body.velocity.y
    const targetAngle = Phaser.Math.Clamp(vy * 0.06, -25, 70)
    this.bird.angle = Phaser.Math.Linear(this.bird.angle, targetAngle, 0.15)

    // Kill bird if it flies off top
    if (this.bird.y < -this.bird.height) {
      this._onDeath()
      return
    }

    // Scroll ground
    this.grounds.getChildren().forEach(g => {
      g.x -= PIPE_SPEED * (1 / 60)
      if (g.x < -W / 2) g.x += W * 2
      g.refreshBody()
    })

    // Check score triggers and clean up off-screen pipes
    this.pipes.getChildren().forEach(obj => {
      if (!obj.body) return

      // Score trigger
      if (obj._isScoreTrigger && !obj.scored) {
        if (obj.x < BIRD_X) {
          obj.scored = true
          this.score++
          this.scoreTxt.setText(this.score.toString())

          // Score pop animation
          this.tweens.add({
            targets: this.scoreTxt,
            scaleX: 1.4,
            scaleY: 1.4,
            duration: 80,
            yoyo: true,
            ease: 'Power2',
          })

          if (this.onScoreUpdate) this.onScoreUpdate(this.score)
        }
      }

      // Remove off-screen objects
      if (obj.x < -100) {
        obj.destroy()
      }
    })
  }
}

// ─── Phaser Config & Factory ──────────────────────────────────────────────────

export function createGame(containerId) {
  const config = {
    type: Phaser.AUTO,
    width: W,
    height: H,
    parent: containerId,
    backgroundColor: '#0d1b2a',
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { y: 0 },
        debug: false,
      },
    },
    scene: [BootScene, GameScene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
  }

  return new Phaser.Game(config)
}

export { W as GAME_WIDTH, H as GAME_HEIGHT }
