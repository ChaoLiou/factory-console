import "@mantine/core/styles.css";
import "@xyflow/react/dist/style.css";
import "@fontsource/space-grotesk/latin-600.css";
import "./styles.css";
import "./mobile/mobile.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { Providers } from "./Providers.tsx";
import { Trial } from "./Trial.tsx";

// #trial 是 U1 試跑用的暫時入口，U3 換版面時拿掉。
const trial = window.location.hash === "#trial";

createRoot(document.getElementById("root")!).render(
  <Providers>{trial ? <Trial /> : <App />}</Providers>,
);
