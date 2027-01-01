import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Load unmodified BA runtime scripts from public/ba/ using subpath-safe relative URLs.
function loadBaRuntimeScripts() {
  if (!document.querySelector('script[data-ba-motion-loader="true"]')) {
    const motion = document.createElement("script");
    motion.src = "./ba/ba-motion.js";
    motion.defer = true;
    motion.dataset.baMotionLoader = "true";
    document.head.appendChild(motion);
  }
  if (!document.querySelector('script[data-ba-fx-loader="true"]')) {
    const fx = document.createElement("script");
    fx.type = "module";
    fx.src = "./ba/ba-effects-upstream.js";
    fx.dataset.baFxLoader = "true";
    document.head.appendChild(fx);
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

loadBaRuntimeScripts();
