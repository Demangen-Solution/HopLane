import { stopDriverTracking } from "../tracking/driverTracking";
import React, { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../ui/text";
import Page from "../ui/Page";
import { ui } from "../ui/styles";
import { color, font } from "../ui/theme";
import { Link } from "expo-router";
import {
  AuthProvider,
  useAuth,
  useOptionalAuth,
} from "./AuthProvider";
import { supabase } from "./client";
import Points from "../rewards/Points";
import { deleteAccount, deleteMessages } from "./deleteAccount";
import {
  validateAccountForm,
  canOperateDriver,
  canOperateAdmin,
} from "./validation";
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
        ui.button,
        danger && s.dangerButton,
        disabled && ui.disabled,
      ]}
    >
      <Text style={ui.buttonText}>{label}</Text>
    </Pressable>
  );
}
function Account({ gate = false }: { gate?: boolean }) {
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
          // They have an account now, so signing out leads back to "Sign in".
          setSignup(false);
          if (!response.data.session)
            setMessage(
              "Check your email for confirmation. Open the link, then return and sign in.",
            );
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
    <Page header={<>
      {gate ? (
        Platform.OS === "web" && <Link href="/" replace style={s.back}>‹ Website</Link>
      ) : (
        <Link href="/plan" replace style={s.back}>
          ‹ HopLane home
        </Link>
      )}
      <Text accessibilityRole="header" style={ui.heading}>
        {gate ? "Sign in to use HopLane" : "Your account"}
      </Text>
      {gate && <Text>An account is free and works straight away.</Text>}
    </>}>
      <View style={ui.panel}>
        {!auth.configured ? (
          <>
            <Text style={ui.title}>Accounts are off</Text>
            <Text style={ui.note}>
              This copy of HopLane has no account service, so signing in is not possible.
              You can still plan trips.
            </Text>
            <Link href="/plan" replace style={ui.link}>
              Plan a trip
            </Link>
          </>
        ) : auth.initializing ? (
          <Text>Loading account…</Text>
        ) : auth.session ? (
          <>
            <Text style={ui.title}>{auth.session.user.email}</Text>
            {auth.profileLoading ? (
              <Text>Verifying your profile…</Text>
            ) : auth.profile ? (
              <>
                <Text style={ui.title}>{auth.profile.display_name}</Text>
                <Text accessibilityLabel="Verified server role" style={ui.note}>
                  Verified account role: {auth.profile.role}
                </Text>
                {canOperateDriver(auth.profile) && (
                  <Text style={ui.note}>
                    Driver role verified. A valid bus assignment is still
                    required by the server.
                  </Text>
                )}
                {canOperateAdmin(auth.profile) && (
                  <Text style={ui.note}>
                    Admin role verified. Server-side policies still authorize
                    each action.
                  </Text>
                )}
                <Points />
                <Button
                  label="Refresh verified role"
                  onPress={auth.refreshProfile}
                />
              </>
            ) : (
              <>
                <Text style={ui.note}>
                  {auth.profileError ?? "Profile is not available."}
                </Text>
                <Button label="Retry profile" onPress={auth.refreshProfile} />
              </>
            )}
            <Button label="Sign out" onPress={signOut} disabled={busy} />
            {deleting ? (
              <View style={s.danger}>
                <Text accessibilityRole="header" style={ui.title}>
                  Delete your account?
                </Text>
                <Text style={ui.note}>
                  This permanently deletes your profile, trips, family links,
                  reward points and driver shifts. An active trip or shift ends
                  now. This cannot be undone.
                </Text>
                <TextInput
                  style={ui.input}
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
                <Text style={[ui.link, { color: color.danger }]}>
                  Delete account
                </Text>
              </Pressable>
            )}
          </>
        ) : (
          <>
            <Text style={ui.title}>
              {signup ? "Create your account" : "Sign in"}
            </Text>
            <Text style={ui.note}>
              Same account for all users. Driver access requires admin
              verification.
            </Text>
            {signup && (
              <TextInput
                style={ui.input}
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
              style={ui.input}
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
              style={ui.input}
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
              <Text style={ui.link}>
                {signup
                  ? "Already have an account? Sign in"
                  : "New here? Create account"}
              </Text>
            </Pressable>
            <Text style={ui.note}>
              To delete your account and its data, sign in and choose Delete
              account.
            </Text>
          </>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={ui.note}>
            {message}
          </Text>
        )}
      </View>
    </Page>
  );
}
/** Stands in for an app screen until the person signs in; the address stays the same. */
export const SignInGate = () => <Account gate />;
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
  back: { color: color.ink, fontFamily: font.bold, fontSize: 15, paddingVertical: 6 },
  danger: { borderWidth: 1.5, borderColor: color.danger, borderRadius: 10, padding: 16, gap: 12 },
  dangerButton: { backgroundColor: color.danger, borderColor: color.danger },
});
