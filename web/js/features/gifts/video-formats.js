// The success page can check support without loading the poster renderer.
export function videoFormats(audio = false) {
  if (!globalThis.HTMLCanvasElement?.prototype.captureStream || !globalThis.MediaRecorder?.isTypeSupported) return [];
  return [
    'video/mp4;codecs=avc1.42E028' + (audio ? ',mp4a.40.2' : ''),
    'video/webm;codecs=vp8' + (audio ? ',opus' : ''),
    'video/webm',
  ].filter(type => MediaRecorder.isTypeSupported(type));
}
