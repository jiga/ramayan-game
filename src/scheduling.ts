// Give queued input and the next paint a turn between chunks of scene preparation.
export function yieldToBrowser(): Promise<void> {
  type Scheduler = { postTask?(work: () => void): Promise<void> }
  const { scheduler } = globalThis as typeof globalThis & { scheduler?: Scheduler }
  return scheduler?.postTask?.(() => {}) ?? new Promise<void>((resolve) => setTimeout(resolve, 0))
}

// Shader compilation can finish before the driver builds the first draw pipeline.
// Check the first picture without blocking input or starting the simulation early.
export async function firstPicture(gl: WebGLRenderingContext | WebGL2RenderingContext, stale: () => boolean) {
  if (!('fenceSync' in gl)) return
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) return
  gl.flush()
  try {
    // A driver that never reports completion must not trap the player on the loading screen.
    const deadline = performance.now() + 4000
    while (performance.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 8))
      if (stale() || gl.isContextLost() || gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED) return
    }
  } finally {
    if (!gl.isContextLost() && gl.isSync(fence)) gl.deleteSync(fence)
  }
}

// WebKit can wait for the GPU if a large WebGL draw runs inside the display callback.
// Keep the display clock, but let the browser commit the previous image before starting the next one.
export function displayClock(draw: (timestamp: number) => void, defer: boolean) {
  const channel = defer && typeof MessageChannel !== 'undefined' ? new MessageChannel() : undefined
  let request: number | undefined
  function present(timestamp: number) {
    request = undefined
    draw(timestamp)
  }
  if (channel) {
    channel.port1.onmessage = ({ data }: MessageEvent<[number, number]>) => {
      if (data[0] === request) present(data[1])
    }
  }
  function tick(timestamp: number) {
    if (channel) channel.port2.postMessage([request, timestamp])
    else present(timestamp)
  }
  return {
    schedule() {
      if (request === undefined) request = requestAnimationFrame(tick)
    },
    cancel() {
      if (request !== undefined) cancelAnimationFrame(request)
      request = undefined
    },
  }
}
