import React, { useEffect, useState } from "react";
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
import { findSharedJourneys, nextSharedStep, sharedModeName, sharedTotals } from "../src/sharedTransport/catalogue";
import type { SharedJourney, SharedPreference } from "../src/sharedTransport/catalogue";
const sharedCache=createSharedCache(offlineStorage);

export default function SharedTransport() {
  const router = useRouter();
  const [origin,setOrigin] = useState("");
  const [destination,setDestination] = useState("");
  const [isDemo,setIsDemo] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [mode,setMode] = useState<SharedPreference>("all");
  const [results,setResults] = useState<SharedJourney[] | null>(null);
  const [active,setActive] = useState<SharedJourney | null>(null);
  const [step,setStep] = useState(0);
  const resetResults = () => { setResults(null); setActive(null); setStep(0); setNotice(""); };
  const chosen = active?.legs[step];
  useEffect(() => {
    if (isDemo || !results?.length) return;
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
  },[results,active,isDemo]);
  async function findRoutes() {
    setActive(null); setStep(0); setNotice("");
    if (isDemo) { setResults(findSharedJourneys(origin,destination,mode)); return; }
    if (!supabase) { setResults([]); setNotice("Verified catalogue is not configured. You can try the separate demo."); return; }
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
      <View style={ui.row}>
{([false,true] as const).map(demo=><Pressable key={String(demo)} disabled={busy} accessibilityRole="button" accessibilityState={{selected:isDemo===demo}} onPress={()=>{setIsDemo(demo);resetResults();}} style={[s.chip,isDemo===demo&&s.chipActive]}><Text style={isDemo===demo?s.chipActiveLabel:s.buttonLabel}>{demo?"Synthetic demo":"Verified routes"}</Text></Pressable>)}
</View>
{isDemo&&<View style={s.warning}>
        <Text style={s.warningText}>DEMO ONLY · Unverified sample journey</Text>
        <Text style={ui.note}>Stops, fares, travel times and vehicle services are fictional estimates. Do not use this demo for real travel.</Text>
      </View>}
      <Text style={ui.note}>Plan your journey with stops, walking and transfers. There is no booking, Smart Stop request, driver contact, or vehicle tracking for these modes.</Text>
      <View style={ui.panel}>
        <Text style={ui.title}>Origin</Text>
        <TextInput accessibilityLabel="Shared transport origin" value={origin} editable={!busy} placeholder="Enter starting landmark" onChangeText={t=>{setOrigin(t);resetResults();}} style={ui.input}/>
        <Text style={ui.title}>Destination</Text>
        <TextInput accessibilityLabel="Shared transport destination" value={destination} editable={!busy} placeholder="Enter exact destination" onChangeText={t=>{setDestination(t);resetResults();}} style={ui.input}/>
        {isDemo&&<Pressable disabled={busy} accessibilityRole="button" onPress={()=>{setOrigin("Lyari Machi Market");setDestination("Lasbela");resetResults();}}><Text style={ui.link}>Try sample: Lyari Machi Market → Lasbela</Text></Pressable>}
        <View style={ui.row}>
          {(["all","chingchi","shared-rickshaw"] as const).map(item=>
            <Pressable key={item} disabled={busy} accessibilityRole="button" accessibilityState={{selected:mode===item}} onPress={()=>{setMode(item);resetResults();}} style={[s.chip,mode===item&&s.chipActive]}>
              <Text style={mode===item?s.chipActiveLabel:s.buttonLabel}>{item==="all"?"Any shared mode":sharedModeName(item)}</Text>
            </Pressable>
          )}
        </View>
        <Pressable accessibilityRole="button" disabled={busy||!origin.trim()||!destination.trim()} style={[ui.button,(!origin.trim()||!destination.trim())&&ui.disabled]} onPress={()=>void findRoutes()}>
          <Text style={ui.buttonText}>{busy?"Searching…":isDemo?"Confirm places & find sample routes":"Confirm places & find verified routes"}</Text>
        </Pressable>
      </View>
      {notice!==""&&<Text style={ui.note}>{notice}</Text>}
      {results?.length===0&&<View style={ui.panel}><Text style={ui.title}>{isDemo?"No sample route found":"No current verified route found"}</Text><Text style={ui.note}>No verified route is available. We will not invent directions to another destination.</Text></View>}
      {!active&&results?.map(result=>{
        const total=sharedTotals(result);
        return <View key={result.id} style={ui.panel}>
          <Text style={ui.title}>{result.legs.filter(x=>x.kind==="ride").map(x=>x.kind==="ride"?sharedModeName(x.mode):"").join(" → ")}</Text>
          <Text style={ui.note}>{result.source==="synthetic-demo"?"Example via Ranchore Line":"Verified static guidance • not live"}</Text>
{result.sourceUrl&&<Text selectable style={ui.note}>Source: {result.sourceUrl} · reviewed {result.verifiedAt?.slice(0,10)} · expires {result.expiresAt?.slice(0,10)}</Text>}
          <Text style={ui.figure}>PKR {total.farePkr} · {total.minutes} min</Text>
          <Text style={ui.note}>{total.transfers} transfer · {total.walkMetres} m walking · {isDemo?"simulated fare/time":"estimated fare/time; confirm locally"}</Text>
          {result.legs.map((leg,i)=><View key={i} style={s.leg}>
            <Text style={ui.title}>{leg.kind==="walk"?"Walk":sharedModeName(leg.mode)} · {leg.minutes} min</Text>
            <Text style={ui.note}>{leg.from} → {leg.to}</Text>
            <Text style={ui.note}>{leg.kind==="walk"?leg.metres+" m estimated": (isDemo?"Sample PKR ":"Estimated PKR ")+leg.farePkr+" · "+leg.stops.join(", ")}</Text>
{leg.kind==="ride"&&leg.sourceUrl&&<Text selectable style={ui.note}>Ride source: {leg.sourceUrl}</Text>}
          </View>)}
          <Pressable accessibilityRole="button" style={ui.button} onPress={()=>{if(!isDemo&&(!result.expiresAt||Date.parse(result.expiresAt)<=Date.now())) {resetResults();setNotice("This route expired. Search again.");return;} setActive(result);setStep(0);}}><Text style={ui.buttonText}>{isDemo?"Start sample journey":"Start guidance"}</Text></Pressable>
        </View>;
      })}
      {active&&<View style={ui.panel}>
        <Text accessibilityRole="header" style={ui.title}>{chosen?(isDemo?"Sample journey: step ":"Guidance: step ")+(step+1)+" of "+active.legs.length:isDemo?"Sample journey completed":"Guidance completed"}</Text>
        {chosen ? <>
          <Text style={ui.figure}>{chosen.kind==="walk"?"Walk":sharedModeName(chosen.mode)}</Text>
          <Text style={ui.note}>{chosen.from} → {chosen.to}</Text>
          <Text style={ui.note}>{chosen.minutes} min estimated · {chosen.kind==="walk"?chosen.metres+" m estimated":(isDemo?"sample fare PKR ":"estimated fare PKR ")+chosen.farePkr}</Text>
          <Text style={ui.note}>Manual progress only. No GPS, booking, or waiting signal is sent.</Text>
          <Pressable accessibilityRole="button" style={ui.button} onPress={()=>setStep(current=>nextSharedStep(current,active))}><Text style={ui.buttonText}>{isDemo?"Mark sample step complete":"Mark step complete"}</Text></Pressable>
        </>:<Text style={ui.note}>All steps marked complete. No travel or rewards have been recorded.</Text>}
        <Pressable accessibilityRole="button" style={s.chip} onPress={()=>{setActive(null);setStep(0);}}><Text style={s.buttonLabel}>{chosen?"Cancel guidance":"Back to routes"}</Text></Pressable>
      </View>}
    </Page>
  );
}

const s=StyleSheet.create({
  back:{alignSelf:"flex-start",paddingVertical:6},backLabel:{fontWeight:"700"},subtitle:{fontSize:17,lineHeight:24},
  warning:{padding:14,gap:4,borderRadius:10,backgroundColor:color.yellowTint},warningText:{color:"#5A3F00",fontWeight:"700"},
  chip:{minHeight:44,justifyContent:"center",borderWidth:1.5,borderColor:color.green,borderRadius:10,paddingHorizontal:14,alignItems:"center",backgroundColor:color.white},
  chipActive:{backgroundColor:color.green},chipActiveLabel:{color:color.white,fontWeight:"700"},buttonLabel:{color:color.green,fontWeight:"700"},
  leg:{borderLeftWidth:4,borderColor:color.green,paddingLeft:14,gap:2}
});
