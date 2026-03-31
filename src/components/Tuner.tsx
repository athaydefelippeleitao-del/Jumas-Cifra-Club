import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, MicOff, Volume2, Info, AlertCircle, ChevronDown, Hash, Play } from 'lucide-react';

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const TUNING_DATA = [
  { note: 'E2', name: 'Mi', freq: 82.41, string: 6 },
  { note: 'A2', name: 'Lá', freq: 110.00, string: 5 },
  { note: 'D3', name: 'Ré', freq: 146.83, string: 4 },
  { note: 'G3', name: 'Sol', freq: 196.00, string: 3 },
  { note: 'B3', name: 'Si', freq: 246.94, string: 2 },
  { note: 'E4', name: 'Mi', freq: 329.63, string: 1 },
];

export const Tuner: React.FC = () => {
  const [isListening, setIsListening] = useState(false);
  const [pitch, setPitch] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [cents, setCents] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [selectedString, setSelectedString] = useState<number | null>(null);
  const [mode, setMode] = useState<'chromatic' | 'string-by-string'>('string-by-string');

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const pitchHistoryRef = useRef<number[]>([]);
  const [isPlayingTone, setIsPlayingTone] = useState<number | null>(null);

  const startListening = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioContext;
      
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 4096; // Increased from 2048 for better precision
      source.connect(analyser);
      analyserRef.current = analyser;
      
      setIsListening(true);
      setError(null);
      updatePitch();
    } catch (err: any) {
      console.error('Error accessing microphone:', err);
      if (err.name === 'NotFoundError' || err.message?.includes('Requested device not found')) {
        setError('Nenhum microfone encontrado neste dispositivo.');
      } else if (err.name === 'NotAllowedError' || err.message?.includes('Permission denied')) {
        setError('Permissão negada para acessar o microfone.');
      } else {
        setError('Não foi possível acessar o microfone. Verifique as permissões.');
      }
    }
  };

  const stopListening = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextRef.current) {
      // Don't close if we are still playing tones
      if (!isPlayingTone) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    }
    setIsListening(false);
    setPitch(null);
    setNote(null);
    setCents(0);
  };

  const playNote = (freq: number, stringIdx: number) => {
    if (isPlayingTone === stringIdx) {
      stopNote();
      return;
    }

    stopNote();
    
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }

    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle'; // Smoother than square/saw
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    
    oscillatorRef.current = osc;
    gainNodeRef.current = gain;
    setIsPlayingTone(stringIdx);
  };

  const stopNote = () => {
    if (oscillatorRef.current && gainNodeRef.current) {
      const ctx = audioContextRef.current!;
      gainNodeRef.current.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);
      oscillatorRef.current.stop(ctx.currentTime + 0.15);
      oscillatorRef.current = null;
      gainNodeRef.current = null;
    }
    setIsPlayingTone(null);
  };

  const updatePitch = () => {
    if (!analyserRef.current) return;
    
    const bufferLength = analyserRef.current.fftSize;
    const buffer = new Float32Array(bufferLength);
    analyserRef.current.getFloatTimeDomainData(buffer);
    
    const autoCorrelatePitch = autoCorrelate(buffer, audioContextRef.current!.sampleRate);
    
    if (autoCorrelatePitch !== -1) {
      // Smoothing with Median Filter
      pitchHistoryRef.current.push(autoCorrelatePitch);
      if (pitchHistoryRef.current.length > 5) pitchHistoryRef.current.shift();
      
      const smoothedPitch = getMedian(pitchHistoryRef.current);
      setPitch(smoothedPitch);
      
      const { noteName, centsOff } = getNoteFromFrequency(smoothedPitch);
      setNote(noteName);
      setCents(centsOff);
    } else {
      // Clear history if no pitch detected to avoid "sticky" values
      pitchHistoryRef.current = [];
    }
    
    animationFrameRef.current = requestAnimationFrame(updatePitch);
  };

  const getMedian = (values: number[]) => {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  const applyHanningWindow = (buffer: Float32Array) => {
    for (let i = 0; i < buffer.length; i++) {
      buffer[i] *= 0.5 * (1 - Math.cos((2 * Math.PI * i) / (buffer.length - 1)));
    }
  };

  const autoCorrelate = (buffer: Float32Array, sampleRate: number) => {
    let size = buffer.length;
    
    // Apply Hanning Window to reduce spectral leakage
    const windowedBuffer = new Float32Array(buffer);
    applyHanningWindow(windowedBuffer);

    let rms = 0;
    for (let i = 0; i < size; i++) {
      rms += windowedBuffer[i] * windowedBuffer[i];
    }
    rms = Math.sqrt(rms / size);
    if (rms < 0.005) return -1;

    // Improved zero-crossing detection with windowed buffer
    let r1 = 0, r2 = size - 1, thres = 0.15;
    for (let i = 0; i < size / 2; i++) {
      if (Math.abs(windowedBuffer[i]) < thres) { r1 = i; break; }
    }
    for (let i = 1; i < size / 2; i++) {
      if (Math.abs(windowedBuffer[size - i]) < thres) { r2 = size - i; break; }
    }

    const buf = windowedBuffer.slice(r1, r2);
    size = buf.length;

    const c = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size - i; j++) {
        c[i] = c[i] + buf[j] * buf[j + i];
      }
    }

    let d = 0;
    while (c[d] > c[d + 1]) d++;
    let maxval = -1, maxpos = -1;
    for (let i = d; i < size; i++) {
      if (c[i] > maxval) {
        maxval = c[i];
        maxpos = i;
      }
    }
    let T0 = maxpos;

    // Improved Parabolic interpolation for sub-bin accuracy
    if (T0 > 0 && T0 < size - 1) {
      const x1 = c[T0 - 1], x2 = c[T0], x3 = c[T0 + 1];
      const a = (x1 + x3 - 2 * x2) / 2;
      const b = (x3 - x1) / 2;
      if (a !== 0) T0 = T0 - b / (2 * a);
    }

    const detectedFreq = sampleRate / T0;

    // Target Filtering for specific strings
    if (mode === 'string-by-string' && selectedString !== null) {
      const target = TUNING_DATA.find(s => s.string === selectedString);
      if (target) {
        // Only allow frequencies within ~2 semitons of target
        const minFreq = target.freq * Math.pow(2, -2.5 / 12);
        const maxFreq = target.freq * Math.pow(2, 2.5 / 12);
        if (detectedFreq < minFreq || detectedFreq > maxFreq) return -1;
      }
    }

    return detectedFreq;
  };

  const getNoteFromFrequency = (frequency: number) => {
    const noteNum = 12 * (Math.log(frequency / 440) / Math.log(2));
    const roundedNoteNum = Math.round(noteNum) + 69;
    const noteName = NOTES[roundedNoteNum % 12];
    const centsOff = Math.floor(1200 * (Math.log(frequency / (440 * Math.pow(2, (roundedNoteNum - 69) / 12))) / Math.log(2)));
    return { noteName, centsOff };
  };

  useEffect(() => {
    return () => {
      stopNote();
      stopListening();
    };
  }, []);

  const getTunerColor = () => {
    if (!isListening || note === null) return 'text-text-secondary/50';
    if (Math.abs(cents) < 5) return 'text-jumas-green';
    if (Math.abs(cents) < 15) return 'text-yellow-500';
    return 'text-red-500';
  };

  return (
    <div className="flex flex-col h-full bg-transparent text-text-primary overflow-hidden relative font-sans">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 bg-bg-secondary/50 backdrop-blur-md z-20 border-b border-border-color">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-full transition-colors ${isListening ? 'bg-jumas-green/20 text-jumas-green' : 'bg-bg-elevated text-text-secondary'}`}>
            <Mic size={20} />
          </div>
          <button 
            className="flex items-center gap-2 bg-bg-elevated hover:bg-bg-secondary px-4 py-2 rounded-xl transition-all text-text-primary"
            onClick={() => !isListening ? startListening() : stopListening()}
          >
            <span className="font-bold text-sm">Violão e Guitarra</span>
            <ChevronDown size={16} className="text-text-secondary" />
          </button>
        </div>
        <div className="flex items-center gap-3">
          {/* Buttons removed */}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 relative flex flex-col items-center justify-between overflow-hidden py-6 md:py-8">
        {/* Strings Visualization */}
        <div className="absolute inset-0 flex justify-center gap-6 sm:gap-8 md:gap-12 px-4 pointer-events-none">
          {TUNING_DATA.map((s, idx) => (
            <AnimatePresence key={idx}>
              {(mode === 'chromatic' || selectedString === s.string) && (
                <motion.div 
                  initial={{ opacity: 0, scaleY: 0 }}
                  animate={{ opacity: 1, scaleY: 1 }}
                  exit={{ opacity: 0, scaleY: 0 }}
                  transition={{ duration: 0.4, ease: "circOut" }}
                  className={`w-[1px] h-full bg-gradient-to-b from-border-color via-border-color/50 to-transparent relative origin-top ${selectedString === s.string ? 'bg-jumas-green/40 w-[2px]' : ''}`}
                >
                  {selectedString === s.string && (
                    <motion.div 
                      layoutId="string-glow"
                      className="absolute inset-0 bg-jumas-green/20 blur-sm"
                    />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          ))}
        </div>

        {/* Status Text */}
        <div className="flex-1 flex items-center justify-center relative z-10 w-full min-h-[150px]">
          <div className="text-center px-4">
            <AnimatePresence mode="wait">
              {error ? (
                <motion.div
                  key="error"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-red-500/10 text-red-500 p-4 rounded-xl max-w-sm mx-auto border border-red-500/20"
                >
                  <p className="font-bold mb-1">Erro no Microfone</p>
                  <p className="text-sm">{error}</p>
                </motion.div>
              ) : isListening && note ? (
                <motion.div
                  key="note"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-2 md:space-y-4"
                >
                  <div className={`text-7xl md:text-8xl font-black tracking-tighter transition-colors duration-200 ${getTunerColor()}`}>
                    {note}
                  </div>
                  <div className="text-xs md:text-sm font-bold text-text-secondary uppercase tracking-[0.2em]">
                    {pitch?.toFixed(1)} Hz
                  </div>
                </motion.div>
              ) : (
                <motion.p 
                  key="prompt"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-base sm:text-lg md:text-xl text-text-secondary font-medium"
                >
                  Escolha uma corda para afinar
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Bottom Section (Meter + Buttons) */}
        <div className="w-full flex flex-col items-center gap-8 md:gap-12 relative z-20 pb-2 md:pb-6">
          {/* Tuning Meter */}
          <div className="w-full max-w-md h-12 relative flex items-center justify-center px-6">
            {/* Meter Scale */}
            <div className="absolute inset-0 flex justify-between items-end px-2">
              {[...Array(21)].map((_, i) => (
                <div 
                  key={i} 
                  className={`w-0.5 rounded-full transition-all ${
                    i === 10 ? 'h-8 bg-text-secondary' : i % 5 === 0 ? 'h-5 bg-border-color' : 'h-3 bg-border-color/50'
                  }`} 
                />
              ))}
            </div>
            
            {/* Needle */}
            {isListening && note && (
              <motion.div 
                animate={{ x: `${(cents / 50) * 100}%` }}
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                className="absolute bottom-0 w-1 h-10 bg-jumas-green shadow-[0_0_15px_rgba(34,197,94,0.5)] z-20 rounded-full"
              />
            )}
          </div>

          {/* String Buttons */}
          <div className="flex justify-center gap-2 sm:gap-4 md:gap-6 px-2 w-full max-w-lg mx-auto">
            {TUNING_DATA.map((s) => (
              <div key={s.string} className="flex flex-col items-center gap-2 flex-1">
                <button
                  onClick={() => {
                    if (selectedString === s.string) {
                      playNote(s.freq, s.string);
                    } else {
                      setSelectedString(s.string);
                      if (!isListening) startListening();
                    }
                  }}
                  className={`relative w-10 h-14 sm:w-12 sm:h-16 md:w-14 md:h-20 flex items-center justify-center transition-all duration-300 group ${
                    selectedString === s.string ? 'scale-110' : 'hover:scale-105 opacity-70'
                  }`}
                >
                  {/* Teardrop Shape */}
                  <div className={`absolute inset-0 rounded-full rounded-tl-none rotate-45 border-2 transition-all duration-300 ${
                    selectedString === s.string 
                      ? 'bg-jumas-green/20 border-jumas-green shadow-[0_0_20px_rgba(34,197,94,0.3)]' 
                      : 'bg-bg-secondary border-border-color group-hover:border-text-secondary'
                  }`} />
                  
                  <div className="relative z-10 flex flex-col items-center">
                    <span className={`text-xs sm:text-sm md:text-base font-black transition-colors ${selectedString === s.string ? 'text-jumas-green' : 'text-text-secondary'}`}>
                      {s.note[0]}<sub className="text-[9px] sm:text-[10px]">{s.note[1]}</sub>
                    </span>
                    {selectedString === s.string && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className={`mt-0.5 ${isPlayingTone === s.string ? 'text-jumas-green' : 'text-text-secondary/40'}`}
                      >
                        <Volume2 size={12} fill={isPlayingTone === s.string ? 'currentColor' : 'none'} />
                      </motion.div>
                    )}
                  </div>
                </button>
                <span className={`text-[10px] sm:text-xs font-bold transition-colors ${selectedString === s.string ? 'text-jumas-green' : 'text-text-secondary'}`}>
                  {s.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="bg-bg-secondary/50 border-t border-border-color px-4 py-3 flex items-center justify-around z-30">
        <button 
          onClick={() => setMode('chromatic')}
          className={`flex flex-col items-center gap-1 transition-all ${mode === 'chromatic' ? 'text-jumas-green' : 'text-text-secondary hover:text-text-primary'}`}
        >
          <Hash size={20} />
          <span className="text-[10px] font-bold uppercase tracking-wider">Cromático</span>
        </button>
        <button 
          onClick={() => setMode('string-by-string')}
          className={`flex flex-col items-center gap-1 transition-all relative ${mode === 'string-by-string' ? 'text-jumas-green' : 'text-text-secondary hover:text-text-primary'}`}
        >
          <div className="flex gap-0.5">
            <div className="w-0.5 h-4 bg-current rounded-full" />
            <div className="w-0.5 h-4 bg-current rounded-full" />
            <div className="w-0.5 h-4 bg-current rounded-full" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider">Corda a corda</span>
          {mode === 'string-by-string' && (
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 flex gap-0.5">
              <div className="w-1 h-1 bg-jumas-green rounded-full" />
              <div className="w-1 h-1 bg-jumas-green rounded-full" />
              <div className="w-1 h-1 bg-jumas-green rounded-full" />
            </div>
          )}
        </button>
      </div>

      {error && (
        <div className="absolute top-24 left-4 right-4 z-50 flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-2xl text-sm font-medium backdrop-blur-md">
          <AlertCircle size={18} />
          {error}
        </div>
      )}
    </div>
  );
};

