import TelegramBot from 'node-telegram-bot-api';
import { ScannerAlert } from '../types.js';
import { config } from '../config.js';

export class TelegramNotifier {
  private bot: TelegramBot | null = null;
  private chatId: string = '';

  constructor() {
    if (config.telegramBotToken && config.telegramChatId) {
      this.bot = new TelegramBot(config.telegramBotToken, { polling: false });
      this.chatId = config.telegramChatId;
      console.log('📱 Telegram Notifier aktif! Siap kirim sinyal ke HP.');
    } else {
      console.log('ℹ️ Telegram Notifier mode simulasi (isi TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID di .env untuk aktifkan ke HP).');
    }
  }

  public async sendAlert(alert: ScannerAlert) {
    const { token, security, ai } = alert;

    const dexscreenerUrl = `https://dexscreener.com/solana/${token.mint}`;
    const rugcheckUrl = `https://rugcheck.xyz/tokens/${token.mint}`;
    const trojanUrl = `https://t.me/solana_trojanbot?start=r-gemini-${token.mint}`;

    // Bagian whale alert jika ada info whale
    const whaleSection = token.whaleInfo
      ? `\n🐳 *WHALE ALERT\\!*\n• Whale: *${token.whaleInfo.name}* \\(Win Rate: ${token.whaleInfo.winRate}\\)\n• SOL Dipakai: *~${token.whaleInfo.amountSol} SOL*\n• Data dari: _${token.whaleInfo.source}_\n`
      : '';

    const message = `
🔥 *SINYAL GEMINI AI (SKOR: ${ai.score}/100)* 🔥${whaleSection}

🪙 *${token.name}* (\`$${token.symbol}\`)
📍 \`${token.mint}\`
🌐 Sumber: *${token.source.toUpperCase()}*

📊 *Statistik Pasar:*
• Market Cap: *$${token.marketCapUsd ? token.marketCapUsd.toLocaleString() : 'N/A'}*
• Likuiditas: *$${token.liquidityUsd ? token.liquidityUsd.toLocaleString() : 'N/A'}*
• Volume 5M: *$${token.volume5mUsd ? token.volume5mUsd.toLocaleString() : 'N/A'}*

🛡️ *Audit Keamanan:*
• Mint Authority: ${security.mintAuthorityRevoked ? '✅ REVOKED' : '❌ ACTIVE'}
• Freeze Authority: ${security.freezeAuthorityRevoked ? '✅ REVOKED' : '❌ ACTIVE'}
• Dev Holding: *${security.devHoldingPercent.toFixed(1)}%* ${security.isDevOut ? '(✅ Dev Out / CTO)' : ''}
• Top 10 Dompet: *${security.top10HoldersPercent.toFixed(1)}%* (Max ${config.maxTop10HoldersPercent}%)

🤖 *Analisis Narasi AI:*
_"${ai.narrativeInsight}"_

🎯 *Rekomendasi:* *${ai.recommendation}* (${ai.memePotential} Potential)
💡 *Aksi:* ${ai.suggestedAction}
`;

    // Selalu cetak ke terminal
    console.log('\n=================== 🚨 NEW GEMINI AI ALERT 🚨 ===================');
    console.log(message);
    console.log(`🔗 DexScreener: ${dexscreenerUrl}`);
    console.log(`🔍 RugCheck:    ${rugcheckUrl}`);
    console.log('=================================================================\n');

    // Kirim ke Telegram jika token bot terkonfigurasi
    if (this.bot && this.chatId) {
      try {
        await this.bot.sendMessage(this.chatId, message, {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [
              [
                { text: '📈 DexScreener', url: dexscreenerUrl },
                { text: '🔍 RugCheck', url: rugcheckUrl },
              ],
              [
                { text: '⚡ Beli via Trojan Bot', url: trojanUrl },
              ],
            ],
          },
        });
      } catch (err: any) {
        console.warn('⚠️ Gagal mengirim pesan ke Telegram:', err.message);
      }
    }
  }
}
