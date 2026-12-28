/** Who runs HopLane. While any of these is empty, both pages say they are a draft. */
export const operator = { name: "", address: "", email: "" };
export const isDraft = Object.values(operator).some((value) => !value.trim());
/** Shown in place of a detail that is still missing. */
const contact = operator.email || "the contact address that will be added here";
export type Section = { title: string; text?: string[]; list?: string[] };
export type LegalPage = { title: string; intro: string; sections: Section[] };
export const updated = "28 December 2026";
export const draftNotice = "This is a draft. The operator's name, address and email are still to be added.";
export const privacy: LegalPage = {
  title: "Privacy policy",
  intro: "HopLane keeps what it needs to plan and follow a bus trip in Karachi. It has no advertising and does not sell your information.",
  sections: [
    {
      title: "Who runs HopLane",
      text: [isDraft ? draftNotice : `HopLane is run by ${operator.name}, ${operator.address}. Write to ${operator.email} with any question about your information.`],
    },
    {
      title: "What we keep, and why",
      list: [
        "Your name and email, to sign you in. Your password is stored in protected form and we cannot read it.",
        "Trips you start: the first and last stop, the time, how many steps you marked, and your coins.",
        "When you tap that you're waiting or that you got on: the bus, the stop and the time. Other riders see the stop and how long ago, never who tapped.",
        "If you order from the coin shop: the name, phone number and address you give for delivery.",
        "Mistakes you report about a route: the route, the two stops, your reason and your note.",
        "The days on which you opened the app, to count how many people use it.",
        "When the app fails: the error, the screen, the app version and whether it was Android or the web. This is kept without your name or account.",
        "How many voice requests you made, to limit misuse.",
      ],
    },
    {
      title: "Your location",
      text: [
        "Planning and following a trip on the listed routes does not use your location.",
        "On live routes with bus tracking, your phone asks first. We use your location while your trip is open, to check that you reached a stop. We keep the result of the check, not the place.",
        "Drivers share the bus's location during a shift they start, also when the screen is locked. A notification stays visible. It stops when they end the shift or sign out, and after 12 hours at the latest. We keep only the latest position.",
      ],
    },
    {
      title: "Family links",
      text: ["A link works for 5 to 120 minutes and shows your progress, not your name. On live routes you can choose to include your location. Anyone who has the link can open it. You can stop it at any time."],
    },
    {
      title: "Voice",
      text: [
        "Voice is optional. In the Android app, a recording of up to 14 seconds is sent only after you press Send. In a browser, the browser's own speech service may process your voice under its own terms.",
        "Your recording or words go to Groq, an AI service, which turns them into a destination. We don't keep the recording or the words.",
      ],
    },
    {
      title: "Services we use",
      list: [
        "Supabase: accounts and database, in Mumbai, India",
        "Vercel: the website",
        "Groq: voice requests",
        "Resend: account emails",
      ],
    },
    {
      title: "How long we keep it",
      list: [
        "Your account, trips, coins and route reports: until you delete your account",
        "The days you opened the app: 90 days",
        "Waiting and boarding taps: 90 days",
        "A delivery address: 30 days after we send the order. It is removed at once if the order is cancelled",
        "Errors: 30 days",
        "Voice request counts: about a day",
      ],
    },
    {
      title: "Your choices",
      text: [
        "Open Your account and choose Delete account to remove your profile, trips, reports, coins, orders and links at once. Copies in backups go later, on our hosting provider's schedule.",
        `To see or correct your information, or if you can't sign in, write to ${contact}. We answer within 30 days.`,
        "You can refuse location and microphone access in your phone's settings. You can still plan by typing.",
      ],
    },
    { title: "Children", text: ["HopLane is for people aged 13 and over."] },
    { title: "Changes", text: ["We publish changes on this page with a new date. If we change how we use your location, we tell you in the app first."] },
  ],
};
export const terms: LegalPage = {
  title: "Terms of use",
  intro: "HopLane helps you find a bus in Karachi. It is a free beta, so please check with the conductor before you board.",
  sections: [
    {
      title: "What HopLane can and can't promise",
      list: [
        "Routes marked unconfirmed come from riders' lists. They can be wrong or out of date.",
        "Fares are reported ranges. The conductor decides what you pay.",
        "The time a bus may come is an estimate from other riders' taps. A bus can be earlier, later or not come.",
        "HopLane doesn't run any bus and is not part of any bus operator.",
        "Don't rely on HopLane in an emergency.",
      ],
    },
    {
      title: "Your account",
      list: [
        "You must be 13 or older.",
        "Use your own email and keep your password to yourself.",
        "Don't send false reports, overload the service or try to open other people's trips. We can close an account that does.",
      ],
    },
    {
      title: "Coins and the coin shop",
      text: ["You can earn coins for finished trips and spend them on items in the coin shop while stock lasts. Coins can't be changed into cash or passed on, and prices and rules can change.", "We check each order. We can refuse one, and the coins go back, if the trips behind it didn't happen or we can't deliver to the address."],
    },
    {
      title: "If something goes wrong",
      text: ["HopLane is offered as it is, without a guarantee. As far as the law allows, we are not responsible for a missed bus, a wrong fare or other loss from relying on it. Nothing here limits rights that the law gives you."],
    },
    { title: "Law", text: ["The laws of Pakistan apply to these terms."] },
    {
      title: "Changes and contact",
      text: [`We publish changes on this page with a new date. Write to ${contact} with any question.`],
    },
  ],
};
