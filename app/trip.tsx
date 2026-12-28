import React from "react";
import { Link } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color, font } from "../src/ui/theme";
import { fareText } from "../src/routes/planTrips";
import { getOff } from "../src/routes/trip";
import BusTimesNote from "../src/routes/BusTimesNote";
import { beginWait, boardNow, cancelTrip, setTrip, useTrip } from "../src/routes/tripStore";
import Points from "../src/rewards/Points";
import ReportRoute from "../src/beta/ReportRoute";
import { useAuth } from "../src/auth/AuthProvider";
import ShareTrip from "../src/family/ShareTrip";
import { stopListedShare } from "../src/family/api";
export default function TripScreen() {
  const trip = useTrip();
  const { member } = useAuth();
  if (!trip)
    return (
      <View style={s.empty}>
        <Text style={ui.title}>No selected journey</Text>
        <Text style={ui.note}>Plan a trip first, then follow it here.</Text>
        <Link href="/plan" style={ui.link}>Return to planner</Link>
      </View>
    );
  const { rides, fare } = trip.plan;
  const ride = rides[trip.ride];
  const last = trip.ride === rides.length - 1;
  const steps = rides.flatMap((r, i) => [
    { label: `Get on ${r.code} at ${r.from}`, done: i < trip.ride || (i === trip.ride && trip.aboard) || trip.status === "arrived" },
    { label: `Get off at ${r.to}`, done: i < trip.ride || trip.status === "arrived" },
  ]);
  const now = trip.status === "active" ? steps.findIndex((step) => !step.done) : -1;
  return (
    <Page
      header={
        <>
          <Link href="/plan" replace style={s.back}>‹ Plan a journey</Link>
          <Text accessibilityRole="header" style={ui.heading}>Your journey</Text>
          <Text>{rides[0].from} to {rides[rides.length - 1].to}</Text>
        </>
      }
    >
      {trip.status === "active" && (
        <View style={ui.panel}>
          <Text style={ui.note}>{trip.aboard ? "On board" : "Next bus"}</Text>
          <Text style={ui.heading}>{ride.code}</Text>
          <Text style={ui.title}>{ride.kind} towards {ride.towards}</Text>
          <Text>
            {trip.aboard
              ? `Get off at ${ride.to}. That is ${ride.stops.length - 1} ${ride.stops.length === 2 ? "stop" : "stops"} after ${ride.from}.`
              : `Wait at ${ride.from}. Ask the conductor whether it goes to ${ride.to}.`}
          </Text>
          {(!ride.official || ride.note) && (
            <Text style={s.unconfirmed}>
              {[!ride.official && "Unconfirmed route.", ride.note].filter(Boolean).join(" ")}
            </Text>
          )}
          {!trip.aboard && member && <BusTimesNote ride={ride} />}
          {!trip.aboard && member && (trip.wait ? (
            <Text>Waiting since {new Date(trip.wait.since).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}. Tap below when you get on.</Text>
          ) : (
            <Pressable accessibilityRole="button" onPress={beginWait} style={[ui.button, ui.secondary]}>
              <Text style={ui.secondaryText}>I'm at {ride.from}, waiting</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => (trip.aboard ? setTrip(getOff(trip)) : boardNow())} style={ui.button}>
            <Text style={ui.buttonText}>
              {!trip.aboard ? `I'm on ${ride.code}` : last ? "I've arrived" : `I got off at ${ride.to}`}
            </Text>
          </Pressable>
          <Text style={ui.note}>You move this trip along yourself. HopLane isn't tracking you. Your taps tell other riders when a bus was here, without your name.</Text>
        </View>
      )}
      {trip.status === "arrived" && (
        <View style={ui.panel}>
          <Text style={ui.heading}>You arrived ✓</Text>
          {trip.pointsId ? (
            <Points tripId={trip.pointsId} />
          ) : (
            <Text style={ui.note}>This trip wasn't registered online when it started, so it earns no coins.</Text>
          )}
          <Link href="/plan" replace style={ui.link}>Plan another trip</Link>
        </View>
      )}
      {trip.status === "cancelled" && (
        <View style={ui.panel}>
          <Text style={ui.title}>Journey cancelled.</Text>
          <Link href="/plan" replace style={ui.link}>Plan another trip</Link>
        </View>
      )}
      <View style={ui.panel}>
        <Text style={ui.title}>All steps, {fareText(fare)}</Text>
        <View>
          {steps.map((step, i) => (
            <View key={step.label} style={s.step}>
              <View style={s.rail}>
                <View style={[s.dot, step.done && s.dotDone, i === now && s.dotNow]} />
                {i < steps.length - 1 && <View style={[s.line, step.done && s.lineDone]} />}
              </View>
              <View style={s.stepText}>
                <Text style={step.done || i === now ? ui.title : s.later}>{step.label}</Text>
                <Text style={ui.note}>{step.done ? "Done" : i === now ? "Now" : "Later"}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={ui.panel}>
        <Text style={ui.title}>Stops on {ride.code}</Text>
        {ride.stops.map((stop, i) => (
          <Text key={i} style={i === 0 || i === ride.stops.length - 1 ? ui.title : undefined}>{stop}</Text>
        ))}
        {member && <ReportRoute key={`${ride.id} ${ride.from} ${ride.to}`} code={ride.code} from={ride.from} to={ride.to} />}
      </View>
      {trip.status === "active" && (
        <ShareTrip key={trip.pointsId} tripId={trip.pointsId} done={steps.filter((step) => step.done).length} total={steps.length} />
      )}
      {trip.status === "active" && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            // If this can't reach the server, the link still ends at its own expiry.
            if (trip.pointsId) void stopListedShare(trip.pointsId, new AbortController().signal).catch(() => {});
            cancelTrip();
          }}
          style={[ui.button, ui.secondary]}>
          <Text style={ui.secondaryText}>Cancel journey</Text>
        </Pressable>
      )}
    </Page>
  );
}
const s = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, padding: 24, backgroundColor: color.sheet },
  back: { color: color.ink, fontFamily: font.bold, fontSize: 15, paddingVertical: 6 },
  unconfirmed: { fontSize: 14, lineHeight: 21, color: "#5A3F00", fontWeight: "700" },
  step: { flexDirection: "row", gap: 14 },
  rail: { width: 20, alignItems: "center" },
  dot: { width: 20, height: 20, borderRadius: 10, marginTop: 2, borderWidth: 4, borderColor: color.line, backgroundColor: color.white },
  dotDone: { borderColor: color.green, backgroundColor: color.green },
  dotNow: { borderColor: color.ink, backgroundColor: color.yellow },
  line: { flex: 1, width: 4, backgroundColor: color.line },
  lineDone: { backgroundColor: color.green },
  stepText: { flex: 1, paddingBottom: 14 },
  later: { fontSize: 17, lineHeight: 24, color: color.muted },
});
