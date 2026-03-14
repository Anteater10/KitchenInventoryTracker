/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>"],
  testMatch: ["**/__tests__/**/*.test.ts", "**/__tests__/**/*.test.tsx"],
  testPathIgnorePatterns: ["<rootDir>/__tests__/rendered/", "<rootDir>/__tests__/context/"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },
  // Coverage intentionally scoped to utils/ only. Component tests in
  // __tests__/components/ validate extracted business logic. Rendered
  // tests in __tests__/rendered/ are excluded from normal runs.
  collectCoverageFrom: [
    "utils/**/*.ts",
    "!**/__tests__/**",
  ],
  coverageDirectory: "coverage",
  coverageThreshold: {
    global: {
      branches: 50,
      functions: 50,
      lines: 50,
      statements: 50,
    },
  },
};
