import { stopDriverTracking } from "../tracking/driverTracking";
import React, { useRef, useState } from "react";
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
import { createRecoveryClient, supabase } from "./client";
import { passwordReset, readCode, resetMessages } from "./recovery";
import Points from "../rewards/Points";
import { deleteAccount, deleteMessages } from "./deleteAccount";
import {
  validateAccountForm,
  validEmail,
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
function Choice({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}>
      <Text style={ui.link}>{label}</Text>
    </Pressable>
  );
}
/** "confirm" and "reset" wait for a code from an email; "forgot" asks for one. */
type Mode = "signin" | "signup" | "confirm" | "forgot" | "reset";
const titles: Record<Mode, string> = {
  signin: "Sign in",
  signup: "Create your account",
  confirm: "Confirm your email",
  forgot: "Reset your password",
  reset: "Choose a new password",
};
const actions: Record<Mode, string> = {
  signin: "Sign in",
  signup: "Create account",
  confirm: "Confirm email",
  forgot: "Email me a code",
  reset: "Change password",
};
const offline = "Connection unavailable. Retry when online.";
const tooMany = "Too many tries. Wait a few minutes, then try again.";
const badCode = "Enter the code from the email. It has at least 6 digits.";
function Account({ gate = false }: { gate?: boolean }) {
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const signup = mode === "signup";
  const [code, setCode] = useState("");
  const reset = useRef<ReturnType<typeof passwordReset> | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState(false);
  function go(next: Mode, note = "") {
    setMode(next);
    setMessage(note);
    setPassword("");
    setCode("");
  }
  async function sendCode(kind: "signup" | "recovery") {
    if (!supabase || busy) return;
    if (!validEmail(email)) return setMessage("Enter a valid email address.");
    setBusy(true);
    setMessage("");
    try {
      const { error } =
        kind === "signup"
          ? await supabase.auth.resend({ type: "signup", email: email.trim() })
          : await supabase.auth.resetPasswordForEmail(email.trim());
      if (error)
        setMessage(error.status === 429 ? tooMany : "Could not send the email. Try again in a few minutes.");
      // The same words whether or not the account exists, so nobody can test an address here.
      else if (kind === "signup") go("confirm", "If this email is waiting to be confirmed, a new code is on its way.");
      else go("reset", "If this email has an account, a code is on its way. Check your spam folder too.");
    } catch {
      setMessage(offline);
    } finally {
      setBusy(false);
    }
  }
  async function confirmEmail() {
    const token = readCode(code);
    if (!supabase || busy) return;
    if (!validEmail(email)) return setMessage("Enter a valid email address.");
    if (!token) return setMessage(badCode);
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: "email" });
      if (!error) go("signin");
      else if (error.status === 429) setMessage(tooMany);
      else setMessage(error.code === "otp_expired" ? resetMessages.wrong_code : "Your email was not confirmed. Check your connection and try again.");
    } catch {
      setMessage(offline);
    } finally {
      setBusy(false);
    }
  }
  async function changePassword() {
    const token = readCode(code);
    if (!supabase || busy) return;
    const error = validateAccountForm(email, password);
    if (error) return setMessage(error);
    if (!token) return setMessage(badCode);
    setBusy(true);
    setMessage("");
    try {
      const recovery = createRecoveryClient();
      if (!reset.current && recovery) reset.current = passwordReset(recovery);
      const outcome = (await reset.current?.(email.trim(), token, password)) ?? "refused";
      if (outcome !== "changed") return setMessage(resetMessages[outcome]);
      reset.current = null;
      const signedIn = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      go("signin", signedIn.error ? "Your password is changed. Sign in with it." : "");
    } catch {
      setMessage(resetMessages.refused);
    } finally {
      setBusy(false);
    }
  }
  const act = { signin: submit, signup: submit, confirm: confirmEmail, forgot: () => sendCode("recovery"), reset: changePassword }[mode];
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
          setName("");
          // With a session they have an account now, so signing out leads back to "Sign in".
          if (response.data.session) go("signin");
          else
            go(
              "confirm",
              "We emailed you a code. If none comes, you may already have an account: sign in or reset your password.",
            );
        }
      } else {
        const response = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (response.error?.code === "email_not_confirmed")
          go("confirm", "Confirm your email first. Enter the code we emailed you, or ask for a new one.");
        else if (response.error)
          setMessage(
            response.error.status === 429 ? tooMany : "Could not sign in. Check your email and password.",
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
      {gate && <Text>An account is free.</Text>}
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
                  coins, shop orders and driver shifts. An active trip or shift ends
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
              {titles[mode]}
            </Text>
            {(mode === "signin" || signup) && (
              <Text style={ui.note}>
                Same account for all users. Driver access requires admin
                verification.
              </Text>
            )}
            {mode === "forgot" && (
              <Text style={ui.note}>We'll email you a code. You need it to choose a new password.</Text>
            )}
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
            {(mode === "confirm" || mode === "reset") && (
              <TextInput
                style={ui.input}
                accessibilityLabel="Code from the email"
                placeholder="Code from the email"
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                editable={!busy}
                maxLength={20}
              />
            )}
            {(mode === "signin" || signup || mode === "reset") && (
              <TextInput
                style={ui.input}
                accessibilityLabel={mode === "reset" ? "New password" : "Password"}
                placeholder={`${mode === "reset" ? "New password" : "Password"} (at least 8 characters)`}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                editable={!busy}
              />
            )}
            {signup && (
              <Text style={ui.note}>
                By creating an account you accept the <Link href="/terms" style={s.inline}>terms</Link> and
                the <Link href="/privacy" style={s.inline}>privacy policy</Link>.
              </Text>
            )}
            <Button
              label={busy ? "Please wait…" : actions[mode]}
              onPress={act}
              disabled={busy}
            />
            {mode === "signin" && <Choice label="Forgot your password?" onPress={() => go("forgot")} disabled={busy} />}
            {(mode === "confirm" || mode === "reset") && (
              <Choice
                label="Send a new code"
                onPress={() => sendCode(mode === "confirm" ? "signup" : "recovery")}
                disabled={busy}
              />
            )}
            <Choice
              label={mode === "signin" ? "New here? Create account" : signup ? "Already have an account? Sign in" : "Back to sign in"}
              onPress={() => go(mode === "signin" ? "signup" : "signin")}
              disabled={busy}
            />
            {(mode === "signin" || signup) && (
              <Text style={ui.note}>
                To delete your account and its data, sign in and choose Delete
                account.
              </Text>
            )}
          </>
        )}
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={ui.note}>
            {message}
          </Text>
        )}
      </View>
      <View style={s.legal}>
        <Link href="/privacy" style={ui.link}>Privacy policy</Link>
        <Link href="/terms" style={ui.link}>Terms of use</Link>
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
  legal: { flexDirection: "row", flexWrap: "wrap", gap: 20 },
  inline: { color: color.green, textDecorationLine: "underline" },
  danger: { borderWidth: 1.5, borderColor: color.danger, borderRadius: 10, padding: 16, gap: 12 },
  dangerButton: { backgroundColor: color.danger, borderColor: color.danger },
});
