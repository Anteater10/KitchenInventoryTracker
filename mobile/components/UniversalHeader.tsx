// mobile/components/UniversalHeader.tsx
import { useState } from "react";
import { View, Pressable, StyleSheet, Modal, TouchableWithoutFeedback, Alert } from "react-native";
import {useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { ThemedText } from "./themed-text";
import { useColorScheme } from "react-native";
import { useAuth } from "@/context/auth-context";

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
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const { signOut } = useAuth();
  const colorScheme = useColorScheme() ?? "light";
  const router = useRouter();

  const handleProfilePress = () => {
    setIsMenuVisible(true);
    if (onProfilePress) onProfilePress();
  };

  const handleSignOut = () => {
  setIsMenuVisible(false);

  Alert.alert(
    "Sign Out",
    "Are you sure you want to log out of your account?",
    [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Log Out",
        style: "destructive",
        onPress: () => signOut(),
      },
    ]
  );
};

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
          <View>
            <Pressable
              style={[styles.iconButton, styles.profileButton]}
              onPress={handleProfilePress}
            >
              <Ionicons name="person-circle-outline" size={26} color="#007AFF" />
            </Pressable>

            {/* Profile Dropdown Modal */}
            <Modal visible={isMenuVisible} transparent animationType="fade">
              <TouchableWithoutFeedback onPress={() => setIsMenuVisible(false)}>
                <View style={styles.modalOverlay}>
                  <View style={styles.dropdownMenu}>
                    <BlurView
                      intensity={80}
                      tint={colorScheme === "dark" ? "dark" : "light"}
                      style={StyleSheet.absoluteFill}
                    />
                    <Pressable 
                      style={styles.menuItem} 
                      onPress={() => {
                        setIsMenuVisible(false);
                        // TODO: NAVIGATE TO PROFILE LOGIC HERE
                      }}
                    >
                      <Ionicons name="person-outline" size={18} color="#4B5563" />
                      <ThemedText style={styles.menuText}>My Profile</ThemedText>
                    </Pressable>
                    
                    <View style={styles.menuSeparator} />

                    <Pressable
                    style={styles.menuItem}
                    onPress={() => {
                      setIsMenuVisible(false);
                      router.push("/settings")
                    }}
                    >
                      <Ionicons name="settings-outline" size={18} color="#4B5563" />
                      <ThemedText style={styles.menuText}>Settings</ThemedText>
                    </Pressable>

                    <View style={styles.menuSeparator} />

                    <Pressable 
                      style={styles.menuItem} 
                      onPress={handleSignOut}
                    >
                      <Ionicons name="log-out-outline" size={18} color="#FF3B30" />
                      <ThemedText style={[styles.menuText, { color: "#FF3B30" }]}>
                        Log Out
                      </ThemedText>
                    </Pressable>
                  </View>
                </View>
              </TouchableWithoutFeedback>
            </Modal>
          </View>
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
    paddingBottom: 12,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: "transparent",
  },
  dropdownMenu: {
    position: "absolute",
    top: 110,
    right: 10,
    width: 160,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.2)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 5,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  menuText: {
    fontSize: 14,
    fontWeight: "500",
  },
  menuSeparator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(150,150,150,0.2)",
    marginHorizontal: 12,
  },
});
