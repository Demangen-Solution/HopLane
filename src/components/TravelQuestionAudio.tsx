import React,{useEffect,useState} from "react";
import { Pressable, View, StyleSheet } from "react-native";
import { Text } from "../ui/text";
import * as Speech from "expo-speech";
export default function TravelQuestionAudio({stage}:{stage:"destination"|"preferences"}){
 const [notice,setNotice]=useState("");
 const question=stage==="destination"?"Aap kahaan jaana chahte hain? Exact jagah ya landmark batayein.":"Aap ka budget kitna hai? Kitni dair mein pohanchna hai? Sasti, tez, ya balanced sawari chahiye?";
 useEffect(()=>()=>{void Speech.stop().catch(()=>{});},[stage]);
 return <View style={s.group}>
   <Text style={s.note}>{question}</Text>
   <Pressable accessibilityRole="button" onPress={()=>{setNotice("");try{void Speech.stop().then(()=>Speech.speak(question,{language:"ur-PK",onError:()=>setNotice("Voice playback unavailable; read the question above.")})).catch(()=>setNotice("Voice playback unavailable."));}catch{setNotice("Voice playback unavailable.");}}} style={s.button}><Text style={s.label}>🔊 Hear {stage==="destination"?"destination question":"travel questions"}</Text></Pressable>
   {!!notice&&<Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
 </View>
}
const s=StyleSheet.create({group:{gap:6},note:{color:"#587068",fontSize:13},button:{alignSelf:"flex-start",paddingVertical:7,paddingHorizontal:11,borderRadius:8,backgroundColor:"#E4EFE6"},label:{color:"#006B51",fontWeight:"600",fontSize:13}});
