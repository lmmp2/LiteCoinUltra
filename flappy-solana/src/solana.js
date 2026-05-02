import { Buffer } from 'buffer'
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
  SystemProgram,
  LAMPORTS_PER_SOL,
  clusterApiUrl,
} from '@solana/web3.js'

// Polyfill Buffer for browser
window.Buffer = Buffer

// ─── Config ──────────────────────────────────────────────────────────────────

// We use Solana Devnet so no real SOL is needed.
// Scores are stored as on-chain memos (SPL Memo program) — no custom program
// deployment required, works immediately on any network.
const NETWORK = 'devnet'
const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')

// Local leaderboard key in localStorage (mirrors on-chain data for fast reads)
const LS_KEY = 'flappy_solana_leaderboard'
const LS_WALLET_KEY = 'flappy_solana_wallet'

// ─── State ────────────────────────────────────────────────────────────────────

let connection = null
let walletPublicKey = null
let walletProvider = null

// ─── Connection ───────────────────────────────────────────────────────────────

export function getConnection() {
  if (!connection) {
    connection = new Connection(clusterApiUrl(NETWORK), 'confirmed')
  }
  return connection
}

// ─── Wallet ───────────────────────────────────────────────────────────────────

function getProvider() {
  if ('phantom' in window) {
    const provider = window.phantom?.solana
    if (provider?.isPhantom) return provider
  }
  // Fallback: any injected Solana wallet
  if ('solana' in window) return window.solana
  return null
}

export async function connectWallet() {
  const provider = getProvider()
  if (!provider) {
    throw new Error('NO_WALLET')
  }

  try {
    const resp = await provider.connect()
    walletPublicKey = resp.publicKey
    walletProvider = provider
    localStorage.setItem(LS_WALLET_KEY, walletPublicKey.toString())
    return walletPublicKey
  } catch (err) {
    if (err.code === 4001) throw new Error('USER_REJECTED')
    throw err
  }
}

export async function disconnectWallet() {
  if (walletProvider) {
    try { await walletProvider.disconnect() } catch (_) {}
  }
  walletPublicKey = null
  walletProvider = null
  localStorage.removeItem(LS_WALLET_KEY)
}

export function getWalletPublicKey() {
  return walletPublicKey
}

export async function getBalance(pubkey) {
  const conn = getConnection()
  const lamports = await conn.getBalance(pubkey)
  return lamports / LAMPORTS_PER_SOL
}

// Try to reconnect silently on page load (if wallet was previously connected)
export async function tryAutoConnect() {
  const provider = getProvider()
  if (!provider) return null
  try {
    // Only reconnect if wallet is already unlocked and trusted
    if (provider.isConnected) {
      const resp = await provider.connect({ onlyIfTrusted: true })
      walletPublicKey = resp.publicKey
      walletProvider = provider
      return walletPublicKey
    }
  } catch (_) {}
  return null
}

// ─── Score Submission ─────────────────────────────────────────────────────────

/**
 * Submits a score on-chain using the SPL Memo program.
 * The memo encodes: "FLAPPY_SCORE:<score>:<timestamp>"
 * This is verifiable on-chain via any Solana explorer.
 */
export async function submitScoreOnChain(score) {
  if (!walletPublicKey || !walletProvider) {
    throw new Error('Wallet not connected')
  }

  const conn = getConnection()
  const timestamp = Date.now()
  const memoText = `FLAPPY_SCORE:${score}:${timestamp}`

  const memoInstruction = new TransactionInstruction({
    keys: [{ pubkey: walletPublicKey, isSigner: true, isWritable: false }],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(memoText, 'utf8'),
  })

  const transaction = new Transaction().add(memoInstruction)
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash()
  transaction.recentBlockhash = blockhash
  transaction.feePayer = walletPublicKey

  // Sign and send via wallet
  const signed = await walletProvider.signTransaction(transaction)
  const txid = await conn.sendRawTransaction(signed.serialize())

  // Wait for confirmation
  await conn.confirmTransaction({ signature: txid, blockhash, lastValidBlockHeight }, 'confirmed')

  // Persist to local leaderboard
  saveToLeaderboard({
    address: walletPublicKey.toString(),
    score,
    timestamp,
    txid,
  })

  return txid
}

// ─── Leaderboard ─────────────────────────────────────────────────────────────

function saveToLeaderboard(entry) {
  const lb = loadLeaderboard()

  // Keep only the best score per wallet
  const existing = lb.findIndex(e => e.address === entry.address)
  if (existing >= 0) {
    if (entry.score > lb[existing].score) {
      lb[existing] = entry
    }
  } else {
    lb.push(entry)
  }

  // Sort descending by score, keep top 10
  lb.sort((a, b) => b.score - a.score)
  const top10 = lb.slice(0, 10)
  localStorage.setItem(LS_KEY, JSON.stringify(top10))
  return top10
}

export function loadLeaderboard() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '[]')
  } catch {
    return []
  }
}

export function shortenAddress(addr) {
  if (!addr) return ''
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`
}

export function getExplorerUrl(txid) {
  return `https://explorer.solana.com/tx/${txid}?cluster=devnet`
}

// ─── Airdrop (Devnet only) ────────────────────────────────────────────────────

export async function requestAirdrop(pubkey) {
  const conn = getConnection()
  const sig = await conn.requestAirdrop(pubkey, LAMPORTS_PER_SOL)
  await conn.confirmTransaction(sig)
  return sig
}
