import { Connection, PublicKey, ParsedTransactionWithMeta } from '@solana/web3.js';
import { TokenCandidate, WhaleInfo } from '../types.js';
import { config } from '../config.js';
import { c } from '../utils/ui.js';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// CJS globals __dirname available natively (no "type":"module" in package.json)
declare const __dirname: string;

interface SmartWallet {
  name: string;
  wallet: string;
  winRate: string;
  source: string;
}

// Token Program & Raydium IDs
const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const RAYDIUM_LIQUIDITY_PROGRAM = '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8';
const KNOWN_DEX_PROGRAMS = new Set([
  RAYDIUM_LIQUIDITY_PROGRAM,
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc', // Orca Whirlpool
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',  // Pump.fun
  'LBUZKhRxPF3XUpBCjp4YzTKgLe4uxCMztpYGNy3BPEP', // Meteora DLMM
]);

export class SmartMoneyListener {
  private connection: Connection;
  private wallets: SmartWallet[] = [];
  private subscriptionIds: number[] = [];
  private onToken: (token: TokenCandidate) => void;
  private isActive = false;

  constructor(onToken: (token: TokenCandidate) => void) {
    this.onToken = onToken;
    // Connection menerima URL HTTP/HTTPS; wsEndpoint terpisah (otomatis konversi ke WSS)
    const wsEndpoint = config.solanaRpcUrl
      .replace('https://', 'wss://')
      .replace('http://', 'ws://');
    this.connection = new Connection(config.solanaRpcUrl, { wsEndpoint });
    this.loadWallets();
  }

  private loadWallets() {
    try {
      // Gunakan __dirname dari CommonJS (kompatibel dengan project tanpa "type":"module")
      const walletsPath = resolve(__dirname, '..', '..', 'src', 'data', 'smart_wallets.json');
      const raw = readFileSync(walletsPath, 'utf-8');
      this.wallets = JSON.parse(raw);
      console.log(
        `  ${c.brightYellow}🐳 Smart Money:${c.reset} ${c.white}Memuat ${this.wallets.length} wallet whale terdaftar...${c.reset}`
      );
    } catch (err) {
      console.error(`  ${c.red}[SmartMoney] Gagal memuat smart_wallets.json:${c.reset}`, err);
      this.wallets = [];
    }
  }

  async start() {
    if (this.isActive) return;
    this.isActive = true;

    if (this.wallets.length === 0) {
      console.log(`  ${c.gray}[SmartMoney] Tidak ada wallet terdaftar, listener tidak aktif.${c.reset}`);
      return;
    }

    console.log(
      `\n${c.bgYellow}${c.black}${c.bold} 🐳 SMART MONEY TRACKER ${c.reset} ${c.brightYellow}Memantau ${this.wallets.length} wallet whale via Solana RPC...${c.reset}`
    );

    for (const smartWallet of this.wallets) {
      try {
        const pubkey = new PublicKey(smartWallet.wallet);
        const subId = this.connection.onLogs(
          pubkey,
          async (logs) => {
            if (!this.isActive) return;
            // Filter: hanya proses log yang mengandung aktivitas DEX/swap
            const logStr = logs.logs.join(' ');
            const isDexActivity = [...KNOWN_DEX_PROGRAMS].some(prog => logStr.includes(prog)) ||
              logStr.includes('Instruction: Swap') ||
              logStr.includes('ray_log') ||
              logStr.includes('initialize2') ||
              logStr.includes('InitializePool');

            if (!isDexActivity) return;

            await this.processTransaction(logs.signature, smartWallet);
          },
          'confirmed'
        );
        this.subscriptionIds.push(subId);
      } catch (err) {
        console.error(`  ${c.red}[SmartMoney] Gagal subscribe ke wallet ${smartWallet.name}:${c.reset}`, err);
      }
    }

    console.log(
      `  ${c.gray}└─ Subscription aktif untuk ${this.subscriptionIds.length} wallet${c.reset}`
    );
  }

  private async processTransaction(signature: string, whale: SmartWallet) {
    try {
      const tx = await this.connection.getParsedTransaction(signature, {
        maxSupportedTransactionVersion: 0,
        commitment: 'confirmed',
      });

      if (!tx || !tx.meta) return;

      const mintAddress = this.extractBoughtToken(tx, whale.wallet);
      if (!mintAddress) return;

      // Hitung estimasi SOL yang digunakan
      const feePayer = tx.transaction.message.accountKeys[0]?.pubkey.toBase58();
      const preBalances = tx.meta.preBalances;
      const postBalances = tx.meta.postBalances;
      const solSpent = feePayer ? Math.max(0, (preBalances[0] - postBalances[0]) / 1e9) : 0;

      // Jangan proses jika transaksi terlalu kecil (dust / gas saja)
      if (solSpent < 0.05) return;

      const whaleInfo: WhaleInfo = {
        name: whale.name,
        walletAddress: whale.wallet,
        amountSol: Math.round(solSpent * 100) / 100,
        winRate: whale.winRate,
        source: whale.source,
      };

      const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
      console.log(
        `\n${c.bgYellow}${c.black}${c.bold} 🐳 WHALE ALERT ${c.reset}` +
        ` ${c.brightYellow}${c.bold}${whale.name}${c.reset}` +
        ` ${c.gray}(WinRate: ${whale.winRate})${c.reset}` +
        ` ${c.white}membeli token baru!${c.reset}` +
        ` ${c.dim}[${time}]${c.reset}` +
        `\n  ${c.gray}└─ Mint: ${mintAddress.slice(0, 8)}...${mintAddress.slice(-6)} | SOL spent: ~${solSpent.toFixed(2)} SOL${c.reset}`
      );

      // Kirim ke pipeline utama scanner
      this.onToken({
        source: 'smartmoney',
        mint: mintAddress,
        name: `SmartMoney Pick`,
        symbol: mintAddress.slice(0, 6).toUpperCase(),
        createdAt: Date.now(),
        whaleInfo,
      });
    } catch {
      // Abaikan error transaksi individual (timeout, not found, dll)
    }
  }

  private extractBoughtToken(tx: ParsedTransactionWithMeta, whaleWallet: string): string | null {
    try {
      const { preTokenBalances, postTokenBalances } = tx.meta!;
      if (!preTokenBalances || !postTokenBalances) return null;

      // Cari token yang bertambah di wallet si whale (net positive)
      const preMap = new Map<string, { mint: string; amount: number }>();
      for (const b of preTokenBalances) {
        if (b.owner === whaleWallet) {
          preMap.set(b.mint, { mint: b.mint, amount: b.uiTokenAmount.uiAmount || 0 });
        }
      }

      for (const b of postTokenBalances) {
        if (b.owner === whaleWallet) {
          const pre = preMap.get(b.mint);
          const preAmount = pre?.amount || 0;
          const postAmount = b.uiTokenAmount.uiAmount || 0;
          // Token bertambah = whale membeli token ini
          if (postAmount > preAmount && postAmount > 0) {
            return b.mint;
          }
        }
      }

      // Fallback: cari token yang baru muncul di postTokenBalances tapi tidak ada di preTokenBalances
      const preMints = new Set(preTokenBalances.filter(b => b.owner === whaleWallet).map(b => b.mint));
      for (const b of postTokenBalances) {
        if (b.owner === whaleWallet && !preMints.has(b.mint)) {
          return b.mint;
        }
      }

      return null;
    } catch {
      return null;
    }
  }

  stop() {
    this.isActive = false;
    for (const subId of this.subscriptionIds) {
      this.connection.removeOnLogsListener(subId).catch(() => {});
    }
    this.subscriptionIds = [];
    console.log(`  ${c.gray}[SmartMoney] Listener dihentikan.${c.reset}`);
  }
}
