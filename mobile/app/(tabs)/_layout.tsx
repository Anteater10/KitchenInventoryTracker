// mobile/app/(tabs)/_layout.tsx
import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

// Small helper so we can test the haptic mapping without needing React Native machinery
export function fireAddButtonHaptic() {
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export default function TabLayout() {
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const router = useRouter();

  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{
        tabBarActiveTintColor: colorScheme === 'dark' ? '#fff' : Colors.light.tint,
        tabBarInactiveTintColor: colorScheme === 'dark' ? '#888' : '#999',
        headerShown: false,
        // sets the tab bar background to match the app theme
        tabBarStyle: {
          backgroundColor: theme.background,
          borderTopColor: colorScheme === 'dark' ? '#333' : '#eee',
          // matches the default Expo template behavior for iOS
          ...Platform.select({
            ios: { position: 'absolute' },
            default: {},
          }),
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="household"
        options={{
          title: 'Household',
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="person.3.fill" color={color} />
          ),
        }}
      />

        <Tabs.Screen
        name="add"
        options={{
          title: "",
          tabBarLabel: () => null,
          tabBarIcon: () => null,
          tabBarButton: () => (
            <Pressable
              onPress={() => {
                fireAddButtonHaptic();
                router.push({
                  pathname: "/(tabs)/inventory",
                  params: { add: "1" },
                });
              }}
              hitSlop={14}
              style={styles.centerButtonWrap}
            >
              <View
                style={[
                  styles.centerButtonOuter,
                  colorScheme === 'dark' && { backgroundColor: theme.background },
                ]}
              >
                <View
                  style={[
                    styles.centerButtonInner,
                    { backgroundColor: Colors.light.tint },
                  ]}
                >
                  <IconSymbol
                    size={28}
                    name="plus"
                    color={colorScheme === 'dark' ? '#fff' : theme.background}
                  />
                </View>
              </View>
            </Pressable>
          ),
        }}
      />

      <Tabs.Screen
        name="inventory"
        options={{
          title: 'Inventory',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="archivebox.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="recipes"
        options={{
          title: 'Recipes',
          tabBarIcon: ({ color }) => (
            <IconSymbol size={28} name="fork.knife" color={color} />
          ),
        }}
      />
    </Tabs>
  );
}


const ADD_BTN_SIZE = 56;

const styles = StyleSheet.create({
  centerButtonWrap: {
    position: "absolute",
    left: "50%",
    transform: [{ translateX: -(ADD_BTN_SIZE / 2) }],
    top: -10,
    width: ADD_BTN_SIZE,
    height: ADD_BTN_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },

  centerButtonOuter: {
    width: ADD_BTN_SIZE,
    height: ADD_BTN_SIZE,
    borderRadius: ADD_BTN_SIZE / 2,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",

    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },

  centerButtonInner: {
    width: ADD_BTN_SIZE - 6,
    height: ADD_BTN_SIZE - 6,
    borderRadius: (ADD_BTN_SIZE - 6) / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});