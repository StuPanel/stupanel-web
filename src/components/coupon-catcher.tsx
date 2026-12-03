"use client";
import { useEffect } from "react";
import { keepCouponCode } from "@/lib/coupon-link";

/** Keeps ?coupon=CODE from any page (see lib/coupon-link.ts). Renders nothing. */
export function CouponCatcher() {
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("coupon");
    if (c) keepCouponCode(c);
  }, []);
  return null;
}
