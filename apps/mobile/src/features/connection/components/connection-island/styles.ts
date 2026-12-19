import { StyleSheet } from "react-native";

import { ZIndex } from "@/theme";

export default StyleSheet.create({ layer: { ...StyleSheet.absoluteFill, zIndex: ZIndex.toast } });
