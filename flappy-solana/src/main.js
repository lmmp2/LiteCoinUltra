import { Buffer } from 'buffer'
window.Buffer = Buffer

import { createGame } from './game.js'
import {
  connectWallet,
  disconnectWallet,
  getWalletPublicKey,
  getBalance,
  submitScoreOnChain,
  loadLeaderboard,
  shortenAddress,
  getExplorerUrl,
  tryAutoConnect,
  requestAirdrop,
} from './solana.js'

// ─── DOM refs ─────────────────────────────────────────────────────────────────

const walletStatus   = document.getElementById('wallet-status')
const walletAddress  = document.getElementById('wallet-address')
const walletBalance  = document.getElementById('wallet-balance')
const connectBtn     = document.getElementById('connect-btn')
const disconnectBtn  = document.getElementById('disconnect-btn')
const currentScore   = document.getElementById('current-score')
const bestScore      = document.getElementById('best-score')
const solEarned      = document.getElementById('sol-earned')
const submitArea     = document.getElementById('submit-area')
const submitBtn      = document.getElementById('submit-score-btn')
const txStatus       = document.getElementById('tx-status')
const leaderboardList = document.getElementById('leaderboard-list')
const refreshLbBtn   = document.getElementById('refresh-lb-btn')
const gameHint       = document.getElementById('game-hint')

// ─── State ────────────────────────────────────────────────────────────────────

let game = null
let gameScene = null
let lastScore = 0
let bestLocal = parseInt(localStorage.getItem('flappy_best') || '0')
let walletConnected = false
let submitPending = false

// ─── Game Init ────────────────────────────────────────────────────────────────

function initGame() {
  game = createGame('game-container')

  // Wait for the GameScene to be ready, then hook callbacks
  game.events.on('ready', () => {
    hookGameScene()
  })

  // Phaser fires scene events differently — poll until scene is active
  const interval = setInterval(() => {
    const scene = game.scene.getScene('Game')
    if (scene && scene.sys.isActive()) {
      clearInterval(interval)
      gameScene = scene
      attachSceneCallbacks(scene)
    }
  }, 200)
}

function hookGameScene() {
  const scene = game.scene.getScene('Game')
  if (scene) {
    gameScene = scene
    attachSceneCallbacks(scene)
  }
}

function attachSceneCallbacks(scene) {
  scene.onScoreUpdate = (score) => {
    lastScore = score
    currentScore.textContent = score
  }

  scene.onGameOver = (score, best) => {
    lastScore = score
    bestLocal = best
    currentScore.textContent = score
    bestScore.textContent = best

    // Show submit button if wallet connected and score > 0
    if (walletConnected && score > 0) {
      submitArea.style.display = 'flex'
      submitBtn.style.display = 'inline-block'
      submitBtn.textContent = `⛓️ Submit Score (${score}) On-Chain`
      txStatus.textContent = ''
    }
  }

  // Re-attach on scene restart
  scene.events.on('create', () => {
    attachSceneCallbacks(scene)
    submitArea.style.display = 'none'
    submitBtn.style.display = 'none'
    txStatus.textContent = ''
    currentScore.textContent = '0'
  })
}

// ─── Wallet UI ────────────────────────────────────────────────────────────────

function setWalletConnected(pubkey) {
  walletConnected = true
  const addr = pubkey.toString()
  walletStatus.textContent = '🟢 Connected'
  walletAddress.textContent = shortenAddress(addr)
  connectBtn.style.display = 'none'
  disconnectBtn.style.display = 'inline-block'
  gameHint.textContent = 'Press SPACE or tap to flap · Submit score on-chain after game over'
  refreshBalance(pubkey)
}

function setWalletDisconnected() {
  walletConnected = false
  walletStatus.textContent = '🔴 Not Connected'
  walletAddress.textContent = ''
  walletBalance.textContent = ''
  connectBtn.style.display = 'inline-block'
  disconnectBtn.style.display = 'none'
  submitArea.style.display = 'none'
  gameHint.textContent = 'Connect wallet to save scores on-chain · Press SPACE or tap to flap'
}

async function refreshBalance(pubkey) {
  try {
    const bal = await getBalance(pubkey)
    walletBalance.textContent = `${bal.toFixed(4)} SOL`

    // Auto-airdrop if balance is very low on devnet
    if (bal < 0.01) {
      walletBalance.textContent = `${bal.toFixed(4)} SOL (airdropping...)`
      try {
        await requestAirdrop(pubkey)
        const newBal = await getBalance(pubkey)
        walletBalance.textContent = `${newBal.toFixed(4)} SOL`
      } catch (_) {
        walletBalance.textContent = `${bal.toFixed(4)} SOL`
      }
    }
  } catch (err) {
    walletBalance.textContent = 'Balance unavailable'
  }
}

// ─── Connect / Disconnect ─────────────────────────────────────────────────────

connectBtn.addEventListener('click', async () => {
  connectBtn.disabled = true
  connectBtn.textContent = 'Connecting...'

  try {
    const pubkey = await connectWallet()
    setWalletConnected(pubkey)
    renderLeaderboard()
  } catch (err) {
    if (err.message === 'NO_WALLET') {
      showWalletInstallPrompt()
    } else if (err.message === 'USER_REJECTED') {
      // User cancelled — silently reset
    } else {
      console.error('Wallet connect error:', err)
    }
  } finally {
    connectBtn.disabled = false
    connectBtn.textContent = 'Connect Wallet'
  }
})

disconnectBtn.addEventListener('click', async () => {
  await disconnectWallet()
  setWalletDisconnected()
})

function showWalletInstallPrompt() {
  const msg = document.createElement('div')
  msg.style.cssText = `
    position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
    background: #1a0a2e; border: 2px solid #9945ff; border-radius: 16px;
    padding: 32px; text-align: center; z-index: 1000; max-width: 360px;
    box-shadow: 0 0 60px rgba(153,69,255,0.4);
  `
  msg.innerHTML = `
    <h3 style="color:#14f195;margin-bottom:12px">Wallet Required</h3>
    <p style="color:#ccc;margin-bottom:20px;font-size:14px">
      Install <strong>Phantom</strong> or another Solana wallet to submit scores on-chain.
    </p>
    <a href="https://phantom.app" target="_blank" style="
      display:inline-block;background:linear-gradient(135deg,#9945ff,#14f195);
      color:white;padding:10px 24px;border-radius:8px;text-decoration:none;
      font-weight:700;margin-bottom:12px
    ">Get Phantom Wallet</a>
    <br>
    <button onclick="this.parentElement.remove()" style="
      background:none;border:1px solid #555;color:#aaa;padding:6px 16px;
      border-radius:6px;cursor:pointer;margin-top:8px
    ">Close</button>
  `
  document.body.appendChild(msg)
}

// ─── Score Submission ─────────────────────────────────────────────────────────

submitBtn.addEventListener('click', async () => {
  if (submitPending || !walletConnected || lastScore === 0) return
  submitPending = true
  submitBtn.disabled = true
  submitBtn.textContent = '⏳ Submitting...'
  txStatus.innerHTML = '<span class="spinner"></span> Sending transaction...'

  try {
    const txid = await submitScoreOnChain(lastScore)
    const explorerUrl = getExplorerUrl(txid)
    txStatus.innerHTML = `
      ✅ Score saved! 
      <a href="${explorerUrl}" target="_blank" style="color:#9945ff;text-decoration:underline">
        View on Explorer ↗
      </a>
    `
    submitBtn.style.display = 'none'
    renderLeaderboard()

    // Update SOL earned display (mock — 0.001 SOL per 10 points)
    const earned = (lastScore * 0.0001).toFixed(4)
    solEarned.textContent = earned

    // Refresh balance
    const pubkey = getWalletPublicKey()
    if (pubkey) refreshBalance(pubkey)
  } catch (err) {
    console.error('Submit error:', err)
    if (err.message?.includes('insufficient')) {
      txStatus.textContent = '❌ Insufficient SOL for fees. Airdropping...'
      try {
        const pubkey = getWalletPublicKey()
        await requestAirdrop(pubkey)
        txStatus.textContent = '✅ Airdrop received! Try submitting again.'
        submitBtn.disabled = false
        submitBtn.textContent = `⛓️ Submit Score (${lastScore}) On-Chain`
      } catch (_) {
        txStatus.textContent = '❌ Airdrop failed. Try again later.'
      }
    } else if (err.message?.includes('User rejected')) {
      txStatus.textContent = '❌ Transaction rejected by wallet.'
      submitBtn.disabled = false
      submitBtn.textContent = `⛓️ Submit Score (${lastScore}) On-Chain`
    } else {
      txStatus.textContent = `❌ Error: ${err.message || 'Unknown error'}`
      submitBtn.disabled = false
      submitBtn.textContent = `⛓️ Submit Score (${lastScore}) On-Chain`
    }
  } finally {
    submitPending = false
  }
})

// ─── Leaderboard ─────────────────────────────────────────────────────────────

const RANK_MEDALS = ['🥇', '🥈', '🥉']

function renderLeaderboard() {
  const entries = loadLeaderboard()
  leaderboardList.innerHTML = ''

  if (entries.length === 0) {
    leaderboardList.innerHTML = '<div class="leaderboard-empty">No scores yet — be the first!</div>'
    return
  }

  entries.forEach((entry, i) => {
    const div = document.createElement('div')
    div.className = `leaderboard-entry${i < 3 ? ` top-${i + 1}` : ''}`

    const rank = RANK_MEDALS[i] || `#${i + 1}`
    const addr = shortenAddress(entry.address)
    const txLink = entry.txid
      ? `<a href="${getExplorerUrl(entry.txid)}" target="_blank" class="lb-tx" title="View on Solana Explorer">⛓️ ${entry.txid.slice(0, 8)}...</a>`
      : ''

    div.innerHTML = `
      <span class="lb-rank">${rank}</span>
      <div class="lb-info">
        <div class="lb-address">${addr}</div>
        ${txLink}
      </div>
      <span class="lb-score">${entry.score}</span>
    `
    leaderboardList.appendChild(div)
  })
}

refreshLbBtn.addEventListener('click', renderLeaderboard)

// ─── Best score display ───────────────────────────────────────────────────────

bestScore.textContent = bestLocal

// ─── Auto-connect on load ─────────────────────────────────────────────────────

async function init() {
  // Render leaderboard from local storage immediately
  renderLeaderboard()

  // Try silent reconnect
  try {
    const pubkey = await tryAutoConnect()
    if (pubkey) setWalletConnected(pubkey)
  } catch (_) {}

  // Start game
  initGame()

  // Re-attach scene callbacks after each scene restart
  setInterval(() => {
    if (!game) return
    const scene = game.scene.getScene('Game')
    if (scene && scene.sys.isActive() && scene !== gameScene) {
      gameScene = scene
      attachSceneCallbacks(scene)
    }
  }, 500)
}

init()
