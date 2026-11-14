// server.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname)));

// Generate random 6-digit codes
function genCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Tracks: Each array is a closed circuit. Length calibrated for ~40s races @ default speeds.
const TRACKS = [
  // Map 1: Coastal Circuit
  [[0,0],[200,-50],[400,0],[600,50],[700,200],[650,400],[400,500],[150,400],[0,200]],
  // Map 2: Mountain Pass
  [[50,50],[250,0],[450,50],[600,250],[550,450],[300,500],[100,400],[0,200]],
  // Map 3: Urban Sprint
  [[0,0],[300,-100],[500,0],[600,200],[500,400],[200,350],[0,150]],
  // Map 4: Desert Highway
  [[100,100],[400,50],[650,150],[700,350],[500,500],[150,450],[0,250]],
  // Map 5: Forest Loop
  [[50,50],[300,0],[500,100],[600,300],[400,450],[100,400],[-50,200]],
  // Map 6: Night Circuit
  [[0,0],[250,-75],[450,0],[600,250],[500,450],[200,500],[0,300]]
];

const LOBBIES = {}; // code => {players:[], trackIndex, started}
let raceIdCounter = 0;

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  socket.on('createLobby', ({ carIndex }) => {
    const code = genCode();
    LOBBIES[code] = { players: [{ id: socket.id, carIndex, name: 'Player 1' }], trackIndex: 0, started: false };
    socket.data.code = code;
    socket.emit('lobbyCreated', { code });
  });

  socket.on('joinLobby', ({ code, carIndex, name }) => {
    const lobby = Object.entries(LOBBIES).find(([c]) => c === code);
    if (!lobby || lobby[1].started) return socket.emit('error', 'Lobby not found or race started');
    
    const [lobbyCode, data] = lobby;
    data.players.push({ id: socket.id, carIndex, name: name || `Player ${data.players.length + 1}` });
    socket.data.code = lobbyCode;
    socket.emit('joinedLobby', { code: lobbyCode, players: data.players.map(p => p.name) });
  });

  socket.on('startRace', () => {
    if (socket.data.code && LOBBIES[socket.data.code]?.players.find(p => p.id === socket.id)) {
      LOBBIES[socket.data.code].started = true;
      const lobby = LOBBIES[socket.data.code];
      const track = TRACKS[lobby.trackIndex % TRACKS.length];
      
      // Reset cars to starting grid
      const startPos = track[0];
      const offset = (trackLength(track) > 0 ? track[1] : track[0]).map((v,i) => v - startPos[i]);
      const normalizeLen = Math.hypot(...offset) || 1;
      
      lobby.players.forEach((p, i) => {
        const angle = i === 0 ? Math.atan2(offset[1], offset[0]) : Math.PI + Math.atan2(offset[1], offset[0]);
        const dist = 100 * i;
        p.state = {
          id: p.id,
          x: startPos[0] + (-Math.sin(angle) * dist * normalizeLen),
          y: startPos[1] + (Math.cos(angle) * dist * normalizeLen),
          angle, speed: 0, lap: 0, progress: 0, carIndex: p.carIndex
        };
      });

      // Start authoritative loop
      startRaceLoop(lobby, track);
    }
  });

  socket.on('input', (data) => {
    const lobby = Object.values(LOBBIES).find(l => l.started && l.players.find(p => p.id === socket.id));
    if (lobby) {
      const player = lobby.players.find(p => p.id === socket.id);
      player.pendingInput = data; // throttle to server tick
    }
  });

  socket.on('disconnect', () => {
    Object.values(LOBBIES).forEach(l => {
      l.players = l.players.filter(p => p.id !== socket.id);
    });
    if (Object.values(LOBBIES).every(l => l.players.length === 0)) {
      // cleanup
    }
  });
});

function trackLength(pts) {
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    len += Math.hypot(pts[j][0]-pts[i][0], pts[j][1]-pts[i][1]);
  }
  return len;
}

function startRaceLoop(lobby, track) {
  const RACE_DURATION = 40; // seconds
  let elapsed = 0;
  
  const interval = setInterval(() => {
    if (elapsed >= RACE_DURATION || lobby.players.every(p => p.finished)) {
      clearInterval(interval);
      const sorted = [...lobby.players].sort((a,b) => b.progress - a.progress);
      lobby.players.forEach(p => p.rank = sorted.findIndex(s => s.id === p.id) + 1);
      io.sockets.to(Object.keys(LOBBIES)[Object.values(LOBBIES).indexOf(lobby)]?.code)?.emit('raceEnd', sorted.map(p => p.state));
      lobby.started = false;
      return;
    }
    elapsed += 0.05; // 50ms server tick

    lobby.players.forEach(p => {
      if (p.pendingInput) {
        updatePhysics(p.state, p.pendingInput, track, p.carIndex);
        delete p.pendingInput;
      }
    });

    io.emit('stateSync', lobby.players.map(p => p.state));
  }, 50);
}

// Lightweight arcade physics (mirrors client for authority)
function updatePhysics(car, input, track, carIdx) {
  const CAR_STATS = getCarStats(carIdx);
  const MAX_SPEED = CAR_STATS.maxSpeed;
  const ACCEL = CAR_STATS.accel;
  const HANDLING = CAR_STATS.handling;
  const FRICTION = 0.98;

  if (input.throttle) car.speed = Math.min(car.speed + ACCEL, MAX_SPEED);
  if (input.brake) car.speed = Math.max(car.speed - ACCEL * 1.5, 0);

  if (Math.abs(car.speed) > 1) {
    const turnRate = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    car.angle += turnRate * HANDLING * (car.speed / MAX_SPEED);
  }

  car.x += Math.cos(car.angle) * car.speed;
  car.y += Math.sin(car.angle) * car.speed;
  car.speed *= FRICTION;

  // Progress tracking (simplified sector passing)
  let bestDist = Infinity, bestIdx = 0;
  track.forEach((pt, i) => {
    const d = Math.hypot(pt[0]-car.x, pt[1]-car.y);
    if (d < bestDist) { bestDist = d; bestIdx = i; }
  });
  const prevBest = car._prevSector ?? -1;
  if (prevBest !== -1 && bestIdx !== prevBest) {
    car.progress += (bestIdx > prevBest) ? 1 : -1; // simplified direction
  }
  if (car.progress >= track.length) { car.lap++; car.progress -= track.length; }
  car._prevSector = bestIdx;
}

function getCarStats(idx) {
  const STATS = [
    { name:'Circuit GT', maxSpeed:8.5, accel:0.25, handling:0.045 },
    { name:'Touring GT', maxSpeed:7.8, accel:0.22, handling:0.055 },
    { name:'Sport GT',   maxSpeed:8.0, accel:0.32, handling:0.038 },
    { name:'Muscle GT',  maxSpeed:9.2, accel:0.20, handling:0.030 },
    { name:'Luxury GT',  maxSpeed:7.5, accel:0.18, handling:0.050 }
  ];
  return STATS[idx % STATS.length];
}

server.listen(3000, () => console.log('🏁 Server running on http://localhost:3000'));
