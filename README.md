# 🚀 Solana Memecoin Scanner & AI Decision Agent

Scanner otomatis untuk mendeteksi memecoin potensial di Solana (Pump.fun, Raydium, DexScreener) dengan filter keamanan anti-rug pull dan evaluasi cerdas menggunakan **Google Gemini Flash AI**.

---

## 📁 Struktur Proyek (`D:\agentdsbp`)

```
D:\agentdsbp\
├── src/
│   ├── index.ts                # Orchestrator utama scanner
│   ├── config.ts               # Konfigurasi & parameter ambang batas
│   ├── types.ts                # Tipe data & interface TypeScript
│   ├── listeners/
│   │   ├── pumpfun.ts          # WebSocket listener koin baru Pump.fun
│   │   ├── dexscreener.ts      # Radar volume & token profile DexScreener
│   │   └── raydium.ts          # Watcher pool likuiditas Raydium
│   ├── security/
│   │   └── rugcheck.ts         # Filter anti-rug (Mint/Freeze/Top 10/Dev)
│   ├── ai/
│   │   └── evaluator.ts        # Otak Gemini Flash (Skor & Narasi Meme)
│   └── notifications/
│       └── telegram.ts         # Notifikasi kartu sinyal ke Telegram
├── .env.example                # Template konfigurasi
├── .env                        # File konfigurasi utama
├── package.json
└── tsconfig.json
```

---

## ⚙️ Cara Konfigurasi (`.env`)

Buka file `.env` di folder `D:\agentdsbp`, lalu lengkapi kunci berikut:

1. **`GEMINI_API_KEY` (Gratis):**
   * Ambil API Key gratis di [Google AI Studio](https://aistudio.google.com/).
2. **`TELEGRAM_BOT_TOKEN` (Gratis):**
   * Buka Telegram, cari bot `@BotFather`, ketik `/newbot`, lalu salin token yang diberikan.
3. **`TELEGRAM_CHAT_ID` (Gratis):**
   * Cari bot `@userinfobot` di Telegram, kirim pesan apa saja, salin `Id` angka akun kamu.
4. **`SOLANA_RPC_URL`:**
   * Bawaan sudah terisi public RPC (`https://api.mainnet-beta.solana.com`). Jika ingin lebih cepat, ganti dengan RPC gratis dari [Helius.dev](https://helius.dev).

---

## 🏃 Cara Menjalankan

Buka terminal di folder `D:\agentdsbp`, lalu jalankan:

```bash
# Menjalankan scanner
npm start

# Mode development (auto-reload jika kode diubah)
npm run dev
```

---

## 🛡️ Aturan Filter & Parameter Bawaan

| Parameter | Nilai Default | Penjelasan |
| :--- | :--- | :--- |
| `MAX_TOP10_HOLDERS_PERCENT` | `20%` | Maksimal pasokan yang boleh dipegang 10 dompet teratas. |
| `MAX_DEV_HOLDING_PERCENT` | `3%` | Maksimal token yang dipegang dev (mencegah dev dumping). |
| `MIN_VOLUME_5M_USD` | `$10.000` | Minimal volume transaksi 5 menit terakhir di DexScreener. |
| `MIN_AI_SCORE` | `80 / 100` | Ambang batas nilai AI untuk memicu notifikasi sinyal beli. |
