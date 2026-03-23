/**
 * PokerNight Server
 * Run: node server.js
 * Then open http://localhost:3000 on the host device.
 * Players join via the links shown on the host's screen.
 */

const http = require('http');
const fs   = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;

// ── HTTP server (serves index.html) ──────────────────────────────────
const httpServer = http.createServer((req, res) => {
  const filePath = path.join(__dirname, 'index.html');
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(data);
  });
});

// ── WebSocket server ──────────────────────────────────────────────────
const wss = new WebSocketServer({ server: httpServer });

// In-memory table store: { [tableId]: stateObject }
const tables = {};
// Map of ws client → { tableId, seatIdx }
const clients = new Map();

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    const { type, tableId, seatIdx, state } = msg;

    switch (type) {

      case 'register':
        clients.set(ws, { tableId, seatIdx });
        if (state) tables[tableId] = state;
        if (tables[tableId]) {
          ws.send(JSON.stringify({ type: 'state', state: tables[tableId] }));
        }
        break;

      case 'push':
        tables[tableId] = state;
        // Broadcast to all OTHER clients at this table
        broadcast(tableId, { type: 'state', state }, ws);
        break;

      case 'read':
        if (tables[tableId]) {
          ws.send(JSON.stringify({ type: 'state', state: tables[tableId] }));
        }
        break;
    }
  });

  ws.on('close', () => { clients.delete(ws); });
});

function broadcast(tableId, msg, exclude) {
  const data = JSON.stringify(msg);
  for (const [ws, info] of clients) {
    if (info.tableId === tableId && ws !== exclude && ws.readyState === 1) {
      ws.send(data);
    }
  }
}

httpServer.listen(PORT, () => {
  // Try to get local IP for display
  const { networkInterfaces } = require('os');
  const nets = networkInterfaces();
  let localIP = 'localhost';
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) { localIP = net.address; break; }
    }
  }
  console.log(`\n♠  PokerNight server running!\n`);
  console.log(`   Host:    http://localhost:${PORT}`);
  console.log(`   Network: http://${localIP}:${PORT}`);
  console.log(`\n   Players join via the links shown on the host screen.\n`);
});
