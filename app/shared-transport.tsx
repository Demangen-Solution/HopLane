import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../src/ui/text";
import Page from "../src/ui/Page";
import { ui } from "../src/ui/styles";
import { color } from "../src/ui/theme";
import { useRouter } from "expo-router";
import { supabase } from "../src/auth/client";
import { parseVerifiedJourneys } from "../src/sharedTransport/verified";
import { createSharedCache } from "../src/sharedTransport/offline";
import { offlineStorage } from "../src/offline/storage";
import { nextSharedStep, sharedModeName, sharedTotals } from "../src/sharedTransport/catalogue";
import type { SharedJourney, SharedPreference } from "../src/sharedTransport/catalogue";
import { unofficialRoutes } from "../src/routes/karachi";
import { findStops } from "../src/voice/stopSearch";
const chingchiRoutes=unofficialRoutes.filter(route=>route.mode==="chingchi");
const chingchiPlaces=[...new Set(chingchiRoutes.flatMap(route=>route.stops))].map(name=>({name}));
const firstRows=8;
const sharedCache=createSharedCache(offlineStorage);

export default function SharedTransport() {
  const router = useRouter();
  const [origin,setOrigin] = useState("");
  const [destination,setDestination] = useState("");
  const [place,setPlace] = useState("");
  const [all,setAll] = useState(false);
  const [open,setOpen] = useState<string|null>(null);
  const found=useMemo(()=>{
    if(!place.trim()) return chingchiRoutes;
    const names=new Set(findStops(chingchiPlaces,place).map(stop=>stop.name));
    return chingchiRoutes.filter(route=>route.stops.some(stop=>names.has(stop)));
  },[place]);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [mode,setMode] = useState<SharedPreference>("all");
  const [results,setResults] = useState<SharedJourney[] | null>(null);
  const [active,setActive] = useState<SharedJourney | null>(null);
  const [step,setStep] = useState(0);
  const resetResults = () => { setResults(null); setActive(null); setStep(0); setNotice(""); };
  const chosen = active?.legs[step];
  useEffect(() => {
    if (!results?.length) return;
    const check = () => {
      const fresh = results.filter(route => route.expiresAt && Date.parse(route.expiresAt) > Date.now());
      if (fresh.length !== results.length) {
        setResults(fresh);
        if (active && !fresh.some(route => route.id === active.id)) { setActive(null); setStep(0); }
        setNotice("A verified route expired. Search again before using its guidance.");
      }
    };
    const timer = setInterval(check,1000);
    return () => clearInterval(timer);
  },[results,active]);
  async function findRoutes() {
    setActive(null); setStep(0); setNotice("");
    if (!supabase) { setResults([]); setNotice("Verified catalogue is not configured."); return; }
    setBusy(true);
    const cachedFallback=async()=>{
      const cached=await sharedCache.read(origin,destination,mode);
      setResults(cached);
      setNotice(cached.length?"Offline cached verified guidance • last download, check local conditions.":"Verified static catalogue unavailable. No directions generated.");
    };
    try {
      const {data,error} = await supabase.rpc("find_shared_guidance",{p_origin:origin,p_destination:destination,p_mode:mode});
      if (error) { await cachedFallback(); return; }
      const verified=parseVerifiedJourneys(data,origin,destination,mode);
      setResults(verified);
      await sharedCache.save(verified,Date.now(),{origin,destination,mode}).catch(()=>{});
    } catch { await cachedFallback(); }
    finally { setBusy(false); }
  }
  return (
    <Page header={<>
      <Pressable accessibilityRole="button" onPress={() => router.replace("/plan")} style={s.back}><Text style={s.backLabel}>‹ Home</Text></Pressable>
      <Text accessibilityRole="header" style={ui.heading}>Shared transport</Text>
      <Text style={s.subtitle}>Chingchi & shared auto-rickshaw</Text>
    </>}>
      <View style={ui.panel}>
        <Text accessibilityRole="header" style={ui.title}>{chingchiRoutes.length} chingchi routes</Text>
        <Text style={s.warningText}>Unconfirmed. These come from riders' lists, so ask the driver before you sit.</Text>
        <TextInput accessibilityLabel="Find a chingchi stop" value={place} placeholder="Type a stop or area, like Surjani" onChangeText={t=>{setPlace(t);setAll(false);setOpen(null);}} style={ui.input}/>
        {found.length===0&&<Text style={ui.note}>No listed chingchi route passes a place that sounds like this.</Text>}
        {(all?found:found.slice(0,firstRows)).map(route=><Pressable key={route.id} accessibilityRole="button" aria-expanded={open===route.id} onPress={()=>setOpen(now=>now===route.id?null:route.id)} style={[ui.choice,open===route.id&&ui.chosen]}>
          <Text style={ui.title}>{route.code}</Text>
          <Text>{route.stops[0]} to {route.stops[route.stops.length-1]}, {route.stops.length} stops</Text>
          {open===route.id&&<>
            {!!route.note&&<Text style={s.warningText}>{route.note}</Text>}
            {route.stops.map((stop,i)=><Text key={i} style={ui.note}>{stop}</Text>)}
          </>}
        </Pressable>)}
        {!all&&found.length>firstRows&&<Pressable accessibilityRole="button" onPress={()=>setAll(true)} style={s.chip}><Text style={s.buttonLabel}>Show all {found.length}</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={()=>router.push("/plan")}><Text style={ui.link}>Plan a trip with buses and chingchi</Text></Pressable>
      </View>
      <Text accessibilityRole="header" style={ui.title}>Checked guidance</Text>
      <Text style={ui.note}>Plan your journey with stops, walking and transfers. There is no booking, Smart Stop request, driver contact, or vehicle tracking for these modes.</Text>
      <View style={ui.panel}>
        <Text style={ui.title}>Origin</Text>
        <TextInput accessibilityLabel="Shared transport origin" value={origin} editable={!busy} placeholder="Enter starting landmark" onChangeText={t=>{setOrigin(t);resetResults();}} style={ui.input}/>
        <Text style={ui.title}>Destination</Text>
        <TextInput accessibilityLabel="Shared transport destination" value={destination} editable={!busy} placeholder="Enter exact destination" onChangeText={t=>{setDestination(t);resetResults();}} style={ui.input}/>
        <View style={ui.row}>
          {(["all","chingchi","shared-rickshaw"] as const).map(item=>
            <Pressable key={item} disabled={busy} accessibilityRole="button" aria-selected={mode===item} onPress={()=>{setMode(item);resetResults();}} style={[s.chip,mode===item&&s.chipActive]}>
              <Text style={mode===item?s.chipActiveLabel:s.buttonLabel}>{item==="all"?"Any shared mode":sharedModeName(item)}</Text>
            </Pressable>
          )}
        </View>
        <Pressable accessibilityRole="button" disabled={busy||!origin.trim()||!destination.trim()} style={[ui.button,(!origin.trim()||!destination.trim())&&ui.disabled]} onPress={()=>void findRoutes()}>
          <Text style={ui.buttonText}>{busy?"Searching…":"Confirm places & find verified routes"}</Text>
        </Pressable>
      </View>
      {notice!==""&&<Text style={ui.note}>{notice}</Text>}
      {results?.length===0&&<View style={ui.panel}><Text style={ui.title}>No current verified route found</Text><Text style={ui.note}>No verified route is available. We will not invent directions to another destination.</Text></View>}
      {!active&&results?.map(result=>{
        const total=sharedTotals(result);
        return <View key={result.id} style={ui.panel}>
          <Text style={ui.title}>{result.legs.filter(x=>x.kind==="ride").map(x=>x.kind==="ride"?sharedModeName(x.mode):"").join(" → ")}</Text>
          <Text style={ui.note}>Verified static guidance • not live</Text>
{result.sourceUrl&&<Text selectable style={ui.note}>Source: {result.sourceUrl} · reviewed {result.verifiedAt?.slice(0,10)} · expires {result.expiresAt?.slice(0,10)}</Text>}
          <Text style={ui.figure}>PKR {total.farePkr} · {total.minutes} min</Text>
          <Text style={ui.note}>{total.transfers} transfer · {total.walkMetres} m walking · estimated fare/time; confirm locally</Text>
          {result.legs.map((leg,i)=><View key={i} style={s.leg}>
            <Text style={ui.title}>{leg.kind==="walk"?"Walk":sharedModeName(leg.mode)} · {leg.minutes} min</Text>
            <Text style={ui.note}>{leg.from} → {leg.to}</Text>
            <Text style={ui.note}>{leg.kind==="walk"?leg.metres+" m estimated": "Estimated PKR "+leg.farePkr+" · "+leg.stops.join(", ")}</Text>
{leg.kind==="ride"&&leg.sourceUrl&&<Text selectable style={ui.note}>Ride source: {leg.sourceUrl}</Text>}
          </View>)}
          <Pressable accessibilityRole="button" style={ui.button} onPress={()=>{if(!result.expiresAt||Date.parse(result.expiresAt)<=Date.now()) {resetResults();setNotice("This route expired. Search again.");return;} setActive(result);setStep(0);}}><Text style={ui.buttonText}>Start guidance</Text></Pressable>
        </View>;
      })}
      {active&&<View style={ui.panel}>
        <Text accessibilityRole="header" style={ui.title}>{chosen?"Guidance: step "+(step+1)+" of "+active.legs.length:"Guidance completed"}</Text>
        {chosen ? <>
          <Text style={ui.figure}>{chosen.kind==="walk"?"Walk":sharedModeName(chosen.mode)}</Text>
          <Text style={ui.note}>{chosen.from} → {chosen.to}</Text>
          <Text style={ui.note}>{chosen.minutes} min estimated · {chosen.kind==="walk"?chosen.metres+" m estimated":"estimated fare PKR "+chosen.farePkr}</Text>
          <Text style={ui.note}>Manual progress only. No GPS, booking, or waiting signal is sent.</Text>
          <Pressable accessibilityRole="button" style={ui.button} onPress={()=>setStep(current=>nextSharedStep(current,active))}><Text style={ui.buttonText}>Mark step complete</Text></Pressable>
        </>:<Text style={ui.note}>All steps marked complete. No travel or rewards have been recorded.</Text>}
        <Pressable accessibilityRole="button" style={s.chip} onPress={()=>{setActive(null);setStep(0);}}><Text style={s.buttonLabel}>{chosen?"Cancel guidance":"Back to routes"}</Text></Pressable>
      </View>}
    </Page>
  );
}

const s=StyleSheet.create({
  back:{alignSelf:"flex-start",paddingVertical:6},backLabel:{fontWeight:"700"},subtitle:{fontSize:17,lineHeight:24},
  warningText:{color:"#5A3F00",fontWeight:"700"},
  chip:{minHeight:44,justifyContent:"center",borderWidth:1.5,borderColor:color.green,borderRadius:10,paddingHorizontal:14,alignItems:"center",backgroundColor:color.white},
  chipActive:{backgroundColor:color.green},chipActiveLabel:{color:color.white,fontWeight:"700"},buttonLabel:{color:color.green,fontWeight:"700"},
  leg:{borderLeftWidth:4,borderColor:color.green,paddingLeft:14,gap:2}
});
