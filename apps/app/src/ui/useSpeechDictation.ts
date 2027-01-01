import { useEffect, useRef, useState } from 'react';
import { AgentTranscribeResponse, ApiRoutes, type AgentTranscribeBody } from '@tacker/shared';
import { ApiError, apiRequest } from '../api/client';
import {
  bytesToBase64,
  encodeWavPcm16,
  joinSpeech,
  mergeFloat32,
  rmsLevel,
} from './pcmWav';

const CHUNK_MS = 2000;
const MIN_FLUSH_MS = 350;
const SILENCE_RMS = 0.008;

const CAPTURE_WORKLET = `
class TackerCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel);
    return true;
  }
}
registerProcessor('tacker-capture', TackerCaptureProcessor);
`;

export function speechDictationSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof AudioContext !== 'undefined'
  );
}

async function transcribeChunk(
  connectionId: string,
  model: string,
  audioBase64: string,
): Promise<string> {
  const body: AgentTranscribeBody = {
    connectionId,
    model,
    mimeType: 'audio/wav',
    audioBase64,
  };
  const result = await apiRequest(ApiRoutes.agent.transcribe, AgentTranscribeResponse, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return result.text;
}

export function useSpeechDictation({
  value,
  onChange,
  disabled,
  connectionId,
  model,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  connectionId?: string | null;
  model?: string | null;
}) {
  const [supported] = useState(() => speechDictationSupported());
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<'denied' | 'failed' | 'needConnect' | 'noCredits' | null>(
    null,
  );
  const [detail, setDetail] = useState<string | null>(null);
  const listeningRef = useRef(false);
  const connectionRef = useRef(connectionId ?? null);
  const modelRef = useRef(model ?? null);
  const baseRef = useRef('');
  const committedRef = useRef('');
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteRef = useRef<GainNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const chunkTimerRef = useRef<number | null>(null);
  const queueRef = useRef(Promise.resolve());
  const generationRef = useRef(0);
  onChangeRef.current = onChange;
  valueRef.current = value;
  connectionRef.current = connectionId ?? null;
  modelRef.current = model ?? null;

  const publish = () => {
    onChangeRef.current(joinSpeech(baseRef.current, committedRef.current));
  };

  const stopTracks = () => {
    if (chunkTimerRef.current !== null) {
      window.clearInterval(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    workletRef.current?.port.close();
    workletRef.current?.disconnect();
    sourceRef.current?.disconnect();
    muteRef.current?.disconnect();
    workletRef.current = null;
    sourceRef.current = null;
    muteRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const context = contextRef.current;
    contextRef.current = null;
    if (context) void context.close();
  };

  const enqueueChunk = (samples: Float32Array, sampleRate: number, generation: number) => {
    if (samples.length === 0) return;
    const durationMs = (samples.length / sampleRate) * 1000;
    if (durationMs < MIN_FLUSH_MS) return;
    if (rmsLevel(samples) < SILENCE_RMS) return;
    const connectionId = connectionRef.current;
    const model = modelRef.current;
    if (!connectionId || !model) {
      setError('needConnect');
      listeningRef.current = false;
      setListening(false);
      stopTracks();
      return;
    }
    const audioBase64 = bytesToBase64(encodeWavPcm16(samples, sampleRate));
    queueRef.current = queueRef.current
      .then(async () => {
        if (generation !== generationRef.current) return;
        const text = await transcribeChunk(connectionId, model, audioBase64);
        if (generation !== generationRef.current) return;
        if (!text) return;
        committedRef.current = joinSpeech(committedRef.current, text);
        publish();
      })
      .catch((caught: unknown) => {
        if (generation !== generationRef.current) return;
        if (caught instanceof ApiError) setDetail(caught.message);
        if (caught instanceof ApiError && caught.code === 'AGENT_NOT_CONNECTED') {
          setError('needConnect');
        } else if (
          caught instanceof ApiError &&
          (/credit/i.test(caught.message) || /quota/i.test(caught.message))
        ) {
          setError('noCredits');
        } else {
          setError('failed');
        }
        listeningRef.current = false;
        setListening(false);
        stopTracks();
      });
  };

  const takeChunk = (sampleRate: number, generation: number) => {
    const samples = mergeFloat32(chunksRef.current);
    chunksRef.current = [];
    enqueueChunk(samples, sampleRate, generation);
  };

  const stop = (flush = true) => {
    if (!listeningRef.current && !streamRef.current) {
      setListening(false);
      return;
    }
    listeningRef.current = false;
    setListening(false);
    const sampleRate = contextRef.current?.sampleRate ?? 48_000;
    if (flush) {
      takeChunk(sampleRate, generationRef.current);
    } else {
      generationRef.current += 1;
      chunksRef.current = [];
    }
    stopTracks();
  };

  useEffect(() => {
    if (disabled && listeningRef.current) stop(false);
  }, [disabled]);

  useEffect(() => {
    return () => {
      listeningRef.current = false;
      generationRef.current += 1;
      stopTracks();
    };
  }, []);

  const start = async () => {
    if (!supported || disabled) return;
    setError(null);
    setDetail(null);
    if (!connectionRef.current || !modelRef.current) {
      setError('needConnect');
      return;
    }
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const context = new AudioContext();
      await context.resume();
      const workletUrl = URL.createObjectURL(
        new Blob([CAPTURE_WORKLET], { type: 'application/javascript' }),
      );
      try {
        await context.audioWorklet.addModule(workletUrl);
      } finally {
        URL.revokeObjectURL(workletUrl);
      }
      const source = context.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(context, 'tacker-capture');
      const mute = context.createGain();
      mute.gain.value = 0;
      worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (!listeningRef.current || generation !== generationRef.current) return;
        chunksRef.current.push(new Float32Array(event.data));
      };
      source.connect(worklet);
      worklet.connect(mute);
      mute.connect(context.destination);
      streamRef.current = stream;
      contextRef.current = context;
      sourceRef.current = source;
      workletRef.current = worklet;
      muteRef.current = mute;
      chunksRef.current = [];
      baseRef.current = valueRef.current;
      committedRef.current = '';
      listeningRef.current = true;
      setListening(true);
      chunkTimerRef.current = window.setInterval(() => {
        if (!listeningRef.current) return;
        takeChunk(context.sampleRate, generation);
      }, CHUNK_MS);
    } catch (caught) {
      stopTracks();
      listeningRef.current = false;
      setListening(false);
      const denied =
        caught instanceof DOMException &&
        (caught.name === 'NotAllowedError' || caught.name === 'SecurityError');
      setError(denied ? 'denied' : 'failed');
    }
  };

  const toggle = () => {
    if (listeningRef.current) stop(true);
    else void start();
  };

  return { supported, listening, error, detail, toggle, stop };
}
