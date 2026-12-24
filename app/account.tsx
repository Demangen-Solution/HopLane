import { stopDriverTracking } from "../src/tracking/driverTracking";
import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Link } from "expo-router";
import {
  AuthProvider,
  useAuth,
  useOptionalAuth,
} from "../src/auth/AuthProvider";
import { supabase } from "../src/auth/client";
import { deleteAccount, deleteMessages } from "../src/auth/deleteAccount";
import {
  validateAccountForm,
  canOperateDriver,
  canOperateAdmin,
} from "../src/auth/validation";
function Button({
  label,
  onPress,
  disabled = false,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        s.button,
        danger && { backgroundColor: "#A32020" },
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}
function Account() {
  const auth = useAuth();
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState(false);
  async function submit() {
    if (!supabase || busy) return;
    const error = validateAccountForm(
      email,
      password,
      signup ? name : undefined,
    );
    if (error) {
      setMessage(error);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (signup) {
        const response = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (response.error)
          setMessage("Could not create account. Check your details or retry.");
        else {
          setPassword("");
          setName("");
          if (!response.data.session) {
            setMessage(
              "Check your email for confirmation. Open the link, then return and sign in.",
            );
            setSignup(false);
          }
        }
      } else {
        const response = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (response.error)
          setMessage(
            "Could not sign in. Check your email, password and email confirmation.",
          );
        else setPassword("");
      }
    } catch {
      setMessage("Connection unavailable. Retry when online.");
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    if (!supabase || busy) return;
    setBusy(true);
    try {
      await stopDriverTracking();
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error)
        setMessage(
          "Sign out did not complete. Stop tracking and reconnect, then retry.",
        );
      else {
        setMessage("Signed out.");
        setPassword("");
      }
    } catch {
      setMessage(
        "Sign out did not complete. Stop tracking and reconnect, then retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function removeAccount() {
    const email = auth.session?.user.email;
    if (!supabase || !email || busy) return;
    if (!password) {
      setMessage("Enter your password to delete this account.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const outcome = await deleteAccount(
        supabase,
        email,
        password,
        stopDriverTracking,
      );
      setMessage(deleteMessages[outcome]);
      if (outcome === "deleted") setDeleting(false);
    } catch {
      setMessage(deleteMessages.refused);
    } finally {
      setPassword("");
      setBusy(false);
    }
  }
  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.wrap}
      keyboardShouldPersistTaps="handled"
    >
      <Link href="/" replace style={s.back}>
        ‹ HopLane home
      </Link>
      <Text accessibilityRole="header" style={s.heading}>
        Your account
      </Text>
      <View style={s.card}>
        {!auth.configured ? (
          <>
            <Text style={s.title}>Demo mode</Text>
            <Text style={s.note}>
              Account service is not configured. No real sign-up, driver or
              admin permissions are available. You may explore the separate
              local demo.
            </Text>
            <Link href="/" replace style={s.back}>
              Explore demo
            </Link>
          </>
        ) : auth.initializing ? (
          <Text>Loading account…</Text>
        ) : auth.session ? (
          <>
            <Text style={s.title}>{auth.session.user.email}</Text>
            {auth.profileLoading ? (
              <Text>Verifying your profile…</Text>
            ) : auth.profile ? (
              <>
                <Text style={s.title}>{auth.profile.display_name}</Text>
                <Text accessibilityLabel="Verified server role" style={s.note}>
                  Verified account role: {auth.profile.role}
                </Text>
                {canOperateDriver(auth.profile) && (
                  <Text style={s.note}>
                    Driver role verified. A valid bus assignment is still
                    required by the server.
                  </Text>
                )}
                {canOperateAdmin(auth.profile) && (
                  <Text style={s.note}>
                    Admin role verified. Server-side policies still authorize
                    each action.
                  </Text>
                )}
                <Button
                  label="Refresh verified role"
                  onPress={auth.refreshProfile}
                />
              </>
            ) : (
              <>
                <Text style={s.note}>
                  {auth.profileError ?? "Profile is not available."}
                </Text>
                <Button label="Retry profile" onPress={auth.refreshProfile} />
              </>
            )}
            <Button label="Sign out" onPress={signOut} disabled={busy} />
            {deleting ? (
              <View style={s.danger}>
                <Text accessibilityRole="header" style={s.title}>
                  Delete your account?
                </Text>
                <Text style={s.note}>
                  This permanently deletes your profile, trips, family links,
                  reward points and driver shifts. An active trip or shift ends
                  now. This cannot be undone.
                </Text>
                <TextInput
                  style={s.input}
                  accessibilityLabel="Password to confirm deletion"
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete="current-password"
                  editable={!busy}
                />
                <Button
                  label={busy ? "Please wait…" : "Permanently delete account"}
                  onPress={removeAccount}
                  disabled={busy}
                  danger
                />
                <Button
                  label="Keep my account"
                  onPress={() => {
                    setDeleting(false);
                    setPassword("");
                    setMessage("");
                  }}
                  disabled={busy}
                />
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setDeleting(true);
                  setPassword("");
                  setMessage("");
                }}
                disabled={busy}
              >
                <Text style={[s.back, { color: "#A32020" }]}>
                  Delete account
                </Text>
              </Pressable>
            )}
          </>
        ) : (
          <>
            <Text style={s.title}>
              {signup ? "Create your account" : "Sign in"}
            </Text>
            <Text style={s.note}>
              Same account for all users. Driver access requires admin
              verification.
            </Text>
            {signup && (
              <TextInput
                style={s.input}
                accessibilityLabel="Display name"
                placeholder="Display name"
                autoComplete="name"
                value={name}
                onChangeText={setName}
                editable={!busy}
                maxLength={100}
              />
            )}
            <TextInput
              style={s.input}
              accessibilityLabel="Email"
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              editable={!busy}
            />
            <TextInput
              style={s.input}
              accessibilityLabel="Password"
              placeholder="Password (at least 8 characters)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={signup ? "new-password" : "current-password"}
              editable={!busy}
            />
            <Button
              label={
                busy ? "Please wait…" : signup ? "Create account" : "Sign in"
              }
              onPress={submit}
              disabled={busy}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSignup(!signup);
                setMessage("");
                setPassword("");
              }}
              disabled={busy}
            >
              <Text style={s.back}>
                {signup
                  ? "Already have an account? Sign in"
                  : "New here? Create account"}
              </Text>
            </Pressable>
            <Text style={s.note}>
              To delete your account and its data, sign in and choose Delete
              account.
            </Text>
          </>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={s.note}>
            {message}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}
export default function AccountRoute() {
  const existing = useOptionalAuth();
  return existing ? (
    <Account />
  ) : (
    <AuthProvider>
      <Account />
    </AuthProvider>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F7F2" },
  wrap: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    padding: 20,
    gap: 15,
  },
  back: { color: "#006B51", fontWeight: "800" },
  heading: { fontSize: 32, fontWeight: "900", color: "#15332D" },
  card: { padding: 22, borderRadius: 20, backgroundColor: "white", gap: 14 },
  title: { fontSize: 20, fontWeight: "800", color: "#15332D" },
  note: { color: "#587068", lineHeight: 20 },
  danger: {
    borderWidth: 1,
    borderColor: "#A32020",
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: "#DCE7DD",
    padding: 14,
    borderRadius: 10,
    color: "#15332D",
    fontSize: 15,
  },
  button: {
    backgroundColor: "#006B51",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: { color: "white", fontWeight: "800" },
});
