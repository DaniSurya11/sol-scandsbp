// ANSI Color & Styling Utility (Zero-Dependency & Super Fast)
export const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  underline: '\x1b[4m',

  // Foreground Colors
  black: '\x1b[30m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',

  // Bright Colors
  brightRed: '\x1b[91m',
  brightGreen: '\x1b[92m',
  brightYellow: '\x1b[93m',
  brightCyan: '\x1b[96m',
  brightWhite: '\x1b[97m',

  // Background Colors
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
  bgMagenta: '\x1b[45m',
  bgCyan: '\x1b[46m',
  bgDarkGray: '\x1b[100m',
};

export function printBanner(config: {
  minMcap: number;
  maxMcap: number;
  top10Max: number;
  devMax: number;
  minAiScore: number;
}) {
  const mcapLabel = config.minMcap > 0 
    ? `${c.brightYellow}$${config.minMcap.toLocaleString()}${c.reset} ${c.gray}sampai${c.reset} ${c.brightYellow}$${config.maxMcap.toLocaleString()}${c.reset}`
    : `${c.brightGreen}Tanpa Batas (Semua Koin Dipantau)${c.reset}`;

  const banner = `
${c.cyan}${c.bold}   ███████╗ ██████╗ ██╗      █████╗ ███╗   ██╗ █████╗ 
   ██╔════╝██╔═══██╗██║     ██╔══██╗████╗  ██║██╔══██╗
   ███████╗██║   ██║██║     ███████║██╔██╗ ██║███████║
   ╚════██║██║   ██║██║     ██╔══██║██║╚██╗██║██╔══██║
   ███████║╚██████╔╝███████╗██║  ██║██║ ╚████║██║  ██║
   ╚══════╝ ╚═════╝ ╚══════╝╚═╝  ╚═╝╚═╝  ╚═══╝╚═╝  ╚═╝${c.reset}
  ${c.magenta}${c.bold}⚡ MEMECOIN SCANNER & GEMINI AI DECISION AGENT ⚡${c.reset}
  ${c.gray}─────────────────────────────────────────────────────────────${c.reset}
  ${c.brightCyan}🎯 Target        :${c.reset} ${c.brightWhite}10x Asymmetric Setup & Anti-Rug Guard${c.reset}
  ${c.brightCyan}📊 Rentang MCAP  :${c.reset} ${mcapLabel}
  ${c.brightCyan}🛡️ Batas Aman    :${c.reset} ${c.white}Top 10 ≤ ${config.top10Max}%  ${c.gray}|${c.reset} Dev Holding ≤ ${config.devMax}%${c.reset}
  ${c.brightCyan}🤖 Gemini AI     :${c.reset} ${c.brightGreen}Threshold Skor ≥ ${config.minAiScore}/100${c.reset}
  ${c.gray}─────────────────────────────────────────────────────────────${c.reset}
`;
  console.log(banner);
}

export function formatSourceBadge(source: string): string {
  switch (source.toLowerCase()) {
    case 'pumpfun':
      return `${c.bgMagenta}${c.brightWhite}${c.bold} PUMP.FUN ${c.reset}`;
    case 'dexscreener':
      return `${c.bgBlue}${c.brightWhite}${c.bold} DEXSCREENER ${c.reset}`;
    case 'raydium':
      return `${c.bgCyan}${c.black}${c.bold} RAYDIUM ${c.reset}`;
    case 'geckoterminal':
      return `${c.bgGreen}${c.black}${c.bold} GECKOTERMINAL ${c.reset}`;
    case 'smartmoney':
      return `${c.bgYellow}${c.black}${c.bold} 🐳 SMART MONEY ${c.reset}`;
    default:
      return `${c.bgDarkGray}${c.white} ${source.toUpperCase()} ${c.reset}`;
  }
}

export function logDetectedToken(source: string, name: string, symbol: string, mint: string, mcap?: number) {
  const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
  const badge = formatSourceBadge(source);
  const mcapStr = mcap ? ` ${c.gray}│ MCAP:${c.reset} ${c.brightYellow}$${Math.round(mcap).toLocaleString()}${c.reset}` : '';

  console.log(
    `${c.dim}[${time}]${c.reset} ${badge} ${c.bold}${name}${c.reset} ${c.cyan}($${symbol})${c.reset} ${c.gray}${mint.slice(0, 6)}...${mint.slice(-4)}${c.reset}${mcapStr}`
  );
}

export function logSkip(symbol: string, reason: string) {
  console.log(`  ${c.gray}└─ ⏭️  ${c.dim}${symbol} dilewati:${c.reset} ${c.gray}${reason}${c.reset}`);
}

export function logSecurityPass(symbol: string) {
  console.log(`  ${c.gray}└─ ${c.brightGreen}🛡️  [AUDIT LOLOS]${c.reset} ${c.bold}${symbol}${c.reset} ${c.dim}100% aman (Mengevaluasi ke Gemini Flash...)${c.reset}`);
}

export function logAiResult(symbol: string, score: number, rec: string) {
  const color = score >= 80 ? c.brightGreen : score >= 60 ? c.brightYellow : c.red;
  console.log(
    `  ${c.gray}└─ ${c.magenta}🤖 [AI VERDICT]${c.reset} ${c.bold}${symbol}${c.reset} ${c.gray}»${c.reset} ${color}${c.bold}${rec} (Skor: ${score}/100)${c.reset}`
  );
}

export function logAlertBox(tokenName: string, symbol: string, score: number, mcap: number, dexUrl: string) {
  console.log(`
${c.brightGreen}╭─────────────────────────────────────────────────────────────╮${c.reset}
${c.brightGreen}│${c.reset}  ${c.bgGreen}${c.bold}${c.black} 🔥 10x GEMINI BUY SIGNAL SENT TO TELEGRAM 🔥 ${c.reset}             ${c.brightGreen}│${c.reset}
${c.brightGreen}├─────────────────────────────────────────────────────────────┤${c.reset}
${c.brightGreen}│${c.reset}  ${c.bold}Token        :${c.reset} ${c.brightWhite}${tokenName}${c.reset} ${c.cyan}($${symbol})${c.reset}
${c.brightGreen}│${c.reset}  ${c.bold}Skor AI      :${c.reset} ${c.brightGreen}${c.bold}${score}/100 (BUY)${c.reset}
${c.brightGreen}│${c.reset}  ${c.bold}Market Cap   :${c.reset} ${c.brightYellow}$${Math.round(mcap).toLocaleString()}${c.reset}
${c.brightGreen}│${c.reset}  ${c.bold}DexScreener  :${c.reset} ${c.dim}${dexUrl}${c.reset}
${c.brightGreen}╰─────────────────────────────────────────────────────────────╯${c.reset}
`);
}
