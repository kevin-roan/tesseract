jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
require("react-native-reanimated").setUpTests();
jest.mock("react-native-keyboard-controller", () => require("./keyboard-controller"));
