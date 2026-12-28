import assert from "node:assert/strict";
import test from "node:test";
import { blocked, checkDelivery, orderError, readShop, type Item, type Shop } from "../src/shop/shop.ts";
import { board, cancel, readTrip, startTrip, waitHere } from "../src/routes/trip.ts";
import { karachiRoutes } from "../src/routes/karachi.ts";
import { planTrips } from "../src/routes/planTrips.ts";
const mug: Item = { id: "mug", name: "Mug", price: 1000, inStock: true, sizes: [] };
const shop: Shop = { coins: 990, items: [mug], orders: [] };
test("an item says why it can't be ordered", () => {
  assert.equal(blocked(shop, mug), "10 more coins to go");
  assert.equal(blocked({ ...shop, coins: 1000 }, mug), null);
  assert.equal(blocked({ ...shop, coins: 1000 }, { ...mug, inStock: false }), "Not in stock yet");
  const order = { id: "1", item: "Mug", size: null, price: 1000, status: "placed" as const, created_at: "2026-12-28" };
  assert.match(blocked({ ...shop, coins: 1000, orders: [order] }, mug)!, /open order/);
  assert.equal(blocked({ ...shop, coins: 1000, orders: [{ ...order, status: "sent" }] }, mug), null);
});
test("delivery details are checked before sending", () => {
  const good = { name: "Test Rider", phone: "0300 1234567", address: "House 1, Street 2, Saddar" };
  assert.equal(checkDelivery(mug, null, good), null);
  assert.match(checkDelivery({ ...mug, sizes: ["M"] }, null, good)!, /size/);
  assert.match(checkDelivery(mug, null, { ...good, phone: "call me" })!, /phone/);
  assert.match(checkDelivery(mug, null, { ...good, address: "Saddar" })!, /address/);
});
test("a lost answer never claims that nothing was ordered", () => {
  assert.match(orderError(""), /look under Your orders/);
  assert.match(orderError("price changed"), /price changed/i);
  assert.equal(readShop({ coins: "5", items: [], orders: [] }), null);
});
test("waiting belongs to one stop and survives a restart", () => {
  const trip = startTrip(planTrips(karachiRoutes, "Tower", "Bahria Town")[0]);
  const waiting = { ...waitHere(trip, 5), wait: { since: 5, id: "w" } };
  assert.deepEqual(readTrip(JSON.stringify(waiting))?.wait, { since: 5, id: "w" });
  assert.equal(board(waiting).wait, undefined);
  assert.equal(cancel(waiting).wait, undefined);
  assert.equal(waitHere(board(trip), 5).wait, undefined);
  assert.equal(readTrip(JSON.stringify({ ...waiting, wait: { since: "x" } })), null);
});
