import { rolldown } from "rolldown";
import { resolve } from "node:path";

// Bundle only the server worker. Next normally resolves the server-only marker.
const bundle = await rolldown({
  input:"scripts/guest-worker.ts",
  platform:"node",
  resolve:{alias:{"@":resolve("src"),"server-only":resolve("node_modules/next/dist/compiled/server-only/empty.js")}},
  external: id => /^(?:next|openai|zod|@supabase)\//.test(id) || ["openai","zod"].includes(id),
});
await bundle.write({file:"netlify/functions/guest-ai-background.mjs",format:"esm",paths: id=>id.startsWith("next/")?id+".js":id,codeSplitting:false});
await bundle.close();
