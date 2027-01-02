// Avoid building a temporary array of one-character strings for each recording.
export function decodeVoice(encoded: string) {
  const raw = atob(encoded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// The hybrid worker sends mono 16-bit PCM with a canonical 44-byte WAV header.
export function voiceChunk(bytes: Uint8Array, speed: number) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (bytes.length < 46 || bytes.length % 2 || view.getUint32(0) !== 0x52494646 ||
      view.getUint32(8) !== 0x57415645 || view.getUint32(36) !== 0x64617461 ||
      view.getUint32(40, true) !== bytes.length - 44 || view.getUint16(20,true) !== 1 ||
      view.getUint16(22,true) !== 1 || view.getUint16(34,true) !== 16)
    throw new Error("Unexpected audio format");
  const rate = view.getUint32(24,true);
  if (rate < 8000 || rate > 96000 || !(speed >= 0.75 && speed <= 1.5))
    throw new Error("Unexpected audio rate");
  if (speed === 1) return bytes;
  const input = new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length-44)/2);
  const hop = Math.round(rate * .02);
  if (input.length < hop * 3) return bytes;
  const length = Math.round(input.length / speed);
  const out = new Uint8Array(44 + length * 2);
  out.set(bytes.subarray(0,44));
  const samples = new Int16Array(out.buffer,44);
  samples.set(input.subarray(0,hop*2));

  // Waveform-similarity overlap-add. Align each 40 ms frame to the existing
  // waveform before crossfading so changing tempo preserves the voice pitch.
  const radius = Math.floor(hop / 2);
  for (let pos = hop; pos + hop < length; pos += hop) {
    const count = Math.min(2*hop, length-pos);
    const target = Math.min(input.length-count, Math.round(pos*speed));
    let best = target, score = -Infinity;
    for (let offset = Math.max(0,target-radius); offset <= Math.min(input.length-count,target+radius); offset++) {
      let dot = 0, energy = 1;
      for (let j=0; j<hop; j+=6) {
        const x = input[offset+j];
        dot += samples[pos+j]*x;
        energy += x*x;
      }
      const similarity = dot / Math.sqrt(energy);
      if (similarity > score) { score = similarity; best = offset; }
    }
    for (let j=0; j<hop; j++) {
      const mix = j/hop;
      samples[pos+j] = Math.round(samples[pos+j]*(1-mix) + input[best+j]*mix);
    }
    samples.set(input.subarray(best+hop,best+count),pos+hop);
  }
  const header = new DataView(out.buffer);
  header.setUint32(4,out.length-8,true);
  header.setUint32(40,out.length-44,true);
  return out;
}

export function recording(parts: Uint8Array[]) {
  if (!parts.length) throw new Error("No audio to download");
  if (parts.length === 1) return new Blob([parts[0] as BlobPart], {type:"audio/wav"});
  const header = new Uint8Array(parts[0].subarray(0,44));
  const view = new DataView(header.buffer);
  const gap = new Uint8Array(Math.round(view.getUint32(24,true)*.12)*2);
  const chunks = parts.flatMap((part,i) => i ? [gap,part.subarray(44)] : [part.subarray(44)]);
  const size = chunks.reduce((total,chunk)=>total+chunk.length,0);
  view.setUint32(4,size+36,true);
  view.setUint32(40,size,true);
  return new Blob([header,...chunks] as BlobPart[],{type:"audio/wav"});
}
