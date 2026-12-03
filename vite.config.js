import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        home: resolve(root, "index.html"),
        howItWorks: resolve(root, "how-it-works.html"),
        symptomGuide: resolve(root, "symptom-guide.html"),
        findCare: resolve(root, "find-care.html"),
        emergency: resolve(root, "emergency.html")
      }
    }
  }
});
