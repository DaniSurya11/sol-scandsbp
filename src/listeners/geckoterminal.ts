import { TokenCandidate } from '../types.js';
import { config } from '../config.js';

export class GeckoTerminalListener {
  private timer: NodeJS.Timeout | null = null;
  private onTokenCallback: ((token: TokenCandidate) => void) | null = null;
  private seenPools: Set<string> = new Set();
  private pollIntervalMs: number = 20000;

  constructor(onToken: (token: TokenCandidate) => void) {
    this.onTokenCallback = onToken;
  }

  public start() {
    const ageFilter = config.geckoMaxPoolAgeMinutes > 0
      ? `pool < ${config.geckoMaxPoolAgeMinutes} menit`
      : 'tanpa filter umur';
    console.log(`🦎 Memulai GeckoTerminal Multi-DEX Watcher (${ageFilter})...`);
    this.poll();
    this.timer = setInterval(() => this.poll(), this.pollIntervalMs);
  }

  private async poll() {
    try {
      const res = await fetch('https://api.geckoterminal.com/api/v2/networks/solana/new_pools', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;

      const json: any = await res.json();
      const pools: any[] = json.data || [];

      const now = Date.now();
      const maxAgeMs = config.geckoMaxPoolAgeMinutes > 0
        ? config.geckoMaxPoolAgeMinutes * 60 * 1000
        : Infinity;

      let filteredByAge = 0;

      for (const pool of pools) {
        const poolAddress = pool.attributes?.address;
        if (!poolAddress || this.seenPools.has(poolAddress)) continue;

        this.seenPools.add(poolAddress);

        // ─── FILTER UMUR POOL ─────────────────────────────────────────
        // Hanya proses pool yang baru dibuat, bukan koin lama yang sudah dead
        const poolCreatedAt = pool.attributes?.pool_created_at
          ? new Date(pool.attributes.pool_created_at).getTime()
          : null;

        if (poolCreatedAt && maxAgeMs !== Infinity) {
          const ageMs = now - poolCreatedAt;
          if (ageMs > maxAgeMs) {
            filteredByAge++;
            continue; // Lewati pool yang sudah tua
          }
        }
        // ──────────────────────────────────────────────────────────────

        const baseTokenId: string = pool.relationships?.base_token?.data?.id || '';
        const mint = baseTokenId.replace('solana_', '');
        if (!mint) continue;

        // Pisahkan nama token dari pasangan quote (misal: "TokenName / SOL")
        const fullName: string = pool.attributes?.name || 'Unknown';
        const tokenName = fullName.split(' / ')[0].trim();
        const symbol = tokenName.toUpperCase();

        const marketCapUsd = Number(pool.attributes?.fdv_usd || pool.attributes?.market_cap_usd) || 0;
        const liquidityUsd = Number(pool.attributes?.reserve_in_usd) || 0;
        const volume5m = Number(pool.attributes?.volume_usd?.m5 || pool.attributes?.volume_usd?.h1 || 0);

        // ─── FILTER VOLUME MINIMAL ────────────────────────────────────
        // Pool tanpa volume sama sekali = tidak ada yang trading = skip
        const totalVolume =
          Number(pool.attributes?.volume_usd?.m5 || 0) +
          Number(pool.attributes?.volume_usd?.h1 || 0);
        if (totalVolume === 0 && liquidityUsd < 100) continue;
        // ──────────────────────────────────────────────────────────────

        const candidate: TokenCandidate = {
          source: 'geckoterminal',
          mint,
          name: tokenName,
          symbol,
          marketCapUsd,
          liquidityUsd,
          volume5mUsd: volume5m,
          createdAt: poolCreatedAt ?? now,
        };

        if (this.onTokenCallback) {
          this.onTokenCallback(candidate);
        }
      }

      // Log jika ada yang difilter karena terlalu lama
      if (filteredByAge > 0) {
        const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
        console.log(
          `\x1b[90m[${time}] 🦎 GeckoTerminal: ${pools.length - filteredByAge} pool baru, ${filteredByAge} dilewati (terlalu lama)\x1b[0m`
        );
      }

    } catch (err: any) {
      console.warn('⚠️ Gagal mengambil pool GeckoTerminal:', err.message);
    }
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
