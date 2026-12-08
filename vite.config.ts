import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv, type Plugin } from "vite"
import { handleChatRequest } from "./api/chat.ts"

function localGeminiChatPlugin(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), "")
  return {
    name: "nana-local-gemini-chat",
    configureServer(server) {
      server.middlewares.use("/api/chat", (req, res, next) => {
        if (!req.url || req.url === "/" || req.url.startsWith("?")) {
          void handleChatRequest(req, res, { ...process.env, ...env })
          return
        }
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), localGeminiChatPlugin(mode)],
}))
