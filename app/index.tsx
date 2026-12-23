import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.content}>
        <Text style={styles.label}>KARACHI • PUBLIC TRANSPORT</Text>
        <Text accessibilityRole="header" style={styles.title}>HopLane</Text>
        <Text style={styles.tagline}>Manzil bolo, raasta hum batayenge.</Text>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Foundation build</Text>
          <Text style={styles.note}>Journey planning, live buses and rewards will be added in their own feature branches. No live transport data is connected yet.</Text>
        </View>
      </View>
    </View>
  );
}
const styles=StyleSheet.create({screen:{flex:1,backgroundColor:'#082E2B',justifyContent:'center',padding:24},content:{maxWidth:560,width:'100%',alignSelf:'center',gap:14},label:{color:'#A7E8CC',fontSize:12,fontWeight:'700',letterSpacing:1.5},title:{color:'#fff',fontSize:52,fontWeight:'800'},tagline:{fontSize:19,color:'#E0F4EA'},card:{marginTop:20,padding:22,borderRadius:18,backgroundColor:'#fff'},cardTitle:{fontSize:20,fontWeight:'700',color:'#082E2B'},note:{fontSize:15,lineHeight:23,marginTop:10,color:'#33504C'}});
