import { readFile } from "node:fs/promises";
import { locate } from "../docs/engine/classifier.mjs";
globalThis.fetch = async (url) => {
  if (url.protocol !== "file:") throw Error("Expected file URL");
  return new Response(await readFile(url));
};
let paths = "";
for await (const chunk of process.stdin) paths += chunk;
const result = [];
for (const path of JSON.parse(paths)) {
  const boxes = await locate(await readFile(path));
  result.push(boxes.map(({ x, y, w, h, score }) => [x, y, w, h, score]));
}
console.log(JSON.stringify(result));
