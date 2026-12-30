// Background removal, in a worker so the panel stays responsive. Model: BiRefNet lite at 512px (MIT), run on the graphics chip.
import * as ort from './vendor/ort.webgpu.min.mjs';
ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';
const N = 512, MEAN = [.485, .456, .406], STD = [.229, .224, .225];
let session;

const mask = async bitmap => {
  const c = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff'; c.fillRect(0, 0, N, N); c.drawImage(bitmap, 0, 0, N, N);
  const px = c.getImageData(0, 0, N, N).data, x = new Float32Array(3 * N * N);
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) x[i + k * N * N] = (px[i * 4 + k] / 255 - MEAN[k]) / STD[k];
  const out = (await session.run({ input_image: new ort.Tensor('float32', x, [1, 3, N, N]) })).output_image;
  const m = await out.getData(), img = new ImageData(N, N);
  let found = 0;
  for (let i = 0; i < N * N; i++) { const a = 1 / (1 + Math.exp(-m[i])); img.data[i * 4 + 3] = 255 * a; if (a > .5) found++; }
  out.dispose();
  if (found < N * N * .005) return null; // no clear product, so the caller keeps the original
  c.putImageData(img, 0, 0);
  return c.canvas;
};

onmessage = async ({ data: { blob } }) => {
  try {
    if (!await navigator.gpu?.requestAdapter()) throw new Error('Chrome cannot use this computer\'s graphics chip. Turn on graphics acceleration in Chrome settings, System.');
    session ??= await ort.InferenceSession.create(new URL('./vendor/birefnet.onnx', import.meta.url).href, { executionProviders: ['webgpu'] });
    const bitmap = await createImageBitmap(blob);
    const alpha = await mask(bitmap);
    if (!alpha) { postMessage({ empty: true }); return; }
    const k = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height)), w = Math.round(bitmap.width * k), h = Math.round(bitmap.height * k);
    const c = new OffscreenCanvas(w, h).getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(bitmap, 0, 0, w, h);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(alpha, 0, 0, w, h);
    c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); // always on white
    postMessage({ blob: await c.canvas.convertToBlob({ type: 'image/jpeg', quality: .95 }) });
  } catch (e) { postMessage({ error: e.message || String(e) }); }
};
