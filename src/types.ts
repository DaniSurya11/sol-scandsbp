export interface WhaleInfo {
  name: string;
  walletAddress: string;
  amountSol: number;
  winRate: string;
  source: string;
}

export interface TokenCandidate {
  source: 'pumpfun' | 'raydium' | 'dexscreener' | 'geckoterminal' | 'smartmoney';
  mint: string;
  name: string;
  symbol: string;
  description?: string;
  imageUri?: string;
  twitter?: string;
  telegram?: string;
  website?: string;
  marketCapSol?: number;
  marketCapUsd?: number;
  liquidityUsd?: number;
  volume5mUsd?: number;
  bondingCurvePercent?: number;
  isGraduated?: boolean;
  createdAt: number;
  whaleInfo?: WhaleInfo;
}

export interface SecurityReport {
  isSafe: boolean;
  score: number; // 0 - 100
  mintAuthorityRevoked: boolean;
  freezeAuthorityRevoked: boolean;
  lpBurned: boolean;
  top10HoldersPercent: number;
  devHoldingPercent: number;
  isDevOut: boolean;
  risks: string[];
}

export interface AiDecision {
  recommendation: 'BUY' | 'WATCH' | 'REJECT';
  score: number; // 0 - 100
  summary: string;
  memePotential: 'High' | 'Medium' | 'Low';
  narrativeInsight: string;
  suggestedAction: string;
}

export interface ScannerAlert {
  token: TokenCandidate;
  security: SecurityReport;
  ai: AiDecision;
  timestamp: number;
}

export interface FilteredCoin {
  name: string;
  symbol: string;
  mint: string;
  source: string;
  marketCapUsd?: number;
  liquidityUsd?: number;
  volume5mUsd?: number;
  reason: string;
  timestamp: number;
}

export interface AuditCoin {
  token: TokenCandidate;
  security: SecurityReport;
  ai?: AiDecision;
  status: 'PASSED' | 'REJECTED';
  timestamp: number;
}
