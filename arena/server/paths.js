import { homedir } from "node:os";
import { join, resolve } from "node:path";

// Keep credentials, sessions and match history outside the solo Vite tree.
export const DATA = resolve(process.env.DATA_DIR || join(homedir(), ".local", "share", "stillpoint-arena"));
