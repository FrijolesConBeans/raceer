// Fetches one of the packed models. They are gzipped glTF, unpacked here because the server sends them as they are.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export async function fetchModel(name: string) {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${name}.pack`); if (!r.ok || !r.body) throw new Error(`${name}: ${r.status}`);
  return new GLTFLoader().parseAsync(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), "");
}
