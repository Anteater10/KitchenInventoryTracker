import React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText } from "./themed-text";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "react-native";

interface Props {
  title?: string;
  subtitle?: string;
  showAddButton?: boolean;
  showProfileButton?: boolean;
  onAddPress?: () => void;
  onProfilePress?: () => void;
}

export default function UniversalHeader({
  title,
  subtitle,
  showAddButton,
  showProfileButton,
  onAddPress,
  onProfilePress,
}: Props) {
  const colorScheme = useColorScheme() ?? "light";
  const theme = Colors[colorScheme];

  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        {showAddButton ? (
          <Pressable style={styles.iconButton} onPress={onAddPress}>
            <Ionicons name="add" size={24} color="#007AFF" />
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}

        <View style={styles.centeredTextGroup}>
          {title && <ThemedText type="title">{title}</ThemedText>}
          {subtitle && (
            <ThemedText style={styles.subtitle}>{subtitle}</ThemedText>
          )}
        </View>

        {showProfileButton ? (
          <Pressable
            style={[styles.iconButton, styles.profileButton]}
            onPress={onProfilePress}
          >
            <Ionicons name="person-circle-outline" size={26} color="#007AFF" />
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    minHeight: 50,
  },
  centeredTextGroup: {
    alignItems: "center",
    flex: 1,
  },
  subtitle: {
    fontSize: 13,
    opacity: 0.5,
    marginTop: 2,
  },
  spacer: {
    width: 40,
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
    borderRadius: 20,
  },
  profileButton: {
    borderWidth: 1,
    borderColor: "rgba(0, 122, 255, 0.2)",
  },
});
