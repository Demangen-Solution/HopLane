import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Storage } from "./cache";
export const offlineStorage: Storage = AsyncStorage;
