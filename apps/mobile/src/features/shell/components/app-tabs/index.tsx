import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TabBarSpaceContext } from "@/hooks/use-tab-bar-space";
import { useAppTheme } from "@/hooks/use-app-theme";
import { ShellSize } from "@/theme";

import { APP_TABS } from "../../utils/tabs";
import ShellTabBar from "../shell-tab-bar";

/** The four tabs. Switching is instant, and a tab keeps its state once it has been opened. */
const AppTabs = () => {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  return (
    <TabBarSpaceContext.Provider value={ShellSize.tabBar + insets.bottom}>
      <Tabs
        tabBar={(props) => <ShellTabBar {...props} />}
        screenOptions={{ headerShown: false, lazy: true, animation: "none", sceneStyle: { backgroundColor: colors.background } }}
      >
        {APP_TABS.map(({ name, label }) => (
          <Tabs.Screen key={name} name={name} options={{ title: label }} />
        ))}
      </Tabs>
    </TabBarSpaceContext.Provider>
  );
};

export default AppTabs;
