require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const { WebSocketServer } = require('ws');
const { spawn, exec } = require('child_process');
const cors = require('cors');
const { Client } = require('ssh2');

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createPool({
  host: '127.0.0.1',
  port: 3306,
  user: 'mcuser',
  password: 'McPass456!',
  database: 'minecraft'
});

function enviarComando(cmd) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    conn.on('ready', () => {
      conn.shell((err, stream) => {
        if (err) { conn.end(); return reject(err); }
        stream.write(cmd + '\n');
        setTimeout(() => {
          conn.end();
          resolve('ok');
        }, 500);
      });
    });
    conn.on('error', reject);
    conn.connect({
      host: 'localhost',
      port: 2222,
      username: 'mc',
      password: 'McRcon123!'
    });
  });
}

app.get('/api/status', (req, res) => {
  exec('docker ps --filter "name=mc-bedrock" --filter "status=running" --format "{{.Names}}"', (err, stdout) => {
    res.json({ online: stdout.trim() === 'mc-bedrock' });
  });
});

app.get('/api/players', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM players WHERE online = 1');
    res.json(rows);
  } catch(e) { res.json([]); }
});

app.get('/api/players/all', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM players ORDER BY last_seen DESC');
    res.json(rows);
  } catch(e) { res.json([]); }
});

app.get('/api/stats', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT p.username, s.kills, s.deaths, e.balance FROM players p LEFT JOIN stats s ON s.player_id = p.id LEFT JOIN economy e ON e.player_id = p.id ORDER BY s.kills DESC');
    res.json(rows);
  } catch(e) { res.json([]); }
});

app.post('/api/command', async (req, res) => {
  const { cmd } = req.body;
  if (!cmd) return res.status(400).json({ error: 'Comando vacio' });
  try {
    await enviarComando(cmd);
    res.json({ ok: true });
  } catch(e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/restart', (req, res) => {
  exec('docker restart mc-bedrock', (err) => {
    if (err) return res.status(500).json({ error: 'No se pudo reiniciar' });
    res.json({ ok: true });
  });
});

app.listen(3000, async () => {
  console.log('Backend corriendo en http://localhost:3000');
  try {
    await db.query('UPDATE players SET online = 0');
    console.log('Jugadores reseteados a offline');
  } catch(e) { console.error('Error reseteando jugadores:', e.message); }
});

const wss = new WebSocketServer({ port: 3001 });
wss.on('connection', (ws) => {
  console.log('Cliente conectado a consola');
  const logs = spawn('docker', ['logs', '-f', '--tail', '50', 'mc-bedrock']);
  logs.stdout.on('data', (data) => {
    if (ws.readyState === 1) ws.send(data.toString());
  });
  logs.stderr.on('data', (data) => {
    if (ws.readyState === 1) ws.send(data.toString());
  });
  ws.on('message', (msg) => {
    const cmd = msg.toString().trim();
    enviarComando(cmd).catch(() => {});
  });
  ws.on('close', () => logs.kill());
});

console.log('WebSocket consola en ws://localhost:3001');

async function registrarJugador(line) {
  const conectado = line.match(/Player connected:\s+(.+?),\s+xuid:\s+(\d+)/);
  if (conectado) {
    const username = conectado[1].trim();
    const xuid = conectado[2].trim();
    try {
      await db.query('INSERT INTO players (xuid, username, online) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE username = VALUES(username), online = 1, last_seen = NOW()', [xuid, username]);
      await db.query('INSERT IGNORE INTO stats (player_id) SELECT id FROM players WHERE xuid = ?', [xuid]);
      await db.query('INSERT IGNORE INTO economy (player_id) SELECT id FROM players WHERE xuid = ?', [xuid]);
      console.log('Jugador conectado: ' + username);
    } catch(e) { console.error('DB error:', e.message); }
  }
  const desconectado = line.match(/Player disconnected:\s+(.+?),\s+xuid:\s+(\d+)/);
  if (desconectado) {
    const xuid = desconectado[2].trim();
    try {
      await db.query('UPDATE players SET online = 0, last_seen = NOW() WHERE xuid = ?', [xuid]);
      console.log('Jugador desconectado: ' + desconectado[1].trim());
    } catch(e) { console.error('DB error:', e.message); }
  }
}

const monitor = spawn('docker', ['logs', '-f', '--tail', '0', 'mc-bedrock']);
monitor.stdout.on('data', (data) => registrarJugador(data.toString()));
monitor.stderr.on('data', (data) => registrarJugador(data.toString()));
