"use client";
/** Put on every page whose link goes to clients or guests: on Android, an app's browser hands the page to Chrome. */
import { useEffect } from "react";
import { leaveInAppBrowser } from "@/lib/open-in-browser";

export function LeaveInAppBrowser() {
  useEffect(() => { leaveInAppBrowser(); }, []);
  return null;
}
