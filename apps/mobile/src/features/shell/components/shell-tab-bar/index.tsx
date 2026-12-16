import TabBar from "@/components/ui/tab-bar";

import { useTabItems, type TabNavigation } from "../../hooks/use-tab-items";

const ShellTabBar = (props: TabNavigation) => <TabBar items={useTabItems(props)} />;

export default ShellTabBar;
