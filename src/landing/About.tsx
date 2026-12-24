import React from "react";
import { Go, Site } from "./Site";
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
          <li>The full trip on sample routes: search, compare, wait, board, change and arrive</li>
          <li>Destination by typing, or by voice where your browser or phone supports it</li>
          <li>Accounts, private family links, and separate screens for drivers and administrators</li>
          <li>Reopening the app without internet after your first visit</li>
        </ul>
        <h2>What doesn't yet</h2>
        <ul>
          <li>Real Karachi routes. A route goes live only when its stops and fares have a checked source</li>
          <li>Bike and car rides</li>
          <li>Spending your points</li>
        </ul>
        <h2>Why we won't guess</h2>
        <p>A wrong bus costs you a fare and an hour. If HopLane has no checked route for your trip, it tells you so. If a bus position is old, it's marked as old.</p>
        <h2>Your location</h2>
        <p>As a passenger, your location is used while your trip is open, to confirm that you've reached a stop. Other passengers and drivers never see it. Family see it only if you make a link that includes it.</p>
        <p>You can delete your account and everything in it from the Account screen.</p>
        <div className="actions"><Go to="/plan" className="cta">Open the planner</Go></div>
      </section>
    </Site>
  );
}
