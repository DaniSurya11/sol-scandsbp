import WebSocket from 'ws';
import { TokenCandidate } from '../types.js';
import { config } from '../config.js';

export class PumpFunListener {
  private ws: WebSocket | null = null;
  private onTokenCallback: ((token: TokenCandidate) => void) | null = null;
  private isRunning: boolean = false;

  constructor(onToken: (token: TokenCandidate) => void) {
    this.onTokenCallback = onToken;
  }

  public start() {
    this.isRunning = true;
    this.connect();
  }

  private connect() {
    if (!this.isRunning) return;

    try {
      console.log('🔌 Menghubungkan ke Pump.fun Live Stream...');
      this.ws = new WebSocket('wss://pumpportal.fun/api/data');

      this.ws.on('open', () => {
        console.log('✅ Terhubung ke Pump.fun! Mendengarkan koin baru...');
        // Subscribe ke koin baru yang dicetak
        const payload = { method: 'subscribeNewToken' };
        this.ws?.send(JSON.stringify(payload));
      });

      this.ws.on('message', (data: WebSocket.Data) => {
        try {
          const msg = JSON.parse(data.toString());
          // Format respons koin baru dari PumpPortal
          if (msg && msg.mint) {
            // Hitung Market Cap Pump.fun:
            // Token baru Pump.fun mulai dari ~30 SOL bonding curve (~$6,000 USD pada harga SOL ~$200)
            const solPriceUsd = 200;
            let mcapSol = Number(msg.marketCapSol);
            if (!mcapSol && msg.vSolInBondingCurve && msg.vTokensInBondingCurve) {
              mcapSol = (Number(msg.vSolInBondingCurve) / Number(msg.vTokensInBondingCurve)) * 1_000_000_000;
            }
            if (!mcapSol || isNaN(mcapSol) || mcapSol <= 0) {
              mcapSol = 30; // Standar awal Pump.fun: 30 SOL
            }
            const mcapUsd = Math.round(mcapSol * solPriceUsd);

            const candidate: TokenCandidate = {
              source: 'pumpfun',
              mint: msg.mint,
              name: msg.name || 'Unknown',
              symbol: msg.symbol || 'UNKNOWN',
              description: msg.description || '',
              imageUri: msg.uri || '',
              twitter: msg.twitter || '',
              telegram: msg.telegram || '',
              website: msg.website || '',
              marketCapSol: mcapSol,
              marketCapUsd: mcapUsd,
              bondingCurvePercent: 0,
              isGraduated: false,
              createdAt: Date.now(),
            };

            // Kirim semua koin baru Pump.fun secara instan
            if (this.onTokenCallback) {
              this.onTokenCallback(candidate);
            }
          }
        } catch (err) {
          // Abaikan malformed frame
        }
      });

      this.ws.on('error', (err) => {
        console.warn('⚠️ Pump.fun WebSocket Error:', err.message);
      });

      this.ws.on('close', () => {
        if (this.isRunning) {
          console.log('🔄 Koneksi Pump.fun terputus, mencoba koneksi ulang dalam 5 detik...');
          setTimeout(() => this.connect(), 5000);
        }
      });
    } catch (err: any) {
      console.error('❌ Gagal inisialisasi Pump.fun listener:', err.message);
      if (this.isRunning) {
        setTimeout(() => this.connect(), 5000);
      }
    }
  }

  public stop() {
    this.isRunning = false;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
