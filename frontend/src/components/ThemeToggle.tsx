"use client";

import { Moon, Sun } from "lucide-react";

function toggleTheme() {
  const root = document.documentElement;
  const theme = root.dataset.theme === "light" ? "dark" : "light";
  root.dataset.theme = theme;
  try {
    localStorage.setItem("unitter-theme", theme);
  } catch {
    console.warn("Theme preference could not be saved on this device.");
  }
}

export function ThemeToggle() {
  return (
    <button type="button" className="theme-toggle" onClick={toggleTheme}>
      <span className="to-light"><Sun size={19} aria-hidden /><span>Light theme</span></span>
      <span className="to-dark"><Moon size={19} aria-hidden /><span>Dark theme</span></span>
    </button>
  );
}
