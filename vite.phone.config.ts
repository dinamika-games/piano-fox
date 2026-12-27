import basicSsl from "@vitejs/plugin-basic-ssl";
import { mergeConfig } from "vite";
import config from "./vite.config.ts";

// Serves the page to a phone in the same network, for `npm run phone` and
// `npm run phone:dev` only: the plain `dev` and `preview` stay on this
// computer.
//
// NOTE: Browsers give the microphone, AudioWorklet and SharedArrayBuffer only
// to a page over HTTPS (or on localhost). The plugin makes a self-signed
// certificate with its private key in `node_modules/.vite/basic-ssl/`, which
// Git ignores; the phone warns about it once, see README.md.
export default mergeConfig(config, {
  plugins: [basicSsl({ ttlDays: 365 })],
  server: { host: true },
  preview: { host: true },
});
