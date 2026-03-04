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
import { useColorScheme } from "@/hooks/use-color-scheme";

export default function ScanHelpTooltip() {
  const [visible, setVisible] = useState(false);
  const colorScheme = useColorScheme() ?? "light";
  const isDark = colorScheme === "dark";

  return (
    <>
      <Pressable
        onPress={() => setVisible(true)}
        hitSlop={8}
        style={({ pressed }) => [styles.iconWrap, pressed && { opacity: 0.7 }]}
        accessibilityLabel="Scan and upload help"
      >
        <Ionicons
          name="information-circle-outline"
          size={20}
          color={isDark ? "#9BA1A6" : "#4B5563"}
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
                <Text style={[styles.heading, isDark && styles.headingDark]}>Scan & upload tips</Text>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>Upload file button</Text>
                  <Text style={[styles.bodyText, isDark && styles.bodyTextDark]}>
                    Choose a photo or file (like a receipt or label) from your
                    device. We&apos;ll try to read the text and suggest items
                    for your inventory.
                  </Text>
                </View>

                <View style={styles.section}>
                  <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>Camera button</Text>
                  <Text style={[styles.bodyText, isDark && styles.bodyTextDark]}>
                    Open the in-app camera. Use{" "}
                    <Text style={[styles.emphasis, isDark && styles.emphasisDark]}>Barcode Scanner</Text> to look
                    up products by barcode, or{" "}
                    <Text style={[styles.emphasis, isDark && styles.emphasisDark]}>Receipt Scan</Text> to capture
                    a whole receipt and extract items.
                  </Text>
                </View>

                <Text style={[styles.disclaimer, isDark && styles.disclaimerDark]}>
                  Scans and text recognition may not be perfect. Always review
                  item details before saving.
                </Text>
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
    maxWidth: 420,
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
    marginBottom: 10,
    color: "#111827",
  },
  headingDark: {
    color: "#F9FAFB",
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
  emphasis: {
    fontWeight: "600",
    color: "#111827",
  },
  emphasisDark: {
    color: "#F3F4F6",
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

