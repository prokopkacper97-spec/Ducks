const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 2 * 1024 * 1024, // duck drawings are small PNGs, 2MB is plenty of headroom
});

const DATA_FILE = path.join(__dirname, 'ducks.json');
const MAX_DUCKS = 200; // keep the lake from growing unbounded forever

let ducks = [];
try {
  ducks = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
} catch {
  ducks = [];
}

function saveDucks() {
  fs.writeFile(DATA_FILE, JSON.stringify(ducks), () => {});
}

app.use(express.static(path.join(__dirname, 'public')));

io.on('connection', (socket) => {
  socket.emit('init', ducks);

  socket.on('newDuck', (duck) => {
    if (!duck || typeof duck.image !== 'string' || !duck.image.startsWith('data:image/png;base64,')) return;
    if (duck.image.length > 300000) return; // guard against oversized payloads
    const name = typeof duck.name === 'string' ? duck.name.slice(0, 24) : '';

    const newDuck = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      image: duck.image,
      name,
      createdAt: Date.now(),
    };

    ducks.push(newDuck);
    if (ducks.length > MAX_DUCKS) ducks = ducks.slice(ducks.length - MAX_DUCKS);
    saveDucks();

    io.emit('duckAdded', newDuck);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Jezioro kaczek działa na http://localhost:${PORT}`);
});
