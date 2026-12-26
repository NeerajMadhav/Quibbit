/** Runs on the audio thread: gathers microphone samples into small even blocks. */
class Recorder extends AudioWorkletProcessor {
  constructor() { super(); this.block = new Float32Array(1024); this.at = 0; }
  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (input) for (let i = 0; i < input.length; i++) { this.block[this.at++] = input[i]; if (this.at === this.block.length) { this.port.postMessage(this.block, [this.block.buffer]); this.block = new Float32Array(1024); this.at = 0; } }
    return true;
  }
}
registerProcessor('recorder', Recorder);
