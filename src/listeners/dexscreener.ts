import { TokenCandidate } from '../types.js';
import { config } from '../config.js';

export class DexScreenerListener {
  private timer: NodeJS.Timeout | null = null;
  private onTokenCallback: ((token: TokenCandidate) => void) | null = null;
  private seenMints: Set<string> = new Set();

  constructor(onToken: (token: TokenCandidate) => void) {
    this.onTokenCallback = onToken;
  }

  public start() {
    console.log('📡 Memulai DexScreener Radar (Polling Mode)...');
    this.poll();
    this.timer = setInterval(() => this.poll(), config.dexscreenerPollIntervalMs);
  }

  private async poll() {
    try {
      // 1. Ambil koin terbaru dengan profil terupdate
      const resProfiles = await fetch('https://api.dexscreener.com/token-profiles/latest/v1');
      // 2. Ambil koin yang sedang di-boost (koin yang komunitas/dev-nya sedang promosi aktif)
      const resBoosts = await fetch('https://api.dexscreener.com/token-boosts/latest/v1');

      const profiles: any[] = resProfiles.ok ? await resProfiles.json() : [];
      const boosts: any[] = resBoosts.ok ? await resBoosts.json() : [];

      const combined = [...(Array.isArray(profiles) ? profiles : []), ...(Array.isArray(boosts) ? boosts : [])];

      // Filter hanya chain Solana
      const solanaTokens = combined.filter((p) => p.chainId === 'solana');

      for (const token of solanaTokens.slice(0, 10)) {
        if (!token.tokenAddress || this.seenMints.has(token.tokenAddress)) {
          continue;
        }

        // Ambil data harga & likuiditas dari DexScreener
        const pairRes = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${token.tokenAddress}`);
        if (!pairRes.ok) continue;

        const pairData: any = await pairRes.json();
        const mainPair = pairData.pairs?.[0];

        if (!mainPair) continue;

        const volume5m = mainPair.volume?.m5 || 0;
        const liquidityUsd = mainPair.liquidity?.usd || 0;
        const marketCapUsd = mainPair.marketCap || mainPair.fdv || 0;

        // Tandai sudah dilihat agar tidak duplikasi
        this.seenMints.add(token.tokenAddress);

        // Ambil link sosial dari profil
        const twitter = token.links?.find((l: any) => l.type === 'twitter')?.url || '';
        const telegram = token.links?.find((l: any) => l.type === 'telegram')?.url || '';
        const website = token.links?.find((l: any) => l.type === 'website')?.url || '';

        const candidate: TokenCandidate = {
          source: 'dexscreener',
          mint: token.tokenAddress,
          name: mainPair.baseToken?.name || 'Unknown',
          symbol: mainPair.baseToken?.symbol || 'UNKNOWN',
          description: token.description || '',
          imageUri: token.icon || '',
          twitter,
          telegram,
          website,
          marketCapUsd,
          liquidityUsd,
          volume5mUsd: volume5m,
          createdAt: Date.now(),
        };

        if (this.onTokenCallback) {
          this.onTokenCallback(candidate);
        }
      }
    } catch (err: any) {
      console.warn('⚠️ Gagal mengambil data DexScreener:', err.message);
    }
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
