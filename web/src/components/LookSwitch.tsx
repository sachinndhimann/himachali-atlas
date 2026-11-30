import React from "react";
import { THEMES, THEME_ORDER, setGraphTheme, useGraphTheme } from "../graphTheme";

/** Picks the look of the graph surfaces. The choice is remembered in this browser. */
export default function LookSwitch() {
  const theme = useGraphTheme();
  return (
    <div className="seg look-seg" role="group" aria-label="Graph look" title={theme.blurb}>
      {THEME_ORDER.map((id) => (
        <button key={id} type="button" className={theme.id === id ? "on" : ""} aria-pressed={theme.id === id} title={THEMES[id].blurb}
                onClick={() => setGraphTheme(id)}>{THEMES[id].label}</button>
      ))}
    </div>
  );
}
