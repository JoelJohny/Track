import { View, Text, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';

export default function ProfileScreen() {
  return (
    <View style={styles.container}>
      {/* This changes the header title automatically */}
      <Stack.Screen options={{ title: 'My Profile', headerBackTitle: 'Back' }} />
      
      <Text style={styles.text}>👤 User Profile</Text>
      <Text style={styles.subtext}>This is a new screen on the stack!</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  text: { fontSize: 22, fontWeight: 'bold' },
  subtext: { marginTop: 10, color: '#666' },
});