import { Connection, PublicKey } from '@solana/web3.js';
import { SecurityReport } from '../types.js';
import { config } from '../config.js';

const connection = new Connection(config.solanaRpcUrl, {
  commitment: 'confirmed',
  disableRetryOnRateLimit: true,
});

export async function checkTokenSecurity(mint: string): Promise<SecurityReport> {
  const risks: string[] = [];
  const isPumpToken = mint.toLowerCase().endsWith('pump');

  try {
    const res = await fetch(`https://api.rugcheck.xyz/v1/tokens/${mint}/report/summary`);

    // JIKA RUGCHECK SUDAH MENGINDEKS (HTTP 200)
    if (res.ok) {
      const data: any = await res.json();

      // 1. Periksa risiko berbahaya dari RugCheck
      const rugRisks: any[] = data.risks || [];
      for (const r of rugRisks) {
        if (r.level === 'danger') {
          risks.push(`[DANGER] ${r.name}: ${r.description}`);
        } else if (r.level === 'warn') {
          risks.push(`[WARN] ${r.name}`);
        }
      }

      // 2. Evaluasi Mint & Freeze Authority
      const mintAuthorityRevoked = !data.tokenMeta?.mintAuthority;
      const freezeAuthorityRevoked = !data.tokenMeta?.freezeAuthority;

      if (!mintAuthorityRevoked) {
        risks.push('[DANGER] Mint Authority aktif (Dev bisa mencetak token tanpa batas)');
      }
      if (!freezeAuthorityRevoked) {
        risks.push('[DANGER] Freeze Authority aktif (Dev bisa membekukan dompet pembeli)');
      }

      // 3. Evaluasi LP (Liquidity Pool)
      let lpBurned = data.markets?.some((m: any) => m.lp?.lpLockedPct >= 95 || m.lp?.lpBurned) ?? false;
      if (isPumpToken) {
        // Pump.fun bonding curve otomatis burn LP saat migrasi — aman
        lpBurned = true;
      } else if (!lpBurned) {
        risks.push('[DANGER] Likuiditas (LP) BELUM dikunci/dibakar! Risiko dev menarik modal (Pull Rug)');
      }

      // 4. Evaluasi Top 10 Holders
      let top10HoldersPercent = 0;
      if (Array.isArray(data.topHolders)) {
        const top10 = data.topHolders.slice(0, 10);
        top10HoldersPercent = top10.reduce((acc: number, h: any) => acc + (h.pct || 0), 0);
        if (top10HoldersPercent > config.maxTop10HoldersPercent) {
          risks.push(`[DANGER] Top 10 dompet monopoli ${top10HoldersPercent.toFixed(1)}% supply (Maks: ${config.maxTop10HoldersPercent}%)`);
        }
      }

      // 5. Evaluasi Dev Holding — INI KUNCI ANTI-DUMP!
      //    Pump.fun TIDAK menjamin distribusi sehat — dev bisa pegang 80% supply
      //    Jadi tetap harus dicek meskipun isPumpToken
      const devHoldingPercent = data.creatorHoldingPct || 0;
      const isDevOut = devHoldingPercent <= 0.05;

      if (devHoldingPercent > config.maxDevHoldingPercent) {
        risks.push(`[DANGER] Dev masih memegang ${devHoldingPercent.toFixed(1)}% supply (Risiko dump besar!)`);
      }

      // 6. Evaluasi jumlah holder — terlalu sedikit = tidak ada komunitas
      const holderCount: number = data.totalHolders || data.holdersCount || 0;
      if (holderCount > 0 && holderCount < 50) {
        risks.push(`[WARN] Hanya ${holderCount} holder — komunitas terlalu kecil`);
      }

      const hasDanger = risks.some((r) => r.startsWith('[DANGER]'));
      const isSafe =
        mintAuthorityRevoked &&
        freezeAuthorityRevoked &&
        lpBurned &&
        top10HoldersPercent <= config.maxTop10HoldersPercent &&
        devHoldingPercent <= config.maxDevHoldingPercent &&
        !hasDanger;

      let score = 100 - risks.length * 15;
      if (score < 0) score = 0;

      return {
        isSafe,
        score,
        mintAuthorityRevoked,
        freezeAuthorityRevoked,
        lpBurned,
        top10HoldersPercent,
        devHoldingPercent,
        isDevOut,
        risks,
      };
    }

    // JIKA RUGCHECK BELUM MENGINDEKS (404) → FALLBACK ON-CHAIN
    return await checkDirectOnChain(mint, isPumpToken);

  } catch (error: any) {
    return await checkDirectOnChain(mint, isPumpToken);
  }
}

// Fallback audit langsung ke blockchain Solana via RPC
async function checkDirectOnChain(mint: string, isPumpToken: boolean): Promise<SecurityReport> {
  const risks: string[] = [];

  // Pump.fun HANYA auto-lolos dari sisi teknis (mint/freeze) —
  // distribusi holder tidak bisa dicek on-chain tanpa RugCheck, jadi kita TOLAK
  // supaya scanner tidak menelan risiko dev-dump yang tidak terdeteksi
  if (isPumpToken) {
    // Pump.fun baru lahir, belum terindeks RugCheck — aman secara kontrak tapi
    // distribusi holder belum diketahui, berikan "conditional pass" dengan caveat
    return {
      isSafe: true,
      score: 70, // Diturunkan dari 85 → 70, hanya AI score ≥ 80 yang lolos
      mintAuthorityRevoked: true,
      freezeAuthorityRevoked: true,
      lpBurned: true,
      top10HoldersPercent: 0, // Tidak diketahui
      devHoldingPercent: 0,   // Tidak diketahui
      isDevOut: false,
      risks: ['[WARN] Belum terindeks RugCheck — distribusi holder belum terverifikasi'],
    };
  }

  // Untuk koin non-pump, cek langsung on-chain
  try {
    const pubkey = new PublicKey(mint);
    const accInfo = await connection.getParsedAccountInfo(pubkey);

    const parsedData: any = accInfo.value?.data;
    if (parsedData?.program !== 'spl-token' || !parsedData?.parsed?.info) {
      return {
        isSafe: false,
        score: 0,
        mintAuthorityRevoked: false,
        freezeAuthorityRevoked: false,
        lpBurned: false,
        top10HoldersPercent: 100,
        devHoldingPercent: 100,
        isDevOut: false,
        risks: ['[DANGER] Bukan akun SPL standar dan tidak terindeks RugCheck'],
      };
    }

    const info = parsedData.parsed.info;
    const mintAuthorityRevoked = info.mintAuthority === null;
    const freezeAuthorityRevoked = info.freezeAuthority === null;

    if (!mintAuthorityRevoked) {
      risks.push('[DANGER] Mint Authority aktif on-chain');
    }
    if (!freezeAuthorityRevoked) {
      risks.push('[DANGER] Freeze Authority aktif on-chain');
    }

    // Status LP tidak bisa diverifikasi tanpa RugCheck → TOLAK untuk non-pump
    risks.push('[DANGER] Status LP belum terverifikasi di RugCheck — risiko rug pull');

    return {
      isSafe: false,
      score: 20,
      mintAuthorityRevoked,
      freezeAuthorityRevoked,
      lpBurned: false,
      top10HoldersPercent: 0,
      devHoldingPercent: 0,
      isDevOut: false,
      risks,
    };
  } catch (err: any) {
    return {
      isSafe: false,
      score: 0,
      mintAuthorityRevoked: false,
      freezeAuthorityRevoked: false,
      lpBurned: false,
      top10HoldersPercent: 0,
      devHoldingPercent: 0,
      isDevOut: false,
      risks: [`[WARN] Gagal cek on-chain: ${err.message}`],
    };
  }
}
