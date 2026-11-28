import { TokenCandidate } from '../types.js';
import { config } from '../config.js';

export class RaydiumListener {
  private timer: NodeJS.Timeout | null = null;
  private onTokenCallback: ((token: TokenCandidate) => void) | null = null;
  private seenPools: Set<string> = new Set();

  constructor(onToken: (token: TokenCandidate) => void) {
    this.onTokenCallback = onToken;
  }

  public start() {
    console.log('⚡ Memulai Raydium Pool Watcher...');
    this.poll();
    this.timer = setInterval(() => this.poll(), config.raydiumPollIntervalMs);
  }

  private async poll() {
    try {
      // Ambil daftar pool terbaru dari Raydium API v3
      const res = await fetch(
        'https://api-v3.raydium.io/pools/info/list?poolType=all&poolSortField=default&sortType=desc&pageSize=20&page=1'
      );
      if (!res.ok) return;

      const data: any = await res.json();
      const pools: any[] = data.data?.data || [];

      for (const pool of pools) {
        const poolId = pool.id;
        if (!poolId || this.seenPools.has(poolId)) continue;

        this.seenPools.add(poolId);

        // Ambil token selain SOL
        const solMint = 'So11111111111111111111111111111111111111112';
        const mintA = pool.mintA?.address;
        const mintB = pool.mintB?.address;

        const targetMint = mintA === solMint ? mintB : mintA;
        const targetMeta = mintA === solMint ? pool.mintB : pool.mintA;

        if (!targetMint) continue;

        const liquidityUsd = pool.tvl || 0;
        // Filter langsung di akar Raydium: Abaikan pool yang likuiditasnya terlalu kecil (< $5k)
        if (liquidityUsd < 5000) {
          continue;
        }

        // Estimasi Market Cap Raydium jika tidak tersedia di endpoint pool list
        const marketCapUsd = Number(pool.marketCap || pool.fdv || (liquidityUsd * 2));

        const candidate: TokenCandidate = {
          source: 'raydium',
          mint: targetMint,
          name: targetMeta?.name || 'Unknown',
          symbol: targetMeta?.symbol || 'UNKNOWN',
          marketCapUsd,
          liquidityUsd: pool.tvl || 0,
          volume5mUsd: pool.day?.volume || 0,
          createdAt: Date.now(),
        };

        if (this.onTokenCallback) {
          this.onTokenCallback(candidate);
        }
      }
    } catch (err: any) {
      console.warn('⚠️ Gagal mengambil pool Raydium:', err.message);
    }
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
