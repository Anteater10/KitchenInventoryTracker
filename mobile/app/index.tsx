// mobile/app/index.tsx
import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "@/context/auth-context";

export default function Index() {
  const { session, activeHouseholdId, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!session) return <Redirect href="/(auth)/login" />;
  if (!activeHouseholdId) return <Redirect href="/(auth)/household" />;
  return <Redirect href="/(tabs)" />;
}
