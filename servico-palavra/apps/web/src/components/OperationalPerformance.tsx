"use client";

import { useEffect } from "react";
import { reportClientEvent } from "@/lib/operationalDiagnostics";

// Local browser diagnostics only. No network collection or stored identifiers.
export function OperationalPerformance() {
  useEffect(() => {
    if (typeof PerformanceObserver === "undefined") return;
    const observers: PerformanceObserver[] = [];
    let lcp = 0, cls = 0, longTasks = 0, maxEventMs = 0, reported = false;
    let shiftStart = -Infinity, lastShift = -Infinity, shiftWindow = 0;
    const supported = PerformanceObserver.supportedEntryTypes ?? [];
    function observe(type: string, consume: (entry: PerformanceEntry) => void) {
      if (!supported.includes(type)) return;
      const observer = new PerformanceObserver(list => list.getEntries().forEach(consume));
      const options: PerformanceObserverInit & { durationThreshold?: number } = { type, buffered: true };
      if (type === "event") options.durationThreshold = 40;
      observer.observe(options);
      observers.push(observer);
    }
    observe("largest-contentful-paint", entry => { lcp = entry.startTime; });
    observe("layout-shift", entry => {
      const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
      if (shift.hadRecentInput) return;
      if (entry.startTime - lastShift >= 1000 || entry.startTime - shiftStart >= 5000) {
        shiftStart = entry.startTime;
        shiftWindow = 0;
      }
      lastShift = entry.startTime;
      shiftWindow += shift.value;
      cls = Math.max(cls, shiftWindow);
    });
    observe("longtask", () => { longTasks++; });
    observe("event", entry => { maxEventMs = Math.max(maxEventMs, entry.duration); });
    function report() {
      if (reported) return;
      reported = true;
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      reportClientEvent("page_performance", {
        ttfbMs: nav ? Math.round(nav.responseStart) : undefined,
        lcpMs: lcp ? Math.round(lcp) : undefined, cls: Math.round(cls * 1000) / 1000, longTasks,
        maxEventMs: maxEventMs ? Math.round(maxEventMs) : undefined
      });
    }
    function visibility() { if (document.visibilityState === "hidden") report(); }
    function resourceError(event: Event) {
      const target = event.target;
      if (target instanceof HTMLImageElement || target instanceof HTMLScriptElement || target instanceof HTMLLinkElement)
        reportClientEvent("resource_failure", { resource: target instanceof HTMLImageElement ? "image" : "asset" });
    }
    function rejection() { reportClientEvent("runtime_failure", {}); }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", report);
    window.addEventListener("error", resourceError, true);
    window.addEventListener("unhandledrejection", rejection);
    return () => {
      observers.forEach(observer => observer.disconnect());
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", report);
      window.removeEventListener("error", resourceError, true);
      window.removeEventListener("unhandledrejection", rejection);
    };
  }, []);
  return null;
}
