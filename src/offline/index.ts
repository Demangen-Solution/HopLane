import { createOfflineCache } from "./cache";
import { offlineStorage } from "./storage";
export const offlineCache = createOfflineCache(offlineStorage);
