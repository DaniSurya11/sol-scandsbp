import { TokenCandidate, ScannerAlert } from './types.js';
import { checkTokenSecurity } from './security/rugcheck.js';
import { AiEvaluator } from './ai/evaluator.js';
import { TelegramNotifier } from './notifications/telegram.js';
import { PumpFunListener } from './listeners/pumpfun.js';
import { DexScreenerListener } from './listeners/dexscreener.js';
import { RaydiumListener } from './listeners/raydium.js';
import { GeckoTerminalListener } from './listeners/geckoterminal.js';
import { SmartMoneyListener } from './listeners/smartmoney.js';
import { WebDashboardServer } from './server/web.js';
import { config } from './config.js';
import {
  c,
  printBanner,
  logDetectedToken,
  logSkip,
  logSecurityPass,
  logAiResult,
  logAlertBox,
} from './utils/ui.js';

// Cetak Banner Futuristik
printBanner({
  minMcap: config.minMarketCapUsd,
  maxMcap: config.maxMarketCapUsd,
  top10Max: config.maxTop10HoldersPercent,
  devMax: config.maxDevHoldingPercent,
  minAiScore: config.minAiScore,
});

const aiEvaluator = new AiEvaluator();
const notifier = new TelegramNotifier();
const port = Number(process.env.PORT) || 3000;
const webServer = new WebDashboardServer(port);
const processedMints: Set<string> = new Set();

let scannedCount = 0;
let filteredCount = 0;
let passedSecurityCount = 0;
let alertsSentCount = 0;

async function handleCandidate(token: TokenCandidate) {
  // Cegah pemrosesan berulang untuk token yang sama
  if (processedMints.has(token.mint)) return;
  processedMints.add(token.mint);

  // ═══════════════════════════════════════════════════════════
  // LAPIS 1: PRE-FILTER CEPAT — tanpa hit API apapun
  // Tujuan: buang sampah sebelum buang request ke RugCheck/AI
  // ═══════════════════════════════════════════════════════════

  // 1a. Filter Market Cap (kirim detail koin & alasan ke Web Dashboard)
  const mcap = token.marketCapUsd || 0;
  if (config.minMarketCapUsd > 0 && mcap > 0 && mcap < config.minMarketCapUsd) {
    filteredCount++;
    webServer.addFilteredCoin({
      name: token.name,
      symbol: token.symbol,
      mint: token.mint,
      source: token.source,
      marketCapUsd: mcap,
      liquidityUsd: token.liquidityUsd,
      volume5mUsd: token.volume5mUsd,
      reason: `MCAP $${Math.round(mcap).toLocaleString()} < min $${config.minMarketCapUsd.toLocaleString()}`,
      timestamp: Date.now(),
    });
    return;
  }
  if (config.maxMarketCapUsd > 0 && mcap > config.maxMarketCapUsd) {
    filteredCount++;
    webServer.addFilteredCoin({
      name: token.name,
      symbol: token.symbol,
      mint: token.mint,
      source: token.source,
      marketCapUsd: mcap,
      liquidityUsd: token.liquidityUsd,
      volume5mUsd: token.volume5mUsd,
      reason: `MCAP $${Math.round(mcap).toLocaleString()} > max $${config.maxMarketCapUsd.toLocaleString()}`,
      timestamp: Date.now(),
    });
    return;
  }

  // 1b. Filter Likuiditas — pool dengan likuiditas < $200 hampir pasti dead/scam
  const liquidity = token.liquidityUsd || 0;
  if (liquidity > 0 && liquidity < 200) {
    filteredCount++;
    webServer.addFilteredCoin({
      name: token.name,
      symbol: token.symbol,
      mint: token.mint,
      source: token.source,
      marketCapUsd: mcap,
      liquidityUsd: liquidity,
      reason: `Likuiditas $${Math.round(liquidity)} < $200 (terlalu kecil)`,
      timestamp: Date.now(),
    });
    return;
  }

  // 1c. Filter Volume — tidak ada yang trading = tidak ada yang mau beli
  const volume = token.volume5mUsd || 0;
  if (config.minVolume5mUsd > 0 && volume > 0 && volume < config.minVolume5mUsd) {
    filteredCount++;
    webServer.addFilteredCoin({
      name: token.name,
      symbol: token.symbol,
      mint: token.mint,
      source: token.source,
      marketCapUsd: mcap,
      volume5mUsd: volume,
      reason: `Volume 5M $${Math.round(volume)} < min $${config.minVolume5mUsd}`,
      timestamp: Date.now(),
    });
    return;
  }

  // 1d. SmartMoney selalu lanjut (whale sudah beli = sinyal cukup kuat)
  const isSmartMoney = token.source === 'smartmoney';

  // 1e. Filter nama/simbol mencurigakan (honeypot klasik)
  const suspiciousPatterns = /test|fake|scam|honeypot|rug|drain/i;
  if (!isSmartMoney && suspiciousPatterns.test(token.name + token.symbol)) {
    filteredCount++;
    webServer.addFilteredCoin({
      name: token.name,
      symbol: token.symbol,
      mint: token.mint,
      source: token.source,
      marketCapUsd: mcap,
      reason: `Pola nama/simbol terdeteksi scam`,
      timestamp: Date.now(),
    });
    return;
  }

  scannedCount++;
  logDetectedToken(token.source, token.name, token.symbol, token.mint, token.marketCapUsd);

  // ═══════════════════════════════════════════════════════════
  // LAPIS 2: AUDIT KEAMANAN (RugCheck API)
  // Hanya token yang lolos pre-filter di atas yang sampai sini
  // ═══════════════════════════════════════════════════════════
  const security = await checkTokenSecurity(token.mint);

  // Kirim data audit ke Web Dashboard agar user bisa lihat langsung
  webServer.addAuditCoin({
    token,
    security,
    status: security.isSafe ? 'PASSED' : 'REJECTED',
    timestamp: Date.now(),
  });

  if (!security.isSafe) {
    logSkip(token.symbol, `RugCheck Risiko: ${security.risks[0] || 'Tidak aman'}`);
    return;
  }

  passedSecurityCount++;
  logSecurityPass(token.symbol);

  // 3. Evaluasi AI (Gemini Flash)
  const aiDecision = await aiEvaluator.evaluateToken(token, security);

  logAiResult(token.symbol, aiDecision.score, aiDecision.recommendation);

  // 4. Notifikasi jika lolos ambang batas
  if (aiDecision.score >= config.minAiScore && aiDecision.recommendation === 'BUY') {
    alertsSentCount++;
    const alert: ScannerAlert = {
      token,
      security,
      ai: aiDecision,
      timestamp: Date.now(),
    };

    // Kirim sinyal BUY ke Web Dashboard
    webServer.addBuyAlert(alert);

    const dexscreenerUrl = `https://dexscreener.com/solana/${token.mint}`;
    logAlertBox(token.name, token.symbol, aiDecision.score, token.marketCapUsd || 0, dexscreenerUrl);

    await notifier.sendAlert(alert);
  } else {
    const reason =
      aiDecision.recommendation !== 'BUY'
        ? `Rekomendasi AI: ${aiDecision.recommendation} (bukan BUY)`
        : `Skor AI (${aiDecision.score}) di bawah ambang (${config.minAiScore})`;
    logSkip(token.symbol, reason);
  }
}

// Inisialisasi 5 Sumber Data Listener
const pumpfun = new PumpFunListener(handleCandidate);
const dexscreener = new DexScreenerListener(handleCandidate);
const raydium = new RaydiumListener(handleCandidate);
const geckoterminal = new GeckoTerminalListener(handleCandidate);
const smartmoney = new SmartMoneyListener(handleCandidate);

// Jalankan Web Dashboard Server (Port 3000)
webServer.start();

// Jalankan semua listener
pumpfun.start();
dexscreener.start();
raydium.start();
geckoterminal.start();
smartmoney.start();

console.log(`\n${c.brightGreen}${c.bold}🟢 [ONLINE]${c.reset} ${c.white}Scanner aktif memantau live stream Solana... Tekan ${c.yellow}Ctrl+C${c.white} untuk berhenti.${c.reset}\n`);

// Heartbeat / Detak Radar setiap 15 detik agar kamu tahu scanner tetap hidup dan memantau pasar
setInterval(() => {
  const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
  console.log(
    `${c.dim}[${time}] 💓 Radar aktif... (${filteredCount} koin tersaring keluar, ${scannedCount} masuk audit, ${passedSecurityCount} lolos keamanan, ${alertsSentCount} sinyal dikirim)${c.reset}`
  );
}, 15000);

// Tangani penutupan proses dengan rapi
process.on('SIGINT', () => {
  console.log(`\n${c.yellow}🛑 Menghentikan scanner...${c.reset}`);
  console.log(`${c.gray}Total Koin Tersaring Keluar : ${filteredCount}`);
  console.log(`Total Koin Masuk Audit Keamanan : ${scannedCount}`);
  console.log(`Lolos Audit Keamanan : ${passedSecurityCount}`);
  console.log(`Sinyal Dikirim ke HP : ${alertsSentCount}${c.reset}`);
  pumpfun.stop();
  dexscreener.stop();
  raydium.stop();
  geckoterminal.stop();
  smartmoney.stop();
  webServer.stop();
  process.exit(0);
});
