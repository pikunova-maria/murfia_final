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
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error("E2E timeout"));
    }, 10_000);

socket.on("connect", () => {
      console.log("Socket connected:", socket.id);
      socket.emit("profile:login", { name: "E2E-Кот" }, (loginRes) => {
        if (loginRes?.error){
          clearTimeout(timer);
          socket.disconnect();
          return reject(new Error(`No room code in room:create ack: ${JSON.stringify(created)}`));
        }
        
        socket.emit("room:create", { maxPlayers: 2, isPublic: false }, (created) => {
          if (!created?.code) {
            clearTimeout(timer);
            socket.disconnect();
            return reject(new Error(`No room code in room:create ack: ${JSON.stringify(created)}`));
          }

          socket.emit("room:join", { code: created.code }, (joined) => {
            clearTimeout(timer);
            socket.disconnect();
            if (joined?.error) {
              return reject(new Error(`room:join error: ${joined.error}`));
            }
            assert.strictEqual(joined?.code, created.code);
            resolve();
          });
        });
      });
    });

    socket.on("connect_error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Socket connect error: ${err.message}`));
    });
  });
}

await checkHealth();
await testSocketFlow();
console.log("E2E against Staging PASSED");
