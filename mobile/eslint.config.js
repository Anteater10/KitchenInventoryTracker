// https://docs.expo.dev/guides/using-eslint/
const expoConfig = require('eslint-config-expo/flat');

const importRuleOverrides = Object.fromEntries(
  expoConfig
    .flatMap((entry) => Object.keys(entry.rules ?? {}))
    .filter((ruleName) => ruleName.startsWith('import/'))
    .map((ruleName) => [ruleName, 'off'])
);

module.exports = [
  ...expoConfig,
  {
    ignores: ['dist/*'],
    rules: {
      ...importRuleOverrides,
    },
  },
];
