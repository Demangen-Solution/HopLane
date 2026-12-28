import React, { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { karachiRoutes, officialRoutes, unofficialRoutes } from "../routes/karachi";
import { fareText, planTrips } from "../routes/planTrips";
import { Bus, Skyline } from "./art";
import { Go, Site } from "./Site";
gsap.registerPlugin(useGSAP, ScrollTrigger);

// Tall enough to ride, and no request for less motion. site.css uses the same query.
const RIDE = "(min-height: 600px) and (prefers-reduced-motion: no-preference)";

const example = planTrips(karachiRoutes, "Tower", "Bahria Town")[0];
function Ticket() {
  return (
    <ul className="tickets">
      {example.rides.map((ride) => (
        <li key={ride.id}>
          <b>{ride.code}</b>
          <span>{ride.from} to {ride.to}</span>
          <span>{fareText(ride.fare)}</span>
        </li>
      ))}
    </ul>
  );
}
const chingchi = unofficialRoutes.filter((route) => route.mode === "chingchi").length;
const stops: { title: string; text: string; extra?: React.ReactNode }[] = [
  { title: "Say where you're going", text: "Speak or type a place or landmark. You check the words before HopLane searches." },
  { title: "Set your budget", text: "Tell it how many rupees you have, and whether you want fewer changes, fewer stops or the lowest fare." },
  { title: "Compare the buses", text: `See the buses, changes and fare range together. This is Tower to Bahria Town, changing at ${example.rides[0].to}.`, extra: <Ticket /> },
  { title: "Get on the right bus", text: "HopLane names the bus and the end of the line it's heading for, so you know what to ask the conductor." },
  { title: "Change where it says", text: "Tap when you get off. Your next bus and its stops come up, one ride at a time." },
  { title: "Arrive", text: "Tap once more and the trip is done. HopLane doesn't track you on the way." },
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
            <p>HopLane finds Karachi buses by fare and changes, then guides you from stop to stop.</p>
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
              <small>{officialRoutes.length} operator-listed routes, plus {unofficialRoutes.length} unconfirmed bus and chingchi routes from riders' lists.</small>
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
            <p>On live routes you can tap “I'm waiting”, and the drivers of matching buses get a spoken count for the stop ahead. They don't see who you are, where you came from or where you're going.</p>
            <p>Live routes open as verified drivers join. The listed routes have no tracking yet.</p>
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
            <p>The route list stays on your phone after your first visit, so you can plan a trip with no internet.</p>
          </div>
          <div>
            <h2>Chingchi too</h2>
            <p>{chingchi} chingchi routes are in the list. They come from riders, not an operator, so ask the driver before you get on.</p>
          </div>
        </section>

        <section className="also two">
          <div>
            <h2>Know when it comes</h2>
            <p>Tap when you're waiting and when you get on. The next rider sees how long people wait, and about when a bus that someone boarded up the line will reach them.</p>
          </div>
          <div>
            <h2>Ride, earn coins</h2>
            <p>Finished trips earn coins for HopLane shirts, caps and mugs. The shop shows what each one costs and what's in stock.</p>
          </div>
        </section>

        <section className="end">
          <h2>Try a trip now</h2>
          <p>Pick two stops, areas or places and see which buses join them. The account is free.</p>
          <Go to="/plan" className="cta">Open the planner</Go>
        </section>
      </div>
    </Site>
  );
}
