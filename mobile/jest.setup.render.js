/**
 * Setup for jest.render.config.js (rendered + context tests).
 * Mocks @expo/vector-icons to avoid async font loading that triggers
 * "An update to Icon inside a test was not wrapped in act(...)" warnings.
 */
const React = require("react");
const { View } = require("react-native");

const MockIcon = (props) => React.createElement(View, { testID: "icon", ...props });

jest.mock("@expo/vector-icons", () => ({
  Ionicons: MockIcon,
  MaterialIcons: MockIcon,
  FontAwesome: MockIcon,
  Feather: MockIcon,
}));

jest.mock("@expo/vector-icons/MaterialIcons", () => MockIcon);
