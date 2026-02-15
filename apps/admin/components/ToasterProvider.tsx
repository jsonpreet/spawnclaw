"use client";

import { GoeyToaster } from "goey-toast";
import "goey-toast/styles.css";

export function ToasterProvider() {
  return <GoeyToaster position="top-right" />;
}
