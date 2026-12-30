// The FPS readout (F3 or the pause menu). "slow" is the average of the worst 1% of the last 5 seconds: the stutters you feel.
export function createPerf(el, renderer, note = () => '') {
  const ring = new Float32Array(300); let n = 0, next = 0, cpu = 0, gpu = '';
  try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER).replace(/^ANGLE \(|\)$/g, '').replace(/\s*Direct3D.*$/, '').slice(0, 60); } catch {}
  const read = () => { const a = [...ring.slice(0, Math.min(n, 300))].sort((x, y) => y - x), avg = a.reduce((s, x) => s + x, 0) / (a.length || 1), worst = a.slice(0, Math.max(1, Math.ceil(a.length / 100))), w = worst.reduce((s, x) => s + x, 0) / worst.length; return { fps: Math.round(1000 / avg) || 0, ms: avg, slow: Math.round(1000 / w) || 0, cpu, draws: renderer.info.render.calls, tris: renderer.info.render.triangles, gpu }; };
  return {
    read, clear() { n = 0; },
    frame(ms, work, q, now) {
      ring[n++ % 300] = ms; cpu += (work - cpu) * .05; if (el.hidden || now < next) return; next = now + 500; const r = read();
      el.textContent = `${r.fps} FPS   slow ${r.slow}\n${r.ms.toFixed(1)} ms a frame, ${cpu.toFixed(1)} ms game\n${q.name || q.level}, ${renderer.domElement.width} x ${renderer.domElement.height}\n${r.draws} draws, ${Math.round(r.tris / 1000)}k triangles\n${r.gpu}\n${note()}`;
    },
  };
}
