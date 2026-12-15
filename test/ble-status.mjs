// Run with node test/ble-status.mjs. No radio or live credentials required.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import vm from "node:vm";

const source = readFileSync(new URL("../src/features/device/bleProvisioningService.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const view = s => new DataView(new TextEncoder().encode(s).buffer);
const status = '{"type":"status","ok":true,"message":"Cloud connected"}';
let reads = 0;
const BleClient = { read: async () => { reads++; return view(status); } };
const exports = {};
vm.runInNewContext(code, {
  exports, window: { clearTimeout },
  require: () => ({ BleClient, dataViewToText: v => new TextDecoder().decode(v) }),
});
const service = exports.bleProvisioningService;
service.state.device = { deviceId: "bench" };
let replies = 0;
const waiter = () => ({ resolve: () => replies++ });
service.waiters.set("status", waiter());
await service.onStatus(view(status.slice(0, 20)));
assert.equal(replies, 1);
service.waiters.set("blocks", waiter());
await service.onStatus(view('{"type":"blocks","ok'));
assert.equal(reads, 1);
assert.equal(replies, 1);
service.waiters.set("status", waiter());
const stale = service.onStatus(view(status.slice(0, 20)));
service.waiters.set("status", waiter());
await stale;
assert.equal(replies, 1);
await service.onStatus(view(status));
assert.equal(replies, 2);
assert.equal(reads, 2);
