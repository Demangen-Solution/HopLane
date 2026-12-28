import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";
import type { AdminRpc } from "./AdminOperations";
type Item = { id: string; name: string; price: number; stock: number };
type Order = { id: string; item: string; size: string | null; price: number; name: string; phone: string; address: string; created_at: string; trips: number; days: number; journeys: number };
type Shop = { items: Item[]; orders: Order[]; open: number; sent: number };
function parse(data: unknown): Shop | null {
  const v = data as Shop | null;
  return v && typeof v === "object" && Array.isArray(v.items) && Array.isArray(v.orders) && Number.isInteger(v.open) ? v : null;
}
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** Prices, stock and the parcels to pack. */
export default function ShopOrders({ rpc }: { rpc: AdminRpc }) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [edits, setEdits] = useState<Record<string, { price: string; stock: string }>>({});
  const [notice, setNotice] = useState("Loading…");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const result = await rpc("admin_shop", {}).catch(() => null);
    const next = result && !result.error ? parse(result.data) : null;
    if (next) {
      setShop(next);
      setEdits(Object.fromEntries(next.items.map((i) => [i.id, { price: String(i.price), stock: String(i.stock) }])));
    }
    setNotice(next ? "" : "Could not load the coin shop. Check your connection and try again.");
  }, [rpc]);
  useEffect(() => void load(), [load]);
  async function run(name: string, args: Record<string, unknown>, done: string) {
    if (busy) return;
    setBusy(true);
    const result = await rpc(name, args).catch(() => null);
    await load();
    setNotice(result && !result.error ? done : `Not saved. ${result?.error?.message ?? "Check your connection."}`);
    setBusy(false);
  }
  function save(item: Item) {
    const { price, stock } = edits[item.id];
    if (!/^[1-9]\d{0,5}$/.test(price) || !/^\d{1,4}$/.test(stock)) return setNotice("Enter the price and stock as whole numbers.");
    void run("admin_set_item", { p_id: item.id, p_price: Number(price), p_stock: Number(stock) }, `${item.name} saved.`);
  }
  return (
    <View style={ui.panel}>
      <Text accessibilityRole="header" style={ui.title}>Coin shop{shop ? `: ${shop.open} to send, ${shop.sent} sent` : ""}</Text>
      {shop && (
        <>
          {shop.orders.map((o) => (
            <View key={o.id} style={s.item}>
              <Text style={ui.title}>{o.item}{o.size ? `, size ${o.size}` : ""}, {o.price} coins</Text>
              <Text selectable>{o.name}, {o.phone}</Text>
              <Text selectable>{o.address}</Text>
              <Text style={ui.note}>
                Earned from {count(o.trips, "trip")} on {count(o.days, "day")}, {count(o.journeys, "different journey")}. Call before you send it.
              </Text>
              <View style={ui.row}>
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run("admin_close_order", { p_id: o.id, p_sent: true }, "Marked as sent.")} style={ui.button}>
                  <Text style={ui.buttonText}>I've sent it</Text>
                </Pressable>
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void run("admin_close_order", { p_id: o.id, p_sent: false }, "Refused. The coins are back with the rider.")} style={[ui.button, ui.secondary]}>
                  <Text style={ui.secondaryText}>Refuse, return coins</Text>
                </Pressable>
              </View>
            </View>
          ))}
          {!shop.orders.length && <Text style={ui.note}>No orders to send.</Text>}
          <Text style={ui.title}>Prices and stock</Text>
          <Text style={ui.note}>Nobody can order an item while its stock is 0.</Text>
          {shop.items.map((item) => (
            <View key={item.id} style={s.item}>
              <Text style={ui.title}>{item.name}</Text>
              <View style={s.edit}>
                {(["price", "stock"] as const).map((key) => (
                  <View key={key} style={s.field}>
                    <Text style={ui.note}>{key === "price" ? "Coins" : "Stock"}</Text>
                    <TextInput
                      accessibilityLabel={`${item.name} ${key}`}
                      style={ui.input}
                      keyboardType="numeric"
                      value={edits[item.id]?.[key] ?? ""}
                      onChangeText={(value) => setEdits((old) => ({ ...old, [item.id]: { ...old[item.id], [key]: value } }))}
                    />
                  </View>
                ))}
                <Pressable accessibilityRole="button" accessibilityLabel={`Save ${item.name}`} disabled={busy} onPress={() => save(item)} style={[ui.button, ui.secondary]}>
                  <Text style={ui.secondaryText}>Save</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </>
      )}
      {!!notice && <Text accessibilityLiveRegion="polite" style={ui.note}>{notice}</Text>}
      <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={ui.link}>Refresh shop</Text></Pressable>
    </View>
  );
}
const s = StyleSheet.create({
  item: { gap: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: color.line },
  edit: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "flex-end" },
  field: { flexGrow: 1, flexBasis: 90, minWidth: 0 },
});
