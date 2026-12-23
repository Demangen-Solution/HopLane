import React from "react";
import { Link } from "expo-router";
import { Text, View } from "react-native";
import { useAuth } from "../src/auth/AuthProvider";
import { supabase } from "../src/auth/client";
import { AdminOperations } from "../src/admin/AdminOperations";
export default function Admin() {
  const { profile } = useAuth();
  if (!supabase || profile?.role !== "admin")
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: "center", gap: 16 }}>
        <Text>Verified admin access required.</Text>
        <Link href="/account">Open account</Link>
      </View>
    );
  const client = supabase;
  return (
    <AdminOperations
      role={profile.role}
      rpc={async (name, args) => {
        const { data, error } = await client.rpc(name, args);
        return { data, error };
      }}
    />
  );
}
