type Failure = { message: string; status?: number; code?: string } | null;
/** The parts of the Supabase client this needs. */
export type RecoveryClient = {
  auth: {
    verifyOtp(input: { email: string; token: string; type: "recovery" }): PromiseLike<{ error: Failure }>;
    updateUser(input: { password: string }): PromiseLike<{ error: Failure }>;
    signOut(input: { scope: "global" }): PromiseLike<{ error: Failure }>;
  };
};
export type ResetOutcome = "changed" | "wrong_code" | "weak_password" | "too_many" | "refused";
/** Emailed codes are 6 to 10 digits, as set in Supabase. People paste them with spaces. */
export function readCode(text: string): string | null {
  const code = text.replace(/[\s-]/g, "");
  return /^\d{6,10}$/.test(code) ? code : null;
}
function reason(error: NonNullable<Failure>): ResetOutcome {
  if (error.status === 429) return "too_many";
  if (error.code === "weak_password") return "weak_password";
  return "refused";
}
/** Sets a new password with an emailed code. A code works once, so after it is accepted
 * a refused password can be corrected and tried again without a new code. */
export function passwordReset(client: RecoveryClient) {
  let accepted: string | null = null;
  return async (email: string, code: string, password: string): Promise<ResetOutcome> => {
    const attempt = `${email} ${code}`;
    if (accepted !== attempt) {
      const { error } = await client.auth.verifyOtp({ email, token: code, type: "recovery" });
      if (error) return error.code === "otp_expired" ? "wrong_code" : reason(error);
      accepted = attempt;
    }
    const { error } = await client.auth.updateUser({ password });
    // Choosing the password they already had still leaves them with one that works.
    if (error && error.code !== "same_password") return reason(error);
    // Whoever knew the old password must not stay signed in. If this fails, the new password still holds.
    await Promise.resolve(client.auth.signOut({ scope: "global" })).catch(() => {});
    return "changed";
  };
}
export const resetMessages: Record<Exclude<ResetOutcome, "changed">, string> = {
  wrong_code: "That code is wrong or too old. Check the newest email, or ask for a new code.",
  weak_password: "That password is too easy to guess. Choose a different one.",
  too_many: "Too many tries. Wait a few minutes, then try again.",
  refused: "Your password was not changed. Check your connection and try again.",
};
