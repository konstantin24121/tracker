import { useEffect, useRef, useState } from 'react';

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function speechRecognitionCtor(): SpeechRecognitionCtor | null {
  const host = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

function joinSpeech(base: string, spoken: string): string {
  const next = spoken.replace(/^\s+/, '');
  if (!next) return base;
  if (!base) return next;
  if (/\s$/.test(base)) return `${base}${next}`;
  return `${base} ${next}`;
}

function readSession(results: ArrayLike<SpeechRecognitionResultLike>): {
  finals: string;
  interim: string;
} {
  let finals = '';
  let interim = '';
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    if (!result) continue;
    const transcript = result[0]?.transcript ?? '';
    if (result.isFinal) finals = joinSpeech(finals, transcript);
    else interim = joinSpeech(interim, transcript);
  }
  return { finals, interim };
}

export function speechDictationSupported(): boolean {
  return typeof window !== 'undefined' && speechRecognitionCtor() !== null;
}

export function useSpeechDictation({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<'denied' | 'failed' | null>(null);
  const [supported] = useState(() => speechDictationSupported());
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningRef = useRef(false);
  const baseRef = useRef('');
  const committedRef = useRef('');
  const sessionFinalRef = useRef('');
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);
  onChangeRef.current = onChange;
  valueRef.current = value;

  const stop = () => {
    listeningRef.current = false;
    setListening(false);
    recognitionRef.current?.stop();
  };

  const fail = (next: 'denied' | 'failed') => {
    listeningRef.current = false;
    setListening(false);
    setError(next);
  };

  useEffect(() => {
    if (disabled && listeningRef.current) stop();
  }, [disabled]);

  useEffect(() => {
    return () => {
      listeningRef.current = false;
      recognitionRef.current?.abort();
    };
  }, []);

  const start = () => {
    const Ctor = speechRecognitionCtor();
    if (!Ctor || disabled) return;
    setError(null);
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';
    baseRef.current = valueRef.current;
    committedRef.current = '';
    sessionFinalRef.current = '';
    recognition.onresult = (event) => {
      const session = readSession(event.results);
      sessionFinalRef.current = session.finals;
      const spoken = joinSpeech(joinSpeech(committedRef.current, session.finals), session.interim);
      onChangeRef.current(joinSpeech(baseRef.current, spoken));
    };
    recognition.onerror = (event) => {
      if (event.error === 'aborted' || event.error === 'no-speech') return;
      const denied = event.error === 'not-allowed' || event.error === 'service-not-allowed';
      fail(denied ? 'denied' : 'failed');
    };
    recognition.onend = () => {
      committedRef.current = joinSpeech(committedRef.current, sessionFinalRef.current);
      sessionFinalRef.current = '';
      if (!listeningRef.current) {
        setListening(false);
        return;
      }
      try {
        recognition.start();
      } catch {
        fail('failed');
      }
    };
    recognitionRef.current = recognition;
    listeningRef.current = true;
    setListening(true);
    try {
      recognition.start();
    } catch {
      fail('failed');
    }
  };

  const toggle = () => {
    if (listeningRef.current) stop();
    else start();
  };

  return { supported, listening, error, toggle, stop };
}
