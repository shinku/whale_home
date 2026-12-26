export type TSpeechRecognitionResultEvent = Event & {
  results: SpeechRecognitionResultList;
  resultIndex: number;
};

export type TSpeechRecognitionErrorEvent = Event & {
  error: string;
  message?: string;
};

export type TSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onend: ((event: Event) => void) | null;
  onerror: ((event: TSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: TSpeechRecognitionResultEvent) => void) | null;
  onstart: ((event: Event) => void) | null;
  abort: () => void;
  start: () => void;
  stop: () => void;
};

export type TSpeechRecognitionConstructor = new () => TSpeechRecognition;

type TSpeechRecognitionWindow = Window & {
  SpeechRecognition?: TSpeechRecognitionConstructor;
  webkitSpeechRecognition?: TSpeechRecognitionConstructor;
};

export const getSpeechRecognitionConstructor = () => {
  if (typeof window === "undefined") return null;

  const speechWindow = window as TSpeechRecognitionWindow;
  return (
    speechWindow.SpeechRecognition ??
    speechWindow.webkitSpeechRecognition ??
    null
  );
};

export const isSpeechRecognitionSupported = () =>
  Boolean(getSpeechRecognitionConstructor());

export const getSpeechRecognitionTranscript = (
  results: SpeechRecognitionResultList,
) => {
  const parts: string[] = [];

  for (let index = 0; index < results.length; index += 1) {
    const transcript = results[index]?.[0]?.transcript.trim();
    if (transcript) parts.push(transcript);
  }

  return parts.join(" ");
};
