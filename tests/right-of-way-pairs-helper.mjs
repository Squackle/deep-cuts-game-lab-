// Runs right-of-way/pairs-worker.mjs in a Node worker thread with the same
// self.onmessage / postMessage shape a browser worker has (pairs test).
import { parentPort } from "node:worker_threads";
globalThis.self = { postMessage: (m) => parentPort.postMessage(m) };
await import("../right-of-way/pairs-worker.mjs");
parentPort.on("message", (m) => globalThis.self.onmessage({ data: m }));
