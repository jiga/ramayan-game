// Use actual presentation intervals. A single slow frame should not resize a phone display.
const scales = [1, 0.84, 0.7, 0.57, 0.48]

// Only completed, live game draws enter this window. The pause menu reads it once.
export class FrameRate {
  private readonly times = new Float64Array(181)
  private count = 0

  clear() {
    this.count = 0
  }

  add(now: number) {
    this.times[this.count++ % this.times.length] = now
  }

  get fps() {
    const size = this.times.length
    const frames = Math.min(size, this.count) - 1
    if (frames < 1) return
    const last = this.count - 1
    const duration = this.times[last % size] - this.times[(last - frames) % size]
    if (duration >= 1000) return (frames * 1000) / duration
  }
}

export class FrameBudget {
  private level = 0
  private fast = 0
  private count = 0
  private late = 0
  private total = 0
  private severe = 0
  private held = false
  private recoverAt = 4

  get scale() {
    return this.held ? 1 : scales[this.level]
  }
  clear() {
    this.total = this.late = this.severe = this.count = this.fast = 0
  }
  sample(seconds: number, photo = false) {
    const before = this.scale
    if (this.held !== photo) {
      this.held = photo
      this.clear()
      return this.scale !== before
    }
    if (photo || seconds <= 0) return false
    const dt = Math.min(0.09, seconds)
    this.count++
    this.total += dt
    if (dt > 0.023) this.late++
    if (dt > 0.037) this.severe++
    if (this.total < 0.72 || this.count < 8) return false
    // A steady 30 Hz phone can have a display cap. Lower detail only when it misses the cadence.
    const slow = this.severe * 5 >= this.count || (this.severe >= 2 && this.total / this.count > 0.028)
    const fast = this.late <= 1 && this.total / this.count < 0.0185
    if (slow && this.level < scales.length - 1) {
      this.level++
      this.fast = 0
    } else if (this.level && fast) {
      if (++this.fast >= this.recoverAt) {
        this.level--
        // Wait longer before another upward step if the previous one did not hold.
        this.recoverAt = Math.min(16, this.recoverAt * 2)
        this.fast = 0
      }
    } else this.fast = 0
    this.total = this.count = this.late = this.severe = 0
    return this.scale !== before
  }
}
