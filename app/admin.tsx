import React from "react";
import { Link } from "expo-router";
import { View } from "react-native";
import { Text } from "../src/ui/text";
import { ui } from "../src/ui/styles";
import { color } from "../src/ui/theme";
import { useAuth } from "../src/auth/AuthProvider";
import { supabase } from "../src/auth/client";
import { AdminOperations, type AdminRpc } from "../src/admin/AdminOperations";
const rpc: AdminRpc = async (name, args) => {
  if (!supabase) return { data: null, error: { message: "Not connected." } };
  const { data, error } = await supabase.rpc(name, args);
  return { data, error };
};
export default function Admin() {
  const { profile } = useAuth();
  if (!supabase || profile?.role !== "admin")
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: "center", gap: 10, alignItems: "center", backgroundColor: color.sheet }}>
        <Text>Verified admin access required.</Text>
        <Link href="/account" style={ui.link}>Open account</Link>
      </View>
    );
  return (
    <AdminOperations
      role={profile.role}
      rpc={rpc}
    />
  );
}
