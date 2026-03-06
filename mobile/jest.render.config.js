/** @type {import('jest').Config} */
// Separate Jest project for rendered component tests using jest-expo.
// Runs independently: npx jest --config jest.render.config.js
// Does NOT affect the existing jest.config.js suite (114 tests).
module.exports = {
  preset: "jest-expo",
  setupFiles: ["<rootDir>/jest.setup.render.js"],
  testMatch: [
    "**/__tests__/rendered/**/*.test.tsx",
    "**/__tests__/context/**/*.test.tsx",
  ],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)",
  ],
};
