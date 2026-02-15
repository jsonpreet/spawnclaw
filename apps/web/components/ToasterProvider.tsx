"use client";

import { GoeyToaster } from "goey-toast";
import "goey-toast/dist/index.css";

export function ToasterProvider() {
  return <GoeyToaster position="bottom-right" />;
}
