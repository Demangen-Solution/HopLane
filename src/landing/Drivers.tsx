import React from "react";
import { Go, Site } from "./Site";
export default function Drivers() {
  return (
    <Site page="/for-drivers">
      <section className="lead">
        <h1>Know who's waiting before you reach the stop</h1>
        <p>HopLane counts the passengers waiting for your route and reads the number out loud, so your eyes stay on the road.</p>
      </section>
      <section className="prose">
        <h2>Getting started</h2>
        <ol className="steps">
          <li><h3>Create an account</h3><p>Drivers and passengers sign up the same way.</p></li>
          <li><h3>Get verified</h3><p>An administrator checks who you are and links you to your bus and route.</p></li>
          <li><h3>Start your shift</h3><p>Choose your bus, agree to share its location, and start. This needs the Android app, because a browser can't track in the background.</p></li>
          <li><h3>Drive</h3><p>The app speaks the count for the stop ahead. You never need to touch the screen while moving.</p></li>
        </ol>
        <h2>What HopLane shares</h2>
        <p>Passengers on your route see your bus and how fresh its position is. Tracking runs only during your shift, with a notification you can always see, and stops when you end it.</p>
        <p>You see how many people are waiting. You don't see their names, numbers or trips.</p>
        <div className="actions">
          <Go to="/account" className="cta">Create an account</Go>
          <Go to="/plan" className="more">Try the sample trip first</Go>
        </div>
      </section>
    </Site>
  );
}
