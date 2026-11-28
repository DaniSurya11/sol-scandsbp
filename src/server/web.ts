import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { FilteredCoin, AuditCoin, ScannerAlert } from '../types.js';
import { config } from '../config.js';

// CJS compatible dirname
declare const __dirname: string;

export class WebDashboardServer {
  private server: http.Server;
  private wss: WebSocketServer;
  private port: number = 3000;

  // In-Memory Histories untuk dikirim saat browser baru dibuka / di-refresh
  private filteredCoins: FilteredCoin[] = [];
  private auditCoins: AuditCoin[] = [];
  private buyAlerts: ScannerAlert[] = [];
  private stats = {
    filtered: 0,
    audited: 0,
    passedSecurity: 0,
    alerts: 0,
  };

  constructor(port = 3000) {
    this.port = Number(process.env.PORT) || port || 3000;

    this.server = http.createServer((req, res) => {
      if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
        const candidatePaths = [
          resolve(process.cwd(), 'src', 'server', 'dashboard.html'),
          resolve(__dirname, 'dashboard.html'),
          resolve(__dirname, '..', 'server', 'dashboard.html'),
          resolve(__dirname, '..', '..', 'src', 'server', 'dashboard.html'),
        ];

        for (const htmlPath of candidatePaths) {
          try {
            if (existsSync(htmlPath)) {
              const html = readFileSync(htmlPath, 'utf-8');
              res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(html);
              return;
            }
          } catch {
            // try next
          }
        }
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('Solana Memecoin Scanner Dashboard Ready');
      } else if (req.url === '/api/stats') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ stats: this.stats, config: { minMcap: config.minMarketCapUsd, maxMcap: config.maxMarketCapUsd } }));
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });

    this.wss = new WebSocketServer({ server: this.server });

    this.wss.on('connection', (ws: WebSocket) => {
      // Kirim snapshot data saat pertama kali connect
      const initPayload = {
        type: 'INIT',
        stats: this.stats,
        config: {
          minMcap: config.minMarketCapUsd,
          maxMcap: config.maxMarketCapUsd,
          minAiScore: config.minAiScore,
        },
        filtered: this.filteredCoins.slice(0, 100),
        audited: this.auditCoins.slice(0, 50),
        alerts: this.buyAlerts.slice(0, 30),
      };
      ws.send(JSON.stringify(initPayload));
    });
  }

  public start() {
    this.server.listen(this.port, () => {
      console.log(`\n\x1b[42m\x1b[30m\x1b[1m 🌐 WEB DASHBOARD READY \x1b[0m \x1b[92mBuka di browser: \x1b[1m\x1b[97mhttp://localhost:${this.port}\x1b[0m\n`);
    });
  }

  private broadcast(payload: any) {
    const raw = JSON.stringify(payload);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  }

  public addFilteredCoin(coin: FilteredCoin) {
    this.stats.filtered++;
    this.filteredCoins.unshift(coin);
    if (this.filteredCoins.length > 200) this.filteredCoins.pop();

    this.broadcast({
      type: 'COIN_FILTERED',
      coin,
      stats: this.stats,
    });
  }

  public addAuditCoin(audit: AuditCoin) {
    this.stats.audited++;
    if (audit.status === 'PASSED') {
      this.stats.passedSecurity++;
    }
    this.auditCoins.unshift(audit);
    if (this.auditCoins.length > 100) this.auditCoins.pop();

    this.broadcast({
      type: 'COIN_AUDITED',
      audit,
      stats: this.stats,
    });
  }

  public addBuyAlert(alert: ScannerAlert) {
    this.stats.alerts++;
    this.buyAlerts.unshift(alert);
    if (this.buyAlerts.length > 50) this.buyAlerts.pop();

    this.broadcast({
      type: 'BUY_ALERT',
      alert,
      stats: this.stats,
    });
  }

  public stop() {
    this.wss.close();
    this.server.close();
  }
}
