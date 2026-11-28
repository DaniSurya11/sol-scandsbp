import dotenv from 'dotenv';
dotenv.config();

export const config = {
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
  telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
  solanaRpcUrl: process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com',

  // Ambang batas filter (0 = Tanpa filter Market Cap, pantau semua koin)
  minVolume5mUsd: Number(process.env.MIN_VOLUME_5M_USD) || 0,
  minMarketCapUsd: Number(process.env.MIN_MARKET_CAP_USD) || 0,
  maxMarketCapUsd: Number(process.env.MAX_MARKET_CAP_USD) || 0,
  maxTop10HoldersPercent: Number(process.env.MAX_TOP10_HOLDERS_PERCENT) || 20,
  maxDevHoldingPercent: Number(process.env.MAX_DEV_HOLDING_PERCENT) || 3,
  minAiScore: Number(process.env.MIN_AI_SCORE) || 80,

  // Interval polling
  dexscreenerPollIntervalMs: 15000,
  raydiumPollIntervalMs: 20000,

  // Filter umur pool GeckoTerminal — hanya ambil pool yang baru dibuat
  // 0 = tidak ada filter umur (pantau semua)
  geckoMaxPoolAgeMinutes: Number(process.env.GECKO_MAX_POOL_AGE_MINUTES) || 120,
};
