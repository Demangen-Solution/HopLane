import React, { useCallback, useMemo, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { planJourneys } from "../domain/routeEngine";
import { demoDestination, demoOrigin, demoRoutes, demoStops } from "../demo/fixtures";
import { Bus, Skyline } from "./art";
import { Go, Site } from "./Site";
gsap.registerPlugin(useGSAP, ScrollTrigger);

// Tall enough to ride, and no request for less motion. site.css uses the same query.
const RIDE = "(min-height: 600px) and (prefers-reduced-motion: no-preference)";

function Tickets() {
  const plans = useMemo(
    () =>
      planJourneys(demoStops, demoRoutes, {
        origin: demoOrigin, destination: demoDestination, budgetPkr: 200,
        maxMinutes: 60, preference: "cheapest", maxWalkMeters: 200,
      }).slice(0, 2),
    [],
  );
  return (
    <ul className="tickets">
      {plans.map((p) => (
        <li key={p.farePkr}>
          <b>Rs {p.farePkr}</b>
          <span>{p.minutes} min</span>
          <span>{p.transfers === 0 ? "No change" : p.transfers === 1 ? "1 change" : `${p.transfers} changes`}</span>
        </li>
      ))}
    </ul>
  );
}
const stops: { title: string; text: string; extra?: React.ReactNode }[] = [
  { title: "Say where you're going", text: "Speak or type a place or landmark. You check the words before HopLane searches." },
  { title: "Set your budget and time", text: "Tell it how many rupees and minutes you have, and whether cheap or fast matters more." },
  { title: "Compare the buses", text: "See fare, time and changes side by side. These two come from our sample routes.", extra: <Tickets /> },
  { title: "Tap “I'm waiting”", text: "Walk to the stop and tap once. The driver of the next matching bus hears that someone is there." },
  { title: "Get on, and change if you need to", text: "Confirm the bus you boarded. HopLane then tells you where to get off and what to catch next." },
  { title: "Arrive", text: "The trip closes, sharing stops, and you earn points. Points have no cash value yet." },
];

export default function Landing() {
  const router = useRouter();
  const scroller = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState("");
  const board = place.trim() || "Kahan jana hai?";
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        // The bus pulls in once, then waits for you.
        gsap
          .timeline()
          .from(".hero .bus", { xPercent: -115, duration: 1.7, ease: "power3.out" })
          .from(".hero .wheel", { rotation: -900, duration: 1.7, ease: "power3.out", transformOrigin: "50% 50%" }, 0)
          .to(".hero .bus", { rotation: 0.7, duration: 0.16, yoyo: true, repeat: 1, transformOrigin: "85% 100%" }, 1.35);
        gsap.from(".count", {
          textContent: 0, snap: { textContent: 1 }, duration: 1.2, ease: "none",
          scrollTrigger: { trigger: ".count", scroller: scroller.current, start: "top 75%" },
        });
      });
      media.add(RIDE, () => {
        const world = root.current!.querySelector<HTMLElement>(".world")!;
        const distance = () => world.scrollWidth - world.clientWidth;
        gsap
          .timeline({
            defaults: { ease: "none" },
            scrollTrigger: { trigger: ".ride", scroller: scroller.current, start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true },
          })
          .to(world, { x: () => -distance() }, 0)
          .to(".ride .skyline", { xPercent: -32 }, 0)
          .to(".ride .wheel", { rotation: () => distance() / 0.9, transformOrigin: "50% 50%" }, 0);
      });
    },
    { scope: root },
  );
  // Sizes measured while another screen covered this one are wrong.
  useFocusEffect(useCallback(() => { ScrollTrigger.refresh(); }, []));

  return (
    <Site page="/" scroller={scroller}>
      <div ref={root}>
        <section className="hero">
          <Skyline />
          <div className="hero-in">
            <h1>Tell us where. We'll tell you which bus.</h1>
            <p>HopLane plans Karachi bus trips by fare and time, then guides you from stop to stop.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const to = place.trim();
                router.push(to ? { pathname: "/plan", params: { to } } : "/plan");
              }}
            >
              <label htmlFor="place">Where are you going?</label>
              <div className="ask">
                <input id="place" value={place} maxLength={120} autoComplete="off" placeholder="Landhi, Saddar, a landmark" onChange={(e) => setPlace(e.target.value)} />
                <button type="submit">Find my bus</button>
              </div>
              <small>You'll see sample routes for now. Checked Karachi routes come next.</small>
            </form>
          </div>
          <div className="road"><Bus board={board} /></div>
        </section>

        <section className="ride" aria-labelledby="ride-title" style={{ "--stops": stops.length } as React.CSSProperties}>
          <div className="ride-view">
            <h2 id="ride-title">One trip, start to finish</h2>
            <Skyline />
            <ol className="world">
              {stops.map((stop) => (
                <li key={stop.title}>
                  <div className="sign">
                    <h3>{stop.title}</h3>
                    <p>{stop.text}</p>
                    {stop.extra}
                  </div>
                </li>
              ))}
            </ol>
            <div className="road" aria-hidden="true"><Bus board={place.trim() || "HopLane"} /></div>
          </div>
        </section>

        <section className="driver">
          <div className="panel" role="img" aria-label="Driver screen: 3 passengers waiting at the next stop">
            <span>Next stop</span>
            <strong className="count">3</strong>
            <span>passengers waiting</span>
          </div>
          <div>
            <h2>The driver hears a number, never your name</h2>
            <p>When you tap “I'm waiting”, the drivers of matching buses get a spoken count for the stop ahead. They don't see who you are, where you came from or where you're going.</p>
            <p>Once you board, your signal disappears from every other bus.</p>
            <Go to="/for-drivers" className="more">See how it works for drivers</Go>
          </div>
        </section>

        <section className="also">
          <div>
            <h2>Family can follow along</h2>
            <p>Send a private link that lasts 5 to 120 minutes. You choose whether it shows only your progress or your location too, and you can switch it off any time.</p>
          </div>
          <div>
            <h2>It works when the signal drops</h2>
            <p>Routes you've downloaded stay on your phone. If the bus position is old, HopLane says so instead of pretending it's live.</p>
          </div>
          <div>
            <h2>Chingchi and shared rickshaw too</h2>
            <p>Get the stops, changes, walking and estimated fare for shared rides. There's no booking or tracking for these, only directions.</p>
          </div>
        </section>

        <section className="end">
          <h2>Try a trip now</h2>
          <p>The sample trip needs no account. You can wait at a stop, board, change buses and arrive, all from your chair.</p>
          <Go to="/plan" className="cta">Open the planner</Go>
        </section>
      </div>
    </Site>
  );
}
