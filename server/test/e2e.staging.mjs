import assert from "node:assert";
import { io } from "socket.io-client";

const BASE = (process.env.STAGING_URL || "https://murfia-staging.onrender.com").replace(/\/+$/, "");

// Простой health-чек перед сокетами
async function checkHealth() {
  const res = await fetch(`${BASE}/health`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.ok, true);
  console.log("Health OK:", body);
}

// Подключение к Socket.IO и проверка базового сценария
function testSocketFlow() {
  return new Promise((resolve, reject) => {
    const socket = io(BASE, { transports: ["websocket"] });

    socket.on("connect", () => {
      console.log("Socket connected:", socket.id);
      socket.emit("join_room", { roomId: "e2e-test-room" });
    });

    socket.on("room_joined", (payload) => {
      assert.ok(payload.roomId, "roomId должен присутствовать");
      socket.disconnect();
      resolve();
    });

    socket.on("connect_error", (err) => {
      reject(new Error(`Socket connect error: ${err.message}`));
    });

    // Таймаут, чтобы e2e не висел вечно
    setTimeout(() => reject(new Error("E2E timeout")), 10_000);
  });
}

await checkHealth();
await testSocketFlow();
console.log("E2E against Staging PASSED");
