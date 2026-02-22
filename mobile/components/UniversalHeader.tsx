import React from "react";
import { View, Pressable, StyleSheet, TextInput } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { ThemedText } from "./themed-text";
import { Colors } from "@/constants/theme";
import { useColorScheme } from "react-native";

interface Props {
  title?: string;
  subtitle?: string;
  showAddButton?: boolean;
  showOptionsButton?: boolean;
  searchQuery?: string;
  onSearchChange?: (text: string) => void;
  onAddPress?: () => void;
  onOptionsPress?: () => void;
  activeFiltersCount?: number;
}

export default function UniversalHeader({
  title,
  subtitle,
  showAddButton,
  showOptionsButton,
  searchQuery,
  onSearchChange,
  onAddPress,
  onOptionsPress,
  activeFiltersCount = 0,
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

        {showOptionsButton ? (
          <Pressable style={styles.iconButton} onPress={onOptionsPress}>
            <Ionicons name="options-outline" size={24} color="#007AFF" />
            {activeFiltersCount > 0 && <View style={styles.filterDot} />}
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}
      </View>

      {onSearchChange !== undefined && (
        <View style={styles.searchPill}>
          <BlurView
            intensity={40}
            tint={colorScheme === "dark" ? "dark" : "light"}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.searchContent}>
            <Ionicons name="search" size={18} color={theme.icon} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search your kitchen..."
              placeholderTextColor={theme.icon}
              value={searchQuery}
              onChangeText={onSearchChange}
              clearButtonMode="while-editing"
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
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
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: "rgba(150,150,150,0.15)",
    borderRadius: 12,
  },
  filterDot: {
    position: "absolute",
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    backgroundColor: "#007AFF",
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "white",
  },
  searchPill: {
    marginTop: 12,
    height: 46,
    borderRadius: 23,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.3)",
  },
  searchContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
  },
});
