import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  DATE_LABEL_EXPLANATIONS,
  DISCLAIMER,
  GuidanceCategory,
  DateLabelType,
  getCategoryGuidance,
  inferCategoryFromName,
} from "@/constants/dateGuidance";

type Props = {
  itemName: string;
  category?: GuidanceCategory | null;
  dateType?: DateLabelType;
  iconSize?: number;
  iconColor?: string;
};

export default function DateLabelTooltip({
  itemName,
  category,
  dateType = "Expiration",
  iconSize = 18,
  iconColor = "#4B5563",
}: Props) {
  const [visible, setVisible] = useState(false);

  const resolvedCategory =
    category ?? inferCategoryFromName(itemName) ?? "generic";
  const categoryText = getCategoryGuidance(resolvedCategory);
  const labelExplanation = DATE_LABEL_EXPLANATIONS[dateType];

  return (
    <>
      <Pressable
        onPress={() => setVisible(true)}
        hitSlop={8}
        style={({ pressed }) => [
          styles.iconWrap,
          pressed && { opacity: 0.7 },
        ]}
      >
        <Ionicons
          name="information-circle-outline"
          size={iconSize}
          color={iconColor}
        />
      </Pressable>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <TouchableWithoutFeedback onPress={() => setVisible(false)}>
          <View style={styles.backdrop}>
            <TouchableWithoutFeedback>
              <View style={styles.card}>
                <Text style={styles.heading}>Date label guidance</Text>
                <Text style={styles.itemName} numberOfLines={2}>
                  {itemName}
                </Text>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>
                    {dateType} — quality vs safety
                  </Text>
                  <Text style={styles.bodyText}>{labelExplanation}</Text>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Storage guidance</Text>
                  <Text style={styles.bodyText}>{categoryText}</Text>
                </View>

                <Text style={styles.disclaimer}>{DISCLAIMER}</Text>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    padding: 2,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  card: {
    maxWidth: 400,
    width: "100%",
    borderRadius: 16,
    backgroundColor: "white",
    padding: 18,
  },
  heading: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
    color: "#111827",
  },
  itemName: {
    fontSize: 14,
    fontWeight: "500",
    color: "#374151",
    marginBottom: 12,
  },
  section: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 4,
  },
  bodyText: {
    fontSize: 13,
    color: "#4B5563",
  },
  disclaimer: {
    marginTop: 10,
    fontSize: 12,
    color: "#6B7280",
  },
});

