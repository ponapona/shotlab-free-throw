// Avoid running neural networks on a software-emulated GPU.
export function browserDelegate() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
  if (!gl) return "CPU";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  return /swiftshader|llvmpipe|software rasterizer|softpipe/i.test(renderer)
    ? "CPU"
    : "GPU";
}
