import React from "react";
import { Go, Site } from "./Site";
import { officialRoutes, unofficialRoutes } from "../routes/karachi";
export default function About() {
  return (
    <Site page="/about">
      <section className="lead">
        <h1>Karachi runs on buses. Finding the right one shouldn't take luck.</h1>
        <p>Most people learn bus routes by asking someone at the stop. HopLane is being built so you can ask your phone instead, out loud and in your own words.</p>
      </section>
      <section className="prose">
        <h2>What works today</h2>
        <ul>
          <li>{officialRoutes.length} routes listed by the operators: Peoples Bus, Green Line and Orange Line</li>
          <li>{unofficialRoutes.length} local bus and chingchi routes from riders' lists, each marked unconfirmed</li>
          <li>Destination by typing, or by voice where your browser or phone supports it</li>
          <li>When a bus may come, worked out from other riders' taps once enough people use a route</li>
          <li>Coins for finished trips, and a shop to spend them in as items come into stock</li>
          <li>Accounts, private family links, and separate screens for drivers and administrators</li>
          <li>Reopening the app without internet after your first visit</li>
        </ul>
        <h2>What doesn't yet</h2>
        <ul>
          <li>Timetables and exact boarding points. Operators don't publish them</li>
          <li>Live tracking on the listed routes. It starts when verified drivers join</li>
          <li>Bike and car rides</li>
        </ul>
        <h2>Why we won't guess</h2>
        <p>A wrong bus costs you a fare and an hour. If HopLane knows a route only from riders' lists, it says unconfirmed. If no listed route joins your stops, it tells you so.</p>
        <h2>Your location</h2>
        <p>As a passenger, your location is used only on live routes while your trip is open, to confirm that you've reached a stop. Other passengers and drivers never see it. Family see it only if you make a link that includes it.</p>
        <p>You can delete your account and everything in it from the Account screen.</p>
        <div className="actions"><Go to="/plan" className="cta">Open the planner</Go></div>
      </section>
    </Site>
  );
}
