require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const store = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 2 * 1024 * 1024, // duck drawings are small PNGs, 2MB is plenty of headroom
});

app.use(express.static(path.join(__dirname, 'public')));

io.on('connection', async (socket) => {
  socket.emit('init', await store.getDucks());

  socket.on('newDuck', async (duck) => {
    if (!duck || typeof duck.image !== 'string' || !duck.image.startsWith('data:image/png;base64,')) return;
    if (duck.image.length > 300000) return; // guard against oversized payloads
    const name = typeof duck.name === 'string' ? duck.name.slice(0, 24) : '';

    const newDuck = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      image: duck.image,
      name,
      createdAt: Date.now(),
    };

    await store.addDuck(newDuck);
    io.emit('duckAdded', newDuck);
  });
});

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
store.init().then(() => {
  server.listen(PORT, HOST, () => {
    console.log(`Jezioro kaczek działa na http://${HOST}:${PORT}`);
  });
});
