export type DeleteOutcome =
  | "deleted"
  | "wrong_password"
  | "last_admin"
  | "refused"
  | "unconfirmed";
type Failure = { message: string; status?: number; code?: string } | null;
/** The parts of the Supabase client this needs. */
export type DeleteClient = {
  auth: {
    signInWithPassword(input: {
      email: string;
      password: string;
    }): PromiseLike<{ error: Failure }>;
    signOut(input: { scope: "local" }): PromiseLike<{ error: Failure }>;
  };
  rpc(name: "delete_my_account"): PromiseLike<{ error: Failure }>;
};
/** Permanently deletes the signed-in account. The password is asked again so an
 * unlocked phone in someone else's hands is not enough. */
export async function deleteAccount(
  client: DeleteClient,
  email: string,
  password: string,
  stopTracking: () => Promise<void>,
): Promise<DeleteOutcome> {
  const check = await client.auth.signInWithPassword({ email, password });
  if (check.error) {
    if (check.error.code === "invalid_credentials") return "wrong_password";
    return "refused";
  }
  await stopTracking();
  let error: Failure;
  try {
    ({ error } = await client.rpc("delete_my_account"));
  } catch {
    return "unconfirmed";
  }
  // Only an answer from the database (it carries a code) proves nothing changed.
  if (error)
    return !error.code
      ? "unconfirmed"
      : error.message === "last admin"
        ? "last_admin"
        : "refused";
  // The account is gone whether or not this phone can reach the server now.
  await Promise.resolve(client.auth.signOut({ scope: "local" })).catch(() => {});
  return "deleted";
}
export const deleteMessages: Record<DeleteOutcome, string> = {
  deleted: "Your account and its data were permanently deleted.",
  wrong_password: "That password is not correct. Nothing was deleted.",
  last_admin:
    "You are the only admin. Give another account the admin role first. Nothing was deleted.",
  refused: "Your account was not deleted. Retry when online.",
  unconfirmed:
    "The connection dropped, so deletion could not be confirmed. Sign out, then try to sign in again to check.",
};
