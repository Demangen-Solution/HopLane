import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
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
    <ScrollView style={s.screen} contentContainerStyle={s.wrap}>
      <Pressable accessibilityRole="button" onPress={() => router.replace("/")} style={s.back}><Text style={s.buttonLabel}>‹ Home</Text></Pressable>
      <Text accessibilityRole="header" style={s.heading}>Shared transport</Text>
      <Text style={s.subtitle}>Chingchi & shared auto-rickshaw</Text>
      <View style={s.row}>
{([false,true] as const).map(demo=><Pressable key={String(demo)} disabled={busy} accessibilityRole="button" accessibilityState={{selected:isDemo===demo}} onPress={()=>{setIsDemo(demo);resetResults();}} style={[s.chip,isDemo===demo&&s.chipActive]}><Text style={isDemo===demo?s.chipActiveLabel:s.buttonLabel}>{demo?"Synthetic demo":"Verified routes"}</Text></Pressable>)}
</View>
{isDemo&&<View style={s.warning}>
        <Text style={s.warningText}>DEMO ONLY · Unverified sample journey</Text>
        <Text style={s.body}>Stops, fares, travel times and vehicle services are fictional estimates. Do not use this demo for real travel.</Text>
      </View>}
      <Text style={s.body}>Plan your journey with stops, walking and transfers. There is no booking, Smart Stop request, driver contact, or vehicle tracking for these modes.</Text>
      <View style={s.card}>
        <Text style={s.label}>Origin</Text>
        <TextInput accessibilityLabel="Shared transport origin" value={origin} editable={!busy} placeholder="Enter starting landmark" onChangeText={t=>{setOrigin(t);resetResults();}} style={s.input}/>
        <Text style={s.label}>Destination</Text>
        <TextInput accessibilityLabel="Shared transport destination" value={destination} editable={!busy} placeholder="Enter exact destination" onChangeText={t=>{setDestination(t);resetResults();}} style={s.input}/>
        {isDemo&&<Pressable disabled={busy} accessibilityRole="button" onPress={()=>{setOrigin("Lyari Machi Market");setDestination("Lasbela");resetResults();}}><Text style={s.link}>Try sample: Lyari Machi Market → Lasbela</Text></Pressable>}
        <View style={s.row}>
          {(["all","chingchi","shared-rickshaw"] as const).map(item=>
            <Pressable key={item} disabled={busy} accessibilityRole="button" accessibilityState={{selected:mode===item}} onPress={()=>{setMode(item);resetResults();}} style={[s.chip,mode===item&&s.chipActive]}>
              <Text style={mode===item?s.chipActiveLabel:s.buttonLabel}>{item==="all"?"Any shared mode":sharedModeName(item)}</Text>
            </Pressable>
          )}
        </View>
        <Pressable accessibilityRole="button" disabled={busy||!origin.trim()||!destination.trim()} style={[s.primary,(!origin.trim()||!destination.trim())&&s.disabled]} onPress={()=>void findRoutes()}>
          <Text style={s.primaryLabel}>{busy?"Searching…":isDemo?"Confirm places & find sample routes":"Confirm places & find verified routes"}</Text>
        </Pressable>
      </View>
      {notice!==""&&<Text style={s.body}>{notice}</Text>}
      {results?.length===0&&<View style={s.card}><Text style={s.label}>{isDemo?"No sample route found":"No current verified route found"}</Text><Text style={s.body}>No verified route is available. We will not invent directions to another destination.</Text></View>}
      {!active&&results?.map(result=>{
        const total=sharedTotals(result);
        return <View key={result.id} style={s.card}>
          <Text style={s.label}>{result.legs.filter(x=>x.kind==="ride").map(x=>x.kind==="ride"?sharedModeName(x.mode):"").join(" → ")}</Text>
          <Text style={s.body}>{result.source==="synthetic-demo"?"Example via Ranchore Line":"Verified static guidance • not live"}</Text>
{result.sourceUrl&&<Text selectable style={s.body}>Source: {result.sourceUrl} · reviewed {result.verifiedAt?.slice(0,10)} · expires {result.expiresAt?.slice(0,10)}</Text>}
          <Text style={s.total}>PKR {total.farePkr} · {total.minutes} min</Text>
          <Text style={s.body}>{total.transfers} transfer · {total.walkMetres} m walking · {isDemo?"simulated fare/time":"estimated fare/time; confirm locally"}</Text>
          {result.legs.map((leg,i)=><View key={i} style={s.leg}>
            <Text style={s.label}>{leg.kind==="walk"?"Walk":sharedModeName(leg.mode)} · {leg.minutes} min</Text>
            <Text style={s.body}>{leg.from} → {leg.to}</Text>
            <Text style={s.body}>{leg.kind==="walk"?leg.metres+" m estimated": (isDemo?"Sample PKR ":"Estimated PKR ")+leg.farePkr+" · "+leg.stops.join(", ")}</Text>
{leg.kind==="ride"&&leg.sourceUrl&&<Text selectable style={s.body}>Ride source: {leg.sourceUrl}</Text>}
          </View>)}
          <Pressable accessibilityRole="button" style={s.primary} onPress={()=>{if(!isDemo&&(!result.expiresAt||Date.parse(result.expiresAt)<=Date.now())) {resetResults();setNotice("This route expired. Search again.");return;} setActive(result);setStep(0);}}><Text style={s.primaryLabel}>{isDemo?"Start sample journey":"Start guidance"}</Text></Pressable>
        </View>;
      })}
      {active&&<View style={s.card}>
        <Text accessibilityRole="header" style={s.label}>{chosen?(isDemo?"Sample journey: step ":"Guidance: step ")+(step+1)+" of "+active.legs.length:isDemo?"Sample journey completed":"Guidance completed"}</Text>
        {chosen ? <>
          <Text style={s.total}>{chosen.kind==="walk"?"Walk":sharedModeName(chosen.mode)}</Text>
          <Text style={s.body}>{chosen.from} → {chosen.to}</Text>
          <Text style={s.body}>{chosen.minutes} min estimated · {chosen.kind==="walk"?chosen.metres+" m estimated":(isDemo?"sample fare PKR ":"estimated fare PKR ")+chosen.farePkr}</Text>
          <Text style={s.body}>Manual progress only. No GPS, booking, or waiting signal is sent.</Text>
          <Pressable accessibilityRole="button" style={s.primary} onPress={()=>setStep(current=>nextSharedStep(current,active))}><Text style={s.primaryLabel}>{isDemo?"Mark sample step complete":"Mark step complete"}</Text></Pressable>
        </>:<Text style={s.body}>All steps marked complete. No travel or rewards have been recorded.</Text>}
        <Pressable accessibilityRole="button" style={s.chip} onPress={()=>{setActive(null);setStep(0);}}><Text style={s.buttonLabel}>{chosen?"Cancel guidance":"Back to routes"}</Text></Pressable>
      </View>}
    </ScrollView>
  );
}

const s=StyleSheet.create({
  screen:{backgroundColor:"#F3F7F2"},wrap:{padding:20,gap:16,width:"100%",maxWidth:720,alignSelf:"center",paddingBottom:60},
  heading:{fontSize:30,fontWeight:"800",color:"#15332D"},subtitle:{fontSize:17,fontWeight:"600",color:"#006B51"},
  back:{alignSelf:"flex-start",padding:8},warning:{padding:14,gap:6,borderRadius:12,backgroundColor:"#FFF1C8"},
  warningText:{color:"#674600",fontWeight:"800"},body:{fontSize:14,color:"#40574E",lineHeight:21},
  card:{backgroundColor:"#fff",borderColor:"#DCE7DD",borderWidth:1,borderRadius:14,padding:16,gap:12},
  label:{fontSize:16,color:"#15332D",fontWeight:"700"},input:{borderWidth:1,borderColor:"#DCE7DD",padding:12,borderRadius:10,color:"#15332D"},
  link:{color:"#006B51",fontWeight:"700",paddingVertical:8},row:{flexDirection:"row",gap:8,flexWrap:"wrap"},
  chip:{borderWidth:1,borderColor:"#006B51",borderRadius:10,padding:10,alignItems:"center"},chipActive:{backgroundColor:"#006B51"},
  chipActiveLabel:{color:"#fff",fontWeight:"700"},buttonLabel:{color:"#006B51",fontWeight:"700"},primary:{backgroundColor:"#006B51",borderRadius:12,padding:14,alignItems:"center"},
  primaryLabel:{color:"#fff",fontWeight:"700"},disabled:{opacity:.4},total:{color:"#006B51",fontSize:22,fontWeight:"800"},leg:{borderTopWidth:1,borderColor:"#DCE7DD",paddingTop:12,gap:5}
});
