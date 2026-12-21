let maintenanceActive = false;
const listeners = new Set<() => void>();

export function activateMaintenance() {
  if (maintenanceActive) return;
  maintenanceActive = true;
  for (const listener of listeners) listener();
}

export function subscribeMaintenance(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getMaintenanceSnapshot() { return maintenanceActive; }
export function getServerMaintenanceSnapshot() { return false; }
