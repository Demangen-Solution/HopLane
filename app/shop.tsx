import React, { useCallback, useEffect, useState } from "react";
import { Link } from "expo-router";
import { Image, Pressable, StyleSheet, View } from "react-native";
import type { ImageSourcePropType } from "react-native";
import { Text, TextInput } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color, font } from "../src/ui/theme";
import { supabase } from "../src/auth/client";
import { blocked, checkDelivery, orderError, readShop, statusText, type Item, type Shop } from "../src/shop/shop";
const pictures: Record<string, ImageSourcePropType> = {
  shirt: require("../assets/shop/shirt.png"),
  cap: require("../assets/shop/cap.png"),
  mug: require("../assets/shop/mug.png"),
};
const coins = (n: number) => `${n.toLocaleString("en")} coins`;
export default function ShopScreen() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [notice, setNotice] = useState("Loading…");
  const [chosen, setChosen] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [delivery, setDelivery] = useState({ name: "", phone: "", address: "" });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const result = await Promise.resolve(supabase?.rpc("shop_view")).catch(() => null);
    const next = result && !result.error ? readShop(result.data) : null;
    if (next) setShop(next);
    setNotice(next ? "" : "Couldn't open the shop. Connect to the internet and try again.");
    return !!next;
  }, []);
  useEffect(() => void load(), [load]);
  const pick = (item: Item) => {
    setChosen(item.id);
    setSize(null);
    setNotice("");
  };
  async function change(name: string, args: Record<string, unknown>, done: string, failed: (message: string) => string) {
    if (!supabase || busy) return;
    setBusy(true);
    setNotice("");
    const { error } = await Promise.resolve(supabase.rpc(name, args)).catch(() => ({ error: { message: "" } }));
    if (!error) setChosen(null);
    // The list shows what really happened, also when an answer got lost on the way.
    const loaded = await load();
    if (error) setNotice(failed(error.message));
    else if (loaded) setNotice(done);
    setBusy(false);
  }
  const order = (item: Item) => {
    const problem = checkDelivery(item, size, delivery);
    if (problem) return setNotice(problem);
    void change(
      "place_shop_order",
      { p_item: item.id, p_size: size, p_price: item.price, p_name: delivery.name, p_phone: delivery.phone, p_address: delivery.address },
      "Shukriya! Your order is in. We'll call before we send it.",
      orderError,
    );
  };
  return (
    <Page
      header={
        <>
          <Link href="/account" replace style={s.back}>‹ Your account</Link>
          <Text accessibilityRole="header" style={ui.heading}>Coin shop</Text>
          <Text>{shop ? `You have ${coins(shop.coins)}` : "Shirts, caps and mugs for your coins"}</Text>
        </>
      }
    >
      {shop && (
        <View style={s.items}>
          {shop.items.map((item) => {
            const stop = blocked(shop, item);
            const open = chosen === item.id && !stop;
            return (
              <View key={item.id} style={[ui.panel, s.item, open && s.open]}>
                {pictures[item.id] && <Image source={pictures[item.id]} style={s.picture} resizeMode="contain" accessibilityLabel={item.name} />}
                <Text style={ui.title}>{item.name}</Text>
                <Text style={ui.figure}>{coins(item.price)}</Text>
                {stop ? (
                  <Text style={ui.note}>{stop}</Text>
                ) : !open ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${item.name}`} onPress={() => pick(item)} style={ui.button}>
                    <Text style={ui.buttonText}>Choose</Text>
                  </Pressable>
                ) : (
                  <>
                    {!!item.sizes.length && (
                      <View accessibilityRole="radiogroup" accessibilityLabel="Size" style={ui.row}>
                        {item.sizes.map((value) => (
                          <Pressable key={value} accessibilityRole="radio" aria-checked={size === value} onPress={() => setSize(value)} style={[ui.choice, size === value && ui.chosen]}>
                            <Text>{value}</Text>
                          </Pressable>
                        ))}
                      </View>
                    )}
                    {([["name", "Name"], ["phone", "Phone"], ["address", "Address: house, street, area"]] as const).map(([key, label]) => (
                      <TextInput
                        key={key}
                        style={ui.input}
                        accessibilityLabel={label}
                        placeholder={label}
                        value={delivery[key]}
                        onChangeText={(value) => setDelivery((old) => ({ ...old, [key]: value }))}
                        keyboardType={key === "phone" ? "phone-pad" : "default"}
                        autoComplete={key === "phone" ? "tel" : key === "name" ? "name" : "street-address"}
                        maxLength={key === "phone" ? 20 : key === "name" ? 100 : 400}
                        multiline={key === "address"}
                        editable={!busy}
                      />
                    ))}
                    <Text style={ui.note}>We use these only to deliver this order.</Text>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => order(item)} style={[ui.button, busy && ui.disabled]}>
                      <Text style={ui.buttonText}>{busy ? "Sending…" : `Order for ${coins(item.price)}`}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setChosen(null); setNotice(""); }}>
                      <Text style={ui.link}>Close</Text>
                    </Pressable>
                  </>
                )}
              </View>
            );
          })}
        </View>
      )}
      {!!notice && <Text accessibilityLiveRegion="polite" style={ui.title}>{notice}</Text>}
      {!shop && notice !== "Loading…" && (
        <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={ui.link}>Try again</Text></Pressable>
      )}
      {!!shop?.orders.length && (
        <View style={ui.panel}>
          <Text accessibilityRole="header" style={ui.title}>Your orders</Text>
          {shop.orders.map((o) => (
            <View key={o.id} style={s.order}>
              <Text style={ui.title}>{o.item}{o.size ? `, ${o.size}` : ""}, {coins(o.price)}</Text>
              <Text>{statusText[o.status]}</Text>
              <Text style={ui.note}>Ordered {new Date(o.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</Text>
              {o.status === "placed" && (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void change("cancel_shop_order", { p_id: o.id }, "Order cancelled. Your coins are back.", () => "The order was not cancelled. Check its state above, or try again.")}>
                  <Text style={ui.link}>Cancel order</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}
      <View style={ui.panel}>
        <Text style={ui.title}>How coins work</Text>
        <Text>Finish a trip of 10 minutes or more and earn 10 coins, up to 4 trips a day.</Text>
        <Text style={ui.note}>We look at every order before we send it. Coins from trips that didn't happen don't count. Coins can't be changed into cash.</Text>
      </View>
    </Page>
  );
}
const s = StyleSheet.create({
  back: { color: color.ink, fontFamily: font.bold, fontSize: 15, paddingVertical: 6 },
  items: { flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "flex-start" },
  item: { flexGrow: 1, flexBasis: 200 },
  open: { borderColor: color.green, flexBasis: "100%" },
  picture: { width: "100%", height: 150, borderRadius: 10, backgroundColor: color.greenTint },
  order: { gap: 2, paddingTop: 10, borderTopWidth: 1, borderTopColor: color.line },
});
