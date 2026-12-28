# Public beta launch

Do these in order. The app keeps working between steps.

1. **Operator details.** Fill `operator` in `src/legal/content.ts`. Until then the privacy policy and terms show a draft notice.
2. **Database.** Apply migrations 024 to 027 in `supabase/migrations`, in order, before the website is deployed. Without them, route reports, bus times, the coin shop and the admin lists answer with an error, and daily counts are lost without a message.
3. **Email.** In Supabase, Authentication, set up custom SMTP (Resend) with a verified sending domain. Supabase's own mailer sends only to the project's team.
4. **Email templates.** The app asks for a code, so both templates must contain it:
   - Confirm signup: `<h2>Confirm your email</h2><p>Your HopLane code is <strong>{{ .Token }}</strong>. Enter it in the app.</p>`
   - Reset password: `<h2>Reset your password</h2><p>Your HopLane code is <strong>{{ .Token }}</strong>. If you didn't ask for it, ignore this email.</p>`
5. **Confirm email.** Switch it on in Authentication, Sign In / Providers, Email. Do this after step 4 is tested, or new people can't get in. Existing accounts are not affected.
6. **Coin shop.** Check the prices in `/admin` and set the stock once the items are in hand. Until then the shop shows "Not in stock yet".
7. **Test** sign-up, a wrong code, a new code and a password reset with an address outside the team.

## A separate production database

The live site uses the test project `hoplane-dev`. For production, create a new project, apply every migration in order, deploy both voice functions with their secrets, repeat steps 3 to 5, and change `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in Vercel and the Android workflow. Accounts don't move by themselves.

## What the admin sees

`/admin` opens with a beta overview: people, trips and errors per day in Karachi time, open route reports, the most started trips and recent errors. It names nobody. Closing a report is recorded in the audit log. Correct the route itself in `src/routes/`.

Errors are cleaned of emails, phone numbers and tokens on the device, stored without an account, limited to 100 an hour in all, and deleted after 30 days. Days of use are deleted after 90 days.
