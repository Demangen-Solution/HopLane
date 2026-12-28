export type Item = { id: string; name: string; price: number; inStock: boolean; sizes: string[] };
export type Order = { id: string; item: string; size: string | null; price: number; status: "placed" | "sent" | "refused" | "cancelled"; created_at: string };
export type Shop = { coins: number; items: Item[]; orders: Order[] };
export type Delivery = { name: string; phone: string; address: string };
export function readShop(data: unknown): Shop | null {
  const v = data as Shop | null;
  return v && typeof v === "object" && Number.isInteger(v.coins) && Array.isArray(v.orders) && Array.isArray(v.items) &&
    v.items.every((i) => typeof i?.id === "string" && typeof i.name === "string" && Number.isInteger(i.price) && Array.isArray(i.sizes))
    ? v
    : null;
}
/** What keeps this person from ordering the item now, or null when they can. */
export function blocked(shop: Shop, item: Item): string | null {
  if (!item.inStock) return "Not in stock yet";
  if (shop.orders.some((o) => o.status === "placed")) return "Finish your open order first";
  const short = item.price - shop.coins;
  return short > 0 ? `${short.toLocaleString("en")} more coins to go` : null;
}
/** The same rules as the server, said before anything is sent. */
export function checkDelivery(item: Item, size: string | null, d: Delivery): string | null {
  if (item.sizes.length && !size) return "Choose a size.";
  if (d.name.trim().length < 2) return "Enter the name for the parcel.";
  if (!/^[0-9+ -]{10,20}$/.test(d.phone.trim())) return "Enter a phone number, such as 0300 1234567.";
  if (d.address.trim().length < 10) return "Enter the full address: house, street and area.";
  return null;
}
const refusals: Record<string, string> = {
  "out of stock": "The last one just went. No coins were taken.",
  "price changed": "The price changed. Check it and order again.",
  "not enough coins": "You don't have enough coins for this.",
  "order already open": "You already have an open order.",
};
export const orderError = (message: string) => refusals[message] ?? "Your order didn't go through. Check your internet, then look under Your orders before you try again.";
export const statusText: Record<Order["status"], string> = {
  placed: "Received. We'll call before we send it.",
  sent: "Sent",
  refused: "Not accepted. Your coins are back.",
  cancelled: "Cancelled. Your coins are back.",
};
