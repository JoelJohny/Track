import { StyleSheet, View, Text } from 'react-native';
import { Link } from 'expo-router';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>My New App 🚀</Text>
      <Text style={styles.subtitle}>Edited in app/(tabs)/index.tsx</Text>

      {/* 2. Add this Link */}
      <Link href="/profile" style={styles.link}>
        Go to Profile →
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: 'bold' },
  subtitle: { fontSize: 16, color: 'gray', marginTop: 10 },
  link: { color: '#007AFF', fontSize: 18, padding: 10 },
});