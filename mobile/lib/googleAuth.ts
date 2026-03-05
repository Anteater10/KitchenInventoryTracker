// mobile/lib/googleAuth.ts
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { supabase } from "./supabase";

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";

const API_BASE =
    process.env.EXPO_PUBLIC_API_BASE ??
    (() => {
        const hostUri = Constants.expoConfig?.hostUri ?? (Constants.manifest as any)?.debuggerHost;
        const devHost = hostUri ? hostUri.split(":")[0] : null;

        if (Platform.OS === "android") {
            return devHost ? `http://${devHost}:8000` : "http://10.0.2.2:8000";
        }
        return devHost ? `http://${devHost}:8000` : "http://localhost:8000";
    })();

export const API_BASE_URL = __DEV__ ? API_BASE : "https://your-production-url.fly.dev";

const APP_JWT_KEY = "kit_app_jwt";

let configured = false;

function ensureConfigured() {
    if (configured) return;

    GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    });

    configured = true;
}

export async function signInWithGoogleToBackend(): Promise<string | null> {
    try {
        ensureConfigured();

        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

        await GoogleSignin.signIn();
        const { idToken } = await GoogleSignin.getTokens();

        if (!idToken) return "Google did not return an ID token.";

        const { error: supabaseError } = await supabase.auth.signInWithIdToken({
            provider: "google",
            token: idToken,
        });

        if (supabaseError) return supabaseError.message ?? "Failed to sign in with Google.";

        const resp = await fetch(`${API_BASE_URL}/auth/google`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id_token: idToken }),
        });

        const contentType = resp.headers.get("content-type") || "";
        const rawBody = await resp.text(); // read once, always

        if (!resp.ok) {
            return `Sign in failed (${resp.status}): ${rawBody.slice(0, 400)}`;
        }

        if (!contentType.includes("application/json")) {
            return `Backend did not return JSON (content-type=${contentType}). Body: ${rawBody.slice(0, 400)}`;
        }

        let data: any;
        try {
            data = JSON.parse(rawBody);
        } catch {
            return `Backend returned invalid JSON. Body: ${rawBody.slice(0, 400)}`;
        }

        const token: string | undefined = data?.token;
        if (!token) return "Backend did not return a session token.";

        await SecureStore.setItemAsync(APP_JWT_KEY, token);
        return null;
    } catch (err: any) {
        if (err?.code === statusCodes.SIGN_IN_CANCELLED) return "Sign in cancelled.";
        if (err?.code === statusCodes.IN_PROGRESS) return "Sign in already in progress.";
        if (err?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
            return "Google Play Services are not available or outdated.";
        return err?.message ?? "Something went wrong signing in with Google.";
    }
}

export async function getBackendSessionToken(): Promise<string | null> {
    try {
        return (await SecureStore.getItemAsync(APP_JWT_KEY)) ?? null;
    } catch {
        return null;
    }
}

export async function clearBackendSession(): Promise<void> {
    ensureConfigured();

    try {
        await SecureStore.deleteItemAsync(APP_JWT_KEY);
    } catch {
        // ignore
    }

    try {
        await GoogleSignin.signOut();
    } catch {
        // ignore
    }
}