// mobile/components/insights/EnvironmentalImpactCard.tsx
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "@/components/themed-text";
import { styles } from "@/components/insights/InsightStyles";
import { computeEnvImpact } from "@/utils/envImpact";
type ConsumedItem = {
  display_name: string;
  quantity: number;
  unit: string;
};

type Props = {
  consumedItems: ConsumedItem[];
};

export default function EnvironmentalImpactCard({ consumedItems }: Props) {
  const allItems = consumedItems;

  const impact = computeEnvImpact(allItems);

  const co2Display = impact
    ? impact.co2_kg >= 1
      ? `${impact.co2_kg.toFixed(1)} kg`
      : `${(impact.co2_kg * 1000).toFixed(0)} g`
    : null;

  const waterDisplay = impact
    ? impact.water_l >= 1000
      ? `${(impact.water_l / 1000).toFixed(1)} m³`
      : `${impact.water_l.toFixed(0)} L`
    : null;

  const landDisplay = impact
    ? impact.land_m2 >= 10000
      ? `${(impact.land_m2 / 10000).toFixed(2)} ha`
      : `${impact.land_m2.toFixed(1)} m²`
    : null;

  return (
    <View style={styles.insightCard}>
      <View style={styles.insightCardTitleRow}>
        <Ionicons name="earth-outline" size={20} color="#10b981" />
        <ThemedText style={styles.insightCardTitle}>
          Environmental impact
        </ThemedText>
      </View>

      {impact ? (
        <>
          <View style={rowStyle}>
            <Ionicons name="cloud-outline" size={16} color="#6b7280" />
            <ThemedText style={labelStyle}>Carbon footprint</ThemedText>
            <ThemedText style={valueStyle}>{co2Display} CO₂e</ThemedText>
          </View>

          <View style={rowStyle}>
            <Ionicons name="water-outline" size={16} color="#3b82f6" />
            <ThemedText style={labelStyle}>Water usage</ThemedText>
            <ThemedText style={valueStyle}>{waterDisplay}</ThemedText>
          </View>

          <View style={rowStyle}>
            <Ionicons name="map-outline" size={16} color="#f59e0b" />
            <ThemedText style={labelStyle}>Land use</ThemedText>
            <ThemedText style={valueStyle}>{landDisplay}</ThemedText>
          </View>

          <ThemedText style={sourceStyle}>
            Source: Poore & Nemecek (2018), Science
          </ThemedText>
        </>
      ) : (
        <ThemedText style={styles.insightPlaceholder}>
          {'Mark items as "Consumed" to see your environmental impact.'}
        </ThemedText>
      )}
    </View>
  );
}

const rowStyle = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  marginTop: 6,
  gap: 6,
};

const labelStyle = {
  flex: 1,
  fontSize: 13,
  color: "#6b7280",
};

const valueStyle = {
  fontSize: 13,
  fontWeight: "600" as const,
};

const sourceStyle = {
  fontSize: 10,
  color: "#9ca3af",
  marginTop: 8,
  fontStyle: "italic" as const,
};