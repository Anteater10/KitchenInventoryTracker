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
import { useColorScheme } from "@/hooks/use-color-scheme";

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
  iconColor,
}: Props) {
  const [visible, setVisible] = useState(false);
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";
  const resolvedIconColor = iconColor ?? (isDark ? "#9BA1A6" : "#4B5563");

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
          color={resolvedIconColor}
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
              <View style={[styles.card, isDark && styles.cardDark]}>
                <Text style={[styles.heading, isDark && styles.headingDark]}>Date label guidance</Text>
                <Text style={[styles.itemName, isDark && styles.itemNameDark]} numberOfLines={2}>
                  {itemName}
                </Text>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>
                    {dateType} — quality vs safety
                  </Text>
                  <Text style={[styles.bodyText, isDark && styles.bodyTextDark]}>{labelExplanation}</Text>
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>Storage guidance</Text>
                  <Text style={[styles.bodyText, isDark && styles.bodyTextDark]}>{categoryText}</Text>
                </View>

                <Text style={[styles.disclaimer, isDark && styles.disclaimerDark]}>{DISCLAIMER}</Text>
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
  cardDark: {
    backgroundColor: "#262626",
    borderWidth: 1,
    borderColor: "#3F3F46",
  },
  heading: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
    color: "#111827",
  },
  headingDark: {
    color: "#F9FAFB",
  },
  itemName: {
    fontSize: 14,
    fontWeight: "500",
    color: "#374151",
    marginBottom: 12,
  },
  itemNameDark: {
    color: "#D1D5DB",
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
  sectionTitleDark: {
    color: "#F3F4F6",
  },
  bodyText: {
    fontSize: 13,
    color: "#4B5563",
  },
  bodyTextDark: {
    color: "#D1D5DB",
  },
  disclaimer: {
    marginTop: 10,
    fontSize: 12,
    color: "#6B7280",
  },
  disclaimerDark: {
    color: "#9CA3AF",
  },
});

