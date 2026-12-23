const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({ ok: true, game: "ЗОНА" }));

// MVP only: in-memory demo profiles. Replace with a database before public launch.
// Telegram identity validation must be added before trusting user IDs or balances.
const players = new Map();

function getPlayer(socket) {
  const id = socket.data.playerId;
  if (!players.has(id)) {
    players.set(id, {
      id,
      name: socket.data.playerName || "Новичок",
      level: 1,
      respect: 0,
      cash: 100,
      soap: 5,
      energy: 10,
      wins: 0
    });
  }
  return players.get(id);
}

io.on("connection", (socket) => {
  socket.on("join", (payload = {}) => {
    // For local preview only. In production, derive identity from validated
    // Telegram WebApp initData on the server, never from this client payload.
    socket.data.playerId = String(payload.id || `guest-${socket.id}`);
    socket.data.playerName = String(payload.name || "Новичок").slice(0, 24);
    const player = getPlayer(socket);
    socket.emit("state", { player, online: io.engine.clientsCount });
    io.emit("feed", { text: `${player.name} появился во дворе.` });
    io.emit("online", io.engine.clientsCount);
  });

  socket.on("action", (kind) => {
    if (!socket.data.playerId) return;
    const p = getPlayer(socket);

    if (kind === "work") {
      if (p.energy < 2) return socket.emit("notice", "Не хватает энергии. Отдохни.");
      p.energy -= 2;
      p.cash += 25;
      p.respect += 1;
      socket.emit("notice", "Ты поработал: +25 денег, +1 авторитет.");
    } else if (kind === "daily") {
      if (p.dailyClaimed) return socket.emit("notice", "Награда уже получена сегодня.");
      p.dailyClaimed = true;
      p.cash += 50;
      p.soap += 2;
      p.energy = Math.min(10, p.energy + 3);
      socket.emit("notice", "Ежедневная награда: +50 денег, +2 мыла, +3 энергии.");
    } else if (kind === "rest") {
      p.energy = Math.min(10, p.energy + 3);
      socket.emit("notice", "Ты отдохнул: +3 энергии.");
    } else if (kind === "trade") {
      if (p.cash < 20) return socket.emit("notice", "Нужно 20 денег для покупки мыла.");
      p.cash -= 20;
      p.soap += 1;
      socket.emit("notice", "Ты купил 1 мыло за 20 денег.");
    } else {
      return;
    }

    socket.emit("state", { player: p, online: io.engine.clientsCount });
    io.emit("online", io.engine.clientsCount);
  });

  socket.on("disconnect", () => io.emit("online", io.engine.clientsCount));
});

server.listen(PORT, () => console.log(`ЗОНА MVP running on http://localhost:${PORT}`));
