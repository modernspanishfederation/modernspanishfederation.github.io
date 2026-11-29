import { onRequest as __api_admin___path___js_onRequest } from "C:\\Users\\cvdje\\OneDrive\\Desktop\\MSF\\cloudflare\\functions\\api\\admin\\[[path]].js"
import { onRequest as __api_state_js_onRequest } from "C:\\Users\\cvdje\\OneDrive\\Desktop\\MSF\\cloudflare\\functions\\api\\state.js"

export const routes = [
    {
      routePath: "/api/admin/:path*",
      mountPath: "/api/admin",
      method: "",
      middlewares: [],
      modules: [__api_admin___path___js_onRequest],
    },
  {
      routePath: "/api/state",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_state_js_onRequest],
    },
  ]