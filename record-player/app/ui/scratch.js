/* Plays the song under the needle wherever the hand takes it, forward or backward, at the speed it is moved. */
class Scratch extends AudioWorkletProcessor {
  constructor() { super(); this.buf = null; this.pos = 0; this.to = 0; this.rate = 0; this.gain = 0; this.on = false; this.n = 0; this.port.onmessage = e => { const d = e.data; if (d.buf) { this.buf = d.buf; this.ratio = d.rate / sampleRate; this.sr = d.rate; } if (d.clear) { this.buf = null; this.on = false; } if (d.at !== undefined) { this.pos = this.to = d.at * (this.sr || sampleRate); this.rate = d.speed || 0; } if (d.to !== undefined) this.to = d.to * (this.sr || sampleRate); if (d.on !== undefined) this.on = d.on; }; }
  process(inputs, outputs) {
    const o = outputs[0], L = o[0], R = o[1] || o[0], b = this.buf; if (!b || (!this.on && this.gain < 0.001)) { L.fill(0); R.fill(0); this.gain = 0; return true; }
    const l = b[0], r = b[1] || b[0], end = l.length - 2, reach = this.sr * 0.055;
    for (let i = 0; i < L.length; i++) {
      const want = Math.max(-6, Math.min(6, (this.to - this.pos) / reach * this.ratio)); this.rate += (want - this.rate) * 0.0035; this.pos += this.rate * this.ratio; if (this.pos < 0) { this.pos = 0; this.rate = 0; } if (this.pos > end) { this.pos = end; this.rate = 0; }
      const loud = this.on ? Math.min(1, Math.abs(this.rate) * 4) : 0; this.gain += (loud - this.gain) * 0.004; const k = this.pos | 0, f = this.pos - k; L[i] = (l[k] + (l[k + 1] - l[k]) * f) * this.gain; R[i] = (r[k] + (r[k + 1] - r[k]) * f) * this.gain;
    }
    if (++this.n % 12 === 0) this.port.postMessage({ rate: this.rate, pos: this.pos / this.sr, gain: this.gain }); return true;
  }
}
registerProcessor('scratch', Scratch);
