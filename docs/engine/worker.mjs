import { ready, predict, locate } from "./classifier.mjs";
let queue = Promise.resolve();
onmessage = ({ data: { id, blob, scene } }) => {
  queue = queue.then(async () => {
    try {
      if (!self.OffscreenCanvas || !self.createImageBitmap)
        throw Error("compat");
      const out = scene
        ? await locate(blob)
        : blob
          ? await predict(blob)
          : await ready().then(() => true);
      postMessage({ id, out });
    } catch (error) {
      postMessage({ id, error: error.message });
    }
  });
};
