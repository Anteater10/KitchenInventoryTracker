import { useRouter } from "expo-router";
import { useEffect } from "react";

/**
 * Redirect /profile to the single profile screen at /profiles.
 */
export default function ProfileRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/profiles");
  }, [router]);
  return null;
}
