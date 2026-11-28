import { Stack, useTheme } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'

export default function WardrobeScreen() {
  const { colors } = useTheme()
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: '내 옷장' }} />
      <Text style={{ color: colors.text }}>준비 중</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
