import { GoogleGenerativeAI } from '@google/generative-ai';
import { TokenCandidate, SecurityReport, AiDecision } from '../types.js';
import { config } from '../config.js';

export class AiEvaluator {
  private ai: GoogleGenerativeAI | null = null;
  private lastCallTime: number = 0;
  private minIntervalMs: number = 2500; // Jeda 2.5 detik antar panggilan agar tidak melampaui limit 15 RPM Free Tier

  constructor() {
    if (config.geminiApiKey) {
      this.ai = new GoogleGenerativeAI(config.geminiApiKey);
    }
  }

  // Helper: reject cepat tanpa panggil AI — hemat kuota
  private quickReject(reason: string, score: number): AiDecision {
    return {
      recommendation: 'REJECT',
      score,
      summary: reason,
      memePotential: 'Low',
      narrativeInsight: reason,
      suggestedAction: 'Dilewati oleh heuristic filter — tidak memenuhi syarat minimum.',
    };
  }

  public async evaluateToken(
    token: TokenCandidate,
    security: SecurityReport
  ): Promise<AiDecision> {
    // Token dari SmartMoney selalu lolos pre-screen (whale sudah membeli = sinyal kuat)
    const isSmartMoney = token.source === 'smartmoney';

    // ═══════════════════════════════════════════════════════════
    // HEURISTIC GATE — Reject cepat SEBELUM panggil Gemini API
    // Hemat kuota: hanya token yang genuinely berpotensi yang dievaluasi AI
    // ═══════════════════════════════════════════════════════════

    if (!isSmartMoney) {
      // Gate 1: Tidak ada sosial = tidak ada komunitas = pasti REJECT
      const hasSocials = Boolean(
        token.twitter || token.telegram || token.website ||
        (token.description && token.description.length > 10)
      );
      if (!hasSocials) {
        return this.quickReject('Tidak ada sosial/deskripsi — komunitas tidak ada', 10);
      }

      // Gate 2: Volume terlalu kecil = tidak ada momentum = tidak layak AI
      const volume = token.volume5mUsd || 0;
      if (config.minVolume5mUsd > 0 && volume > 0 && volume < config.minVolume5mUsd * 0.5) {
        return this.quickReject(`Volume terlalu kecil ($${volume.toFixed(0)}) — tidak ada momentum`, 20);
      }

      // Gate 3: Skor keamanan terlalu rendah = sudah jelas berbahaya
      if (security.score < 30) {
        return this.quickReject(`Skor keamanan terlalu rendah (${security.score}/100)`, 15);
      }

      // Gate 4: Dev masih pegang terlalu banyak (double-check dari rugcheck)
      if (security.devHoldingPercent > config.maxDevHoldingPercent) {
        return this.quickReject(`Dev holding ${security.devHoldingPercent.toFixed(1)}% — risiko dump`, 20);
      }

      // Gate 5: Top 10 terlalu terkonsentrasi
      if (security.top10HoldersPercent > config.maxTop10HoldersPercent) {
        return this.quickReject(`Top 10 pegang ${security.top10HoldersPercent.toFixed(1)}% — whale trap`, 20);
      }
    }

    // ═══════════════════════════════════════════════════════════
    // Semua gate lolos → layak dievaluasi Gemini AI
    // ═══════════════════════════════════════════════════════════

    // Jika user belum mengisi GEMINI_API_KEY di .env, sediakan evaluasi berbasis aturan (heuristic fallback)
    if (!this.ai) {
      const isGoodVolume = (token.volume5mUsd || 0) > config.minVolume5mUsd;
      const isGoodDevOut = security.isDevOut;
      const heuristicScore = (security.score * 0.5) + (isGoodVolume ? 30 : 10) + (isGoodDevOut ? 20 : 0);

      return {
        recommendation: heuristicScore >= config.minAiScore ? 'BUY' : 'WATCH',
        score: Math.min(Math.round(heuristicScore), 100),
        summary: 'Evaluasi Heuristik (GEMINI_API_KEY belum diisi di .env)',
        memePotential: heuristicScore >= 75 ? 'High' : 'Medium',
        narrativeInsight: `Volume 5M: $${token.volume5mUsd?.toLocaleString() || 0}. Dev Out: ${security.isDevOut ? 'Ya' : 'Tidak'}.`,
        suggestedAction: 'Periksa grafik dan link X sebelum masuk.',
      };
    }

    try {
      // Jeda otomatis agar tidak terkena limit 15 permintaan/menit dari Google
      const now = Date.now();
      const elapsed = now - this.lastCallTime;
      if (elapsed < this.minIntervalMs) {
        await new Promise((resolve) => setTimeout(resolve, this.minIntervalMs - elapsed));
      }
      this.lastCallTime = Date.now();

      const prompt = `
Kamu adalah analis ahli memecoin Solana tingkat atas dengan rekam jejak mendeteksi koin 10x-50x dan menghindari rug pull.
Evaluasi token memecoin berikut secara objektif dan kritis:

DATA TOKEN:
- Nama: ${token.name} ($${token.symbol})
- Sumber: ${token.source}
- Deskripsi: ${token.description || 'Tidak ada deskripsi'}
${token.whaleInfo ? `- 🐳 WHALE SIGNAL: ${token.whaleInfo.name} (WinRate: ${token.whaleInfo.winRate}) membeli ~${token.whaleInfo.amountSol} SOL — ini sinyal kuat dari smart money!` : ''}
- Tautan Twitter/X: ${token.twitter || 'Tidak ada'}
- Tautan Telegram: ${token.telegram || 'Tidak ada'}
- Website: ${token.website || 'Tidak ada'}
- Volume 5M (USD): $${token.volume5mUsd || 0}
- Likuiditas (USD): $${token.liquidityUsd || 0}
- Market Cap (USD): $${token.marketCapUsd || 0}

AUDIT KEAMANAN:
- Skor Keamanan RugCheck: ${security.score}/100
- Mint Authority Revoked: ${security.mintAuthorityRevoked}
- Freeze Authority Revoked: ${security.freezeAuthorityRevoked}
- LP Burned/Locked: ${security.lpBurned}
- Top 10 Holders (%): ${security.top10HoldersPercent}%
- Dev Holding (%): ${security.devHoldingPercent}% (Dev Out: ${security.isDevOut})
- Risiko Terdeteksi: ${security.risks.join('; ') || 'Tidak ada risiko fatal'}

INSTRUKSI:
Kembalikan penilaian dalam format JSON valid PERSIS seperti ini:
{
  "recommendation": "BUY" | "WATCH" | "REJECT",
  "score": <angka 0-100>,
  "memePotential": "High" | "Medium" | "Low",
  "narrativeInsight": "<1-2 kalimat analisa narasi meme dan relevansi kultur internet/X>",
  "suggestedAction": "<rekomendasi aksi trader, misalnya 'Ambil di 2x, SL ketat' atau 'Tunggu retest support'>"
}
HANYA kembalikan JSON mentah tanpa markdown formatting.
`;

      const candidateModels = ['gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-flash-latest'];
      let text = '';

      for (const modelName of candidateModels) {
        try {
          const model = this.ai.getGenerativeModel({ model: modelName });
          const result = await model.generateContent(prompt);
          text = result.response.text()?.trim() || '';
          if (text) break;
        } catch (e: any) {
          // coba model berikutnya jika model tertentu sibuk / tidak ditemukan
        }
      }

      if (!text) {
        throw new Error('Semua model Gemini sedang sibuk, beralih ke evaluasi heuristik.');
      }
      
      // Bersihkan kemungkinan markdown codeblock
      const cleanedJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsed: any = JSON.parse(cleanedJson);

      // Bonus +15 jika dari whale (smart money) — tanda sinyal kuat dari orang dalam
      const whaleBonus = token.whaleInfo ? 15 : 0;
      const finalScore = Math.min(100, (Number(parsed.score) || 50) + whaleBonus);
      const finalRec = finalScore >= config.minAiScore ? 'BUY' : (parsed.recommendation || 'WATCH');

      return {
        recommendation: finalRec,
        score: finalScore,
        summary: parsed.narrativeInsight || 'Analisis selesai',
        memePotential: parsed.memePotential || 'Medium',
        narrativeInsight: parsed.narrativeInsight || '',
        suggestedAction: parsed.suggestedAction || 'Amati pergerakan harga.',
      };
    } catch (err: any) {
      console.warn('⚠️ Evaluasi Gemini AI gagal, menggunakan fallback:', err.message);
      return {
        recommendation: 'WATCH',
        score: security.score,
        summary: `Error AI: ${err.message}`,
        memePotential: 'Medium',
        narrativeInsight: 'Tidak dapat memproses narasi dengan AI saat ini.',
        suggestedAction: 'Cek manual di DexScreener.',
      };
    }
  }
}
