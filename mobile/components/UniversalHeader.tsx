// mobile/components/UniversalHeader.tsx
import { useMemo, useState } from "react";
import {
  View,
  Pressable,
  StyleSheet,
  Modal,
  TouchableWithoutFeedback,
  Alert,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { ThemedText } from "./themed-text";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useAuth } from "@/context/auth-context";
import { Image } from "react-native";
import { avatarUrlToRenderUrl } from "@/lib/avatar";
import {
  clearNotificationHistory,
  getNotificationHistory,
  type NotificationHistoryItem,
} from "@/utils/notification-history";

interface Props {
  title?: string;
  subtitle?: string;
  showProfileButton?: boolean;
  showBackButton?: boolean;
  showNotificationButton?: boolean;
  onProfilePress?: () => void;
}

export default function UniversalHeader({
  title,
  subtitle,
  showProfileButton,
  showBackButton,
  showNotificationButton = true,
  onProfilePress,
}: Props) {
  const [isMenuVisible, setIsMenuVisible] = useState(false);
  const [isNotificationSummaryVisible, setIsNotificationSummaryVisible] = useState(false);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);
  const [notificationHistory, setNotificationHistory] = useState<NotificationHistoryItem[]>([]);
  const { signOut } = useAuth();
  const colorScheme = useColorScheme() ?? "light";
  const router = useRouter();
  const { profile } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);

  const avatarRenderUrl = useMemo(
    () => avatarUrlToRenderUrl(profile?.avatar_url ?? ""),
    [profile?.avatar_url]
  );

  const groupedNotifications = useMemo(() => {
    const now = new Date();
    const pastWeek: NotificationHistoryItem[] = [];
    const twoWeeks: NotificationHistoryItem[] = [];
    const thisMonth: NotificationHistoryItem[] = [];
    const pastThat: NotificationHistoryItem[] = [];

    for (const item of notificationHistory) {
      const when = new Date(item.receivedAt);
      const ageMs = now.getTime() - when.getTime();
      const ageDays = ageMs / (1000 * 60 * 60 * 24);

      if (ageDays <= 7) {
        pastWeek.push(item);
      } else if (ageDays <= 14) {
        twoWeeks.push(item);
      } else if (
        when.getMonth() === now.getMonth() &&
        when.getFullYear() === now.getFullYear()
      ) {
        thisMonth.push(item);
      } else {
        pastThat.push(item);
      }
    }

    return [
      { title: "This week", items: pastWeek },
      { title: "Past 2 weeks", items: twoWeeks },
      { title: "This month", items: thisMonth },
      { title: "More than a month", items: pastThat },
    ];
  }, [notificationHistory]);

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
        { text: "Cancel", style: "cancel" },
        { text: "Log Out", style: "destructive", onPress: () => signOut() },
      ]
    );
  };

  const handleOpenNotificationSummary = async () => {
    setIsNotificationSummaryVisible(true);
    setIsLoadingNotifications(true);

    try {
      const history = await getNotificationHistory();
      setNotificationHistory(history);
    } catch {
      const history = await getNotificationHistory();
      setNotificationHistory(history);
    } finally {
      setIsLoadingNotifications(false);
    }
  };

  const handleClearNotifications = async () => {
    await clearNotificationHistory();
    setNotificationHistory([]);
  };

  const formatTimestamp = (iso: string) => {
    const dt = new Date(iso);
    return dt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <View style={styles.leftControls}>
          {showBackButton && !showNotificationButton ? (
            <Pressable style={styles.iconButton} onPress={() => router.back()}>
              <Ionicons name="chevron-back" size={24} color="#2563EB" />
            </Pressable>
          ) : showNotificationButton ? (
            <Pressable style={styles.iconButton} onPress={handleOpenNotificationSummary}>
              <Ionicons
                name={isNotificationSummaryVisible ? "notifications" : "notifications-outline"}
                size={22}
                color="#2563EB"
              />
            </Pressable>
          ) : (
            <View style={styles.spacerSmall} />
          )}
          {showBackButton && showNotificationButton ? (
            <Pressable style={styles.iconButton} onPress={() => router.back()}>
              <Ionicons name="chevron-back" size={24} color="#2563EB" />
            </Pressable>
          ) : (
            <View style={styles.spacerSmall} />
          )}
        </View>
        <View style={styles.centeredTextGroup}>
          {title && <ThemedText type="title">{title}</ThemedText>}
          {subtitle && (
            <ThemedText style={styles.subtitle}>{subtitle}</ThemedText>
          )}
        </View>

        <View style={styles.rightControls}>
          {showProfileButton ? (
            <View>
            <Pressable
              style={[
                styles.iconButton,
                styles.profileButton,
                avatarRenderUrl && !avatarFailed && styles.profileButtonWithAvatar,
              ]}
              onPress={handleProfilePress}
            >
              {avatarRenderUrl && !avatarFailed ? (
                <Image
                  source={{ uri: avatarRenderUrl }}
                  style={styles.avatarImg}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <Ionicons name="person-circle-outline" size={26} color="#007AFF" />
              )}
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
                        router.push("/profiles");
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

      <Modal visible={isNotificationSummaryVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIsNotificationSummaryVisible(false)}
          />
          <View style={styles.notificationModal}>
            <BlurView
              intensity={80}
              tint={colorScheme === "dark" ? "dark" : "light"}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.notificationHeader}>
              <ThemedText style={styles.notificationTitle}>Recent notifications</ThemedText>
              <Pressable onPress={() => setIsNotificationSummaryVisible(false)}>
                <Ionicons name="close" size={20} color="#6B7280" />
              </Pressable>
            </View>
            <ScrollView
              style={styles.notificationScroll}
              contentContainerStyle={styles.notificationScrollContent}
              showsVerticalScrollIndicator
              nestedScrollEnabled
              bounces
              alwaysBounceVertical
            >
              {isLoadingNotifications ? (
                <View style={styles.notificationState}>
                  <ActivityIndicator size="small" color="#2563EB" />
                </View>
              ) : notificationHistory.length === 0 ? (
                <View style={styles.notificationState}>
                  <ThemedText style={styles.notificationEmptyText}>
                    No recent notifications.
                  </ThemedText>
                </View>
              ) : (
                <View style={styles.notificationList}>
                  {groupedNotifications.map((section) =>
                    section.items.length > 0 ? (
                      <View key={section.title} style={styles.sectionWrap}>
                        <View style={styles.sectionHeaderRow}>
                          <ThemedText style={styles.sectionTitle}>{section.title}</ThemedText>
                          {section.title === "This week" ? (
                            <Pressable onPress={handleClearNotifications}>
                              <ThemedText style={styles.clearText}>Clear</ThemedText>
                            </Pressable>
                          ) : null}
                        </View>
                        {section.items.map((item) => (
                          <View key={`${item.id}-${item.receivedAt}`} style={styles.notificationItem}>
                            <ThemedText style={styles.notificationItemTitle}>
                              {item.title}
                            </ThemedText>
                            {item.body ? (
                              <ThemedText style={styles.notificationItemBody}>
                                {item.body}
                              </ThemedText>
                            ) : null}
                            <ThemedText style={styles.notificationItemTime}>
                              {formatTimestamp(item.receivedAt)}
                            </ThemedText>
                          </View>
                        ))}
                      </View>
                    ) : null
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    alignItems: "center",
    width: "100%",
    minHeight: 50,
  },
  leftControls: {
    width: 88,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 8,
  },
  centeredTextGroup: {
    alignItems: "center",
    flex: 1,
  },
  rightControls: {
    width: 88,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  subtitle: {
    fontSize: 13,
    opacity: 0.5,
    marginTop: 2,
  },
  spacer: {
    width: 40,
  },
  spacerSmall: {
    width: 40,
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
    borderRadius: 20,
    overflow: "hidden",
  },
  profileButton: {
    borderWidth: 1,
    borderColor: "rgba(0, 122, 255, 0.2)",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "transparent",
  },
  notificationModal: {
    position: "absolute",
    top: 110,
    left: 10,
    right: 10,
    maxHeight: "68%",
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
  notificationHeader: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(150,150,150,0.2)",
  },
  notificationTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  notificationState: {
    minHeight: 110,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  notificationEmptyText: {
    fontSize: 13,
    opacity: 0.7,
  },
  notificationScroll: {
    flexGrow: 0,
    maxHeight: "100%",
  },
  notificationScrollContent: {
    paddingBottom: 2,
  },
  notificationList: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 12,
  },
  sectionWrap: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    opacity: 0.8,
  },
  clearText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#2563EB",
  },
  notificationItem: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(150,150,150,0.25)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  notificationItemTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  notificationItemBody: {
    fontSize: 12,
    opacity: 0.85,
  },
  notificationItemTime: {
    fontSize: 11,
    opacity: 0.65,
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
  avatarImg: {
    width: 38,
    height: 38,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(0,122,255,0.35)",
  },
  profileButtonWithAvatar: {
    borderWidth: 0,
    backgroundColor: "transparent",
  },
});
