import React, { useRef, useState } from "react";
import { parseOperatingRules } from "./operatingRules";
import BetaOverview from "./BetaOverview";
import Fleet from "./Fleet";
import ShopOrders from "./ShopOrders";
import { parseSharedPublish } from "./sharedGuidance";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import Page from "../ui/Page";
import { ui } from "../ui/styles";
import { color } from "../ui/theme";

/** Pass an authenticated Supabase RPC adapter. Never pass a service-role key. */
export type AdminRpc = (
  name: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;
export type Action =
  | "route"
  | "stop"
  | "append"
  | "fare"
  | "publish"
  | "schedule"
  | "sharedPublish"
  | "sharedUnpublish"
  | "bus"
  | "assign";
type Field = { key: string; label: string; hint?: string; multiline?: boolean };
const fields: Record<Action, Field[]> = {
  route: [
    { key: "name", label: "Route name" },
    { key: "direction", label: "Direction" },
    { key: "source", label: "HTTPS source URL (required for real data)" },
    { key: "verified", label: "Verified date/time (ISO 8601)" },
    { key: "demo", label: "Is demo data? yes / no" },
  ],
  stop: [
    { key: "name", label: "Stop name" },
    { key: "lat", label: "Latitude" },
    { key: "lon", label: "Longitude" },
    { key: "source", label: "HTTPS source URL (optional for demo)" },
    { key: "verified", label: "Verified date/time (ISO 8601)" },
  ],
  append: [
    { key: "route", label: "Draft route ID" },
    { key: "stop", label: "Stop ID" },
    { key: "minutes", label: "Minutes from previous stop (0 for first)" },
  ],
  fare: [
    { key: "route", label: "Draft route ID" },
    { key: "amount", label: "Fare in PKR" },
    { key: "source", label: "HTTPS evidence URL" },
    { key: "verified", label: "Verified date/time (ISO 8601)" },
    { key: "estimate", label: "Estimated fare? yes / no" },
  ],
  publish: [{ key: "route", label: "Draft route ID" }],
  schedule: [
    {key:"route",label:"Route UUID"},
    {key:"from",label:"Start time in Karachi (HH:MM)"},
    {key:"to",label:"End time in Karachi (HH:MM)"},
    {key:"days",label:"Days: 0 Sunday through 6 Saturday, comma-separated"},
    {key:"wait",label:"Estimated wait minutes (0–120)"},
    {key:"source",label:"HTTPS evidence URL"},
    {key:"verified",label:"Verification timestamp (ISO 8601)"},
    {key:"expires",label:"Source expiry timestamp (ISO 8601; ≤31 days)"},
  ],
  sharedPublish: [
    {key:"id",label:"Existing guidance UUID (blank creates new)"},
    {key:"origin",label:"Exact origin"},
    {key:"destination",label:"Exact destination"},
    {key:"source",label:"HTTPS evidence source"},
    {key:"expires",label:"Expiry timestamp (ISO 8601; max 90 days)"},
    {key:"legs",label:"Verified ordered legs JSON",multiline:true,hint:'[{"kind":"ride","mode":"chingchi","from":"Example A","to":"Example B","stops":[],"farePkr":10,"minutes":5,"sourceUrl":"https://example.test/evidence"}]'},
  ],
  sharedUnpublish:[{key:"id",label:"Guidance UUID"}],
  bus: [
    { key: "route", label: "Published route ID" },
    { key: "label", label: "Bus identifier" },
    { key: "confirmed", label: "Vehicle independently verified? yes / no" },
  ],
  assign: [
    { key: "driver", label: "Driver account UUID" },
    { key: "vehicle", label: "Verified vehicle UUID" },
    {
      key: "confirmed",
      label: "Driver identity independently verified? yes / no",
    },
  ],
};
const titles: Record<Action, string> = {
  route: "Create draft route",
  stop: "Create stop",
  append: "Add stop to draft route",
  fare: "Set draft fare",
  publish: "Publish route",
  schedule: "Set verified operating schedule",
  sharedPublish: "Publish verified shared transport guidance",
  sharedUnpublish: "Unpublish shared transport guidance",
  bus: "Register verified bus",
  assign: "Assign verified driver",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function required(values: Record<string, string>, key: string) {
  const value = values[key]?.trim();
  if (!value) throw Error(key + " is required.");
  return value;
}
function uuid(v: Record<string, string>, key: string) {
  const value = required(v, key);
  if (!UUID.test(value)) throw Error(key + " must be a UUID.");
  return value;
}
function number(
  v: Record<string, string>,
  key: string,
  min: number,
  max: number,
  integer = false,
) {
  const raw = required(v, key);
  const n = Number(raw);
  if (
    // Plain decimals only: Number() would also accept 0x10 and 1e3.
    !/^-?\d+(?:\.\d+)?$/.test(raw) ||
    !Number.isFinite(n) ||
    n < min ||
    n > max ||
    (integer && !Number.isInteger(n))
  )
    throw Error(key + " has an invalid value.");
  return n;
}
function flag(v: Record<string, string>, key: string) {
  const value = required(v, key).toLowerCase();
  if (value !== "yes" && value !== "no")
    throw Error(key + " must be yes or no.");
  return value === "yes";
}
function provenance(v: Record<string, string>) {
  const source = v.source?.trim() || null,
    verified = v.verified?.trim() || null;
  if (Boolean(source) !== Boolean(verified))
    throw Error("Source and verified timestamp must be provided together.");
  if (source && !/^https:\/\/[^\s]+$/.test(source))
    throw Error("Use an HTTPS source URL.");
  if (
    verified &&
    (!Number.isFinite(Date.parse(verified)) ||
      Date.parse(verified) > Date.now())
  )
    throw Error("Invalid verification date.");
  return { p_source: source, p_verified_at: verified };
}
export function adminRequest(
  action: Action,
  v: Record<string, string>,
): { name: string; args: Record<string, unknown> } {
  switch (action) {
    case "route":
      return {
        name: "admin_create_route",
        args: {
          p_name: required(v, "name"),
          p_direction: required(v, "direction"),
          p_demo: flag(v, "demo"),
          ...provenance(v),
        },
      };
    case "stop":
      return {
        name: "admin_create_stop",
        args: {
          p_name: required(v, "name"),
          p_lat: number(v, "lat", -90, 90),
          p_lon: number(v, "lon", -180, 180),
          ...provenance(v),
        },
      };
    case "append":
      return {
        name: "admin_append_route_stop",
        args: {
          p_route: uuid(v, "route"),
          p_stop: uuid(v, "stop"),
          p_minutes: number(v, "minutes", 0, 180, true),
        },
      };
    case "fare":
      return {
        name: "admin_set_fare",
        args: {
          p_route: uuid(v, "route"),
          p_amount: number(v, "amount", 0, 100000, true),
          p_estimate: flag(v, "estimate"),
          ...provenance(v),
        },
      };
    case "sharedPublish":
      return {name:"publish_shared_guidance",args:parseSharedPublish(v)};
    case "sharedUnpublish":
      return {name:"unpublish_shared_guidance",args:{p_id:uuid(v,"id")}};
    case "schedule":
      return {name:"set_route_operating_rules",args:parseOperatingRules(v)};
    case "publish":
      return {
        name: "admin_publish_route",
        args: { p_route: uuid(v, "route") },
      };
    case "bus":
      return {
        name: "admin_register_bus",
        args: {
          p_route: uuid(v, "route"),
          p_label: required(v, "label"),
          p_confirmed: flag(v, "confirmed"),
        },
      };
    case "assign": {
      if (!flag(v, "confirmed"))
        throw Error("Verify driver identity before assigning.");
      return {
        name: "assign_verified_driver",
        args: { p_driver: uuid(v, "driver"), p_vehicle: uuid(v, "vehicle") },
      };
    }
  }
}
/** Role is for UI display only. The database independently authorizes every action. */
export function AdminOperations({
  role,
  rpc,
}: {
  role: string | null;
  rpc: AdminRpc | null;
}) {
  const [action, setAction] = useState<Action>("route");
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState(false);
  const [version, setVersion] = useState(0);
  const page = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const form = useRef<React.ComponentRef<typeof View>>(null);
  function choose(next: Action, filled: Record<string, string> = {}) {
    setAction(next);
    setValues(filled);
    setConfirmation(false);
    setNotice("");
  }
  /** From the list above the form: open it with the ids filled in. */
  function pick(next: Action, filled: Record<string, string>) {
    choose(next, filled);
    const content = page.current?.getInnerViewRef() as unknown as React.ComponentRef<typeof View> | null;
    if (content) form.current?.measureLayout(content, (_x, y) => page.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), () => {});
  }
  if (role !== "admin" || !rpc)
    return (
      <View style={ui.panel}>
        <Text style={ui.title}>Admin access required</Text>
        <Text>
          Sign in with a verified administrator account. No operations are
          available in local demo mode.
        </Text>
      </View>
    );
  async function save() {
    if (busy || !rpc) return;
    if (!confirmation) {
      setConfirmation(true);
      setNotice("Review these details, then confirm the operation.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const req = adminRequest(action, values);
      const result = await rpc(req.name, req.args);
      if (result.error) throw new Error(result.error.message);
      setNotice(
        "Saved successfully." +
          (result.data != null
            ? " Result: " + JSON.stringify(result.data)
            : ""),
      );
      setConfirmation(false);
      setVersion((n) => n + 1);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Operation failed.");
      setConfirmation(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      scrollRef={page}
      header={
        <>
          <Text accessibilityRole="header" style={ui.heading}>
            Transit administration
          </Text>
          <Text>
            Create draft routes, add at least two ordered stops, set an evidenced
            fare, then publish. Verify vehicle and driver identity before
            registering and assigning.
          </Text>
        </>
      }
    >
      <BetaOverview rpc={rpc} />
      <ShopOrders rpc={rpc} />
      <Fleet rpc={rpc} version={version} onPick={pick} />
      <View style={s.actions}>
        {(Object.keys(fields) as Action[]).map((a) => (
          <Pressable
            key={a}
            accessibilityRole="button"
            aria-selected={a === action}
            disabled={busy}
            onPress={() => choose(a)}
            style={[s.action, a === action ? s.selected : null]}
          >
            <Text style={a === action ? s.white : s.buttonText}>
              {titles[a]}
            </Text>
          </Pressable>
        ))}
      </View>
      <View ref={form} style={ui.panel}>
        <Text style={ui.title}>{titles[action]}</Text>
        {fields[action].map((f) => (
          <View key={f.key}>
            <Text style={s.label}>{f.label}</Text>
            <TextInput
              editable={!busy}
              accessibilityLabel={f.label}
              value={values[f.key] || ""}
              autoCapitalize="none"
              multiline={f.multiline}
              placeholder={f.hint}
              onChangeText={(text) => {
                setValues((prev) => ({ ...prev, [f.key]: text }));
                setConfirmation(false);
                setNotice("");
              }}
              style={ui.input}
            />
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={save}
          style={ui.button}
        >
          <Text style={ui.buttonText}>
            {busy
              ? "Saving…"
              : confirmation
                ? "Confirm operation"
                : "Review operation"}
          </Text>
        </Pressable>
        {notice ? (
          <Text selectable accessibilityLiveRegion="polite" style={s.notice}>
            {notice}
          </Text>
        ) : null}
      </View>
    </Page>
  );
}
const s = StyleSheet.create({
  label: { fontSize: 14, fontWeight: "700", marginBottom: 4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: color.green,
    backgroundColor: color.white,
  },
  selected: { backgroundColor: color.green },
  buttonText: { color: color.green, fontWeight: "700" },
  white: { color: color.white, fontWeight: "700" },
  notice: { padding: 12, borderRadius: 10, backgroundColor: color.greenTint },
});
