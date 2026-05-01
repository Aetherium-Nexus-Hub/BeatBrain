/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  Mic, 
  Sparkles, 
  Plus, 
  Layers, 
  Loader2, 
  Volume2, 
  Music, 
  Drum, 
  Wand2, 
  Timer, 
  Settings2,
  Trash2,
  Zap,
  SlidersHorizontal
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { engine, Track } from './lib/engine';
import { generatePattern, generateClip } from './lib/ai';
import * as Tone from 'tone';

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentTime, setCurrentTime] = useState('00:00.00');
  const [lyriaAudio, setLyriaAudio] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    // Sync time
    const updateTime = () => {
      setCurrentTime(engine.formatTime(engine.currentTime));
      timerRef.current = requestAnimationFrame(updateTime);
    };
    updateTime();
    return () => {
      if (timerRef.current) cancelAnimationFrame(timerRef.current);
    };
  }, []);

  const handleStart = async () => {
    await engine.init();
    if (isPlaying) {
      engine.pause();
    } else {
      engine.play();
    }
    setIsPlaying(!isPlaying);
  };

  const addTrack = (type: 'synth' | 'drum') => {
    const id = Math.random().toString(36).substr(2, 9);
    const newTrack = engine.createTrack(id, `${type === 'synth' ? 'Synth' : 'Drum'} ${tracks.length + 1}`, type);
    setTracks([...tracks, newTrack]);
    setSelectedTrackId(id);
  };

  const handleAIMelody = async () => {
    if (!selectedTrackId) return;
    const track = tracks.find(t => t.id === selectedTrackId);
    if (!track) return;

    setIsGenerating(true);
    try {
      const pattern = await generatePattern('Melodic Techno', 'Ethereal');
      engine.addClipToTrack(selectedTrackId, pattern.notes);
      setTracks([...tracks]); // Refresh state to show new clip
    } catch (error) {
      console.error('AI Melody Error:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAILyria = async () => {
    setIsGenerating(true);
    try {
      const { audioUrl } = await generateClip('Generate a 30-second futuristic ambient track with deep bass and shimmering synth arpeggios.');
      setLyriaAudio(audioUrl);
    } catch (error) {
      console.error('Lyria Error:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="h-screen bg-daw-bg text-zinc-100 flex flex-col font-sans overflow-hidden">
      {/* Top Header / Transport Area */}
      <header className="h-16 border-b border-daw-border flex items-center justify-between px-6 bg-daw-bg/80 backdrop-blur-md z-10">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-zinc-900 px-3 py-1.5 rounded-lg border border-daw-border shadow-inner">
            <Zap size={16} className="text-indigo-400 fill-indigo-400/20" />
            <h1 className="text-sm font-bold tracking-tighter uppercase text-zinc-400">BeatBrain AI</h1>
          </div>
          <div className="h-4 w-[1px] bg-daw-border mx-2" />
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Tempo</span>
              <input 
                type="number" 
                value={bpm} 
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  setBpm(val);
                  engine.bpm = val;
                }}
                className="bg-transparent text-lg font-mono w-12 text-center focus:outline-none focus:text-indigo-400"
              />
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Position</span>
              <span className="text-lg font-mono text-indigo-300 tabular-nums">{currentTime}</span>
            </div>
          </div>
        </div>

        <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-3">
          <button 
            onClick={() => engine.stop()}
            className="p-3 rounded-full hover:bg-zinc-800 transition-colors text-zinc-400"
          >
            <div className="w-3 h-3 bg-current rounded-sm" />
          </button>
          <button 
            onClick={handleStart}
            className={`w-12 h-12 flex items-center justify-center rounded-full shadow-lg transition-all transform active:scale-95 ${
              isPlaying ? 'bg-indigo-500 text-white shadow-indigo-500/20 glow' : 'bg-zinc-100 text-zinc-950'
            }`}
          >
            {isPlaying ? <Pause size={24} /> : <Play size={24} className="ml-1" />}
          </button>
          <button className="p-3 rounded-full hover:bg-zinc-800 transition-colors text-zinc-500 hover:text-red-500">
            <Mic size={22} />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button 
            onClick={handleAILyria}
            disabled={isGenerating}
            className="flex items-center gap-2 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-400 px-4 py-2 rounded-full border border-indigo-500/30 font-medium text-sm transition-all"
          >
            {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            <span>Ask Gemini</span>
          </button>
          <button className="p-2 text-zinc-400 hover:text-white transition-colors">
            <Settings2 size={20} />
          </button>
        </div>
      </header>

      {/* Main Content Split View */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar: Track Controls */}
        <aside className="w-80 border-r border-daw-border bg-daw-bg flex flex-col">
          <div className="p-4 border-b border-daw-border flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-500">Tracks</span>
            <div className="flex gap-1">
              <button 
                onClick={() => addTrack('synth')}
                className="p-1.5 hover:bg-zinc-800 rounded text-zinc-400 border border-transparent hover:border-daw-border transition-all"
                title="Add Synth Track"
              >
                <Music size={14} />
              </button>
              <button 
                onClick={() => addTrack('drum')}
                className="p-1.5 hover:bg-zinc-800 rounded text-zinc-400 border border-transparent hover:border-daw-border transition-all"
                title="Add Drum Track"
              >
                <Drum size={14} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            <AnimatePresence>
              {tracks.map((track) => (
                <motion.div 
                  key={track.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  onClick={() => setSelectedTrackId(track.id)}
                  className={`p-3 rounded-lg border transition-all cursor-pointer group ${
                    selectedTrackId === track.id 
                    ? 'bg-zinc-800/80 border-indigo-500/50 shadow-lg' 
                    : 'bg-daw-track border-daw-border hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded ${track.type === 'synth' ? 'bg-indigo-500/10 text-indigo-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                        {track.type === 'synth' ? <Music size={14} /> : <Drum size={14} />}
                      </div>
                      <span className="text-sm font-semibold truncate">{track.name}</span>
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="p-1 text-zinc-500 hover:text-zinc-300"><Trash2 size={12} /></button>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-400 w-3/4 rounded-full" />
                    </div>
                    <Volume2 size={12} className="text-zinc-600" />
                  </div>
                  
                  {selectedTrackId === track.id && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      className="mt-3 pt-3 border-t border-zinc-700/50 space-y-4"
                    >
                      <div className="flex gap-2">
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleAIMelody(); }}
                          disabled={isGenerating}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[11px] font-bold uppercase transition-colors disabled:opacity-50"
                        >
                          {isGenerating ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
                          Gen MIDI
                        </button>
                      </div>

                      <div className="space-y-3 bg-zinc-900/50 p-2 rounded-lg border border-daw-border/50">
                        <div className="flex items-center gap-2 text-[10px] uppercase font-bold text-zinc-500 tracking-widest">
                          <SlidersHorizontal size={10} />
                          <span>Equalizer</span>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(['low', 'mid', 'high'] as const).map((band) => (
                            <div key={band} className="flex flex-col items-center gap-2 group/slider">
                              <div className="h-24 w-full bg-zinc-950 rounded-md border border-daw-border relative flex flex-col items-center justify-end p-1.5 overflow-hidden">
                                <input 
                                  type="range"
                                  min="-24"
                                  max="12"
                                  step="0.1"
                                  defaultValue={track.eq[band].value}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    track.eq[band].value = val;
                                    // Force component update for visual feedback
                                    setTracks([...tracks]);
                                  }}
                                  className="absolute inset-0 opacity-0 cursor-row-resize z-10 w-full h-full"
                                />
                                <div className="absolute inset-x-0 bottom-0 bg-indigo-500/10 border-t border-indigo-400/50 transition-all pointer-events-none"
                                  style={{ height: `${((track.eq[band].value + 24) / 36) * 100}%` }}
                                />
                                <div className="w-1 bg-zinc-800 h-full rounded-full relative pointer-events-none">
                                  <div 
                                    className="absolute bottom-0 w-full bg-indigo-400 rounded-full shadow-[0_0_8px_rgba(129,140,248,0.5)]"
                                    style={{ height: `${((track.eq[band].value + 24) / 36) * 100}%` }}
                                  />
                                </div>
                                <span className="absolute top-1 text-[8px] font-mono text-zinc-600 pointer-events-none group-hover/slider:text-indigo-400">
                                  {Math.round(track.eq[band].value)}dB
                                </span>
                              </div>
                              <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-tighter">{band}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {tracks.length === 0 && (
              <div className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-daw-border rounded-xl text-zinc-600 gap-3">
                <Plus size={24} />
                <p className="text-sm font-medium">Add a track to begin</p>
              </div>
            )}
          </div>
        </aside>

        {/* Workspace: Timeline & AI Preview */}
        <main className="flex-1 bg-zinc-950 flex flex-col relative overflow-hidden">
          {/* Rulers / Timeline Grid */}
          <div className="h-8 border-b border-daw-border bg-daw-bg/50 flex items-center relative overflow-hidden">
             {[...Array(64)].map((_, i) => (
               <div 
                 key={i} 
                 className={`absolute h-full flex items-center text-[9px] font-mono border-l border-zinc-800 ${i % 4 === 0 ? 'text-zinc-500 border-zinc-700' : 'text-transparent'}`} 
                 style={{ left: `${i * 100}px`, width: '100px' }}
               >
                 {Math.floor(i / 4) + 1}
               </div>
             ))}
          </div>

          <div className="flex-1 relative overflow-auto custom-scrollbar">
            {/* Grid Pattern */}
            <div className="absolute inset-x-0 top-0 bottom-0 pointer-events-none opacity-[0.05]" 
              style={{ 
                backgroundSize: '100px 100%', 
                backgroundImage: 'linear-gradient(to right, white 1px, transparent 1px)',
                width: '6400px'
              }} 
            />
            
            {/* Playhead */}
            <div 
              className="absolute top-0 bottom-0 w-[2px] bg-indigo-500 z-30 pointer-events-none shadow-[0_0_10px_rgba(99,102,241,0.8)]"
              style={{ left: `${engine.currentTime * 50}px` }}
            />

            {/* Track Lanes */}
            <div className="min-w-[6400px]">
              {tracks.map((track) => (
                <div key={track.id} className="h-24 border-b border-daw-border/30 relative bg-zinc-900/10 group">
                  <div className="absolute inset-y-0 left-0 w-full hover:bg-white/[0.02] transition-colors" />
                  
                  {/* Clips on this track */}
                  {track.clips.map((clip) => (
                    <motion.div
                      key={clip.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className={`absolute inset-y-2 rounded-md border shadow-lg cursor-move overflow-hidden ${
                        track.type === 'synth' 
                        ? 'bg-indigo-500/20 border-indigo-500/40' 
                        : 'bg-emerald-500/20 border-emerald-500/40'
                      }`}
                      style={{ 
                        left: `${clip.startTime * 50}px`, 
                        width: `${clip.duration * 50}px` 
                      }}
                    >
                      <div className="absolute inset-0 flex flex-col p-2">
                        <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-white/50 mb-1">
                          <span>{track.type} Clip</span>
                          <span>{clip.notes.length} Events</span>
                        </div>
                        {/* Mini Piano Roll Preview */}
                        <div className="flex-1 relative space-y-px opacity-30">
                          {clip.notes.slice(0, 5).map((n, i) => (
                            <div key={i} className="h-1 bg-white/40 rounded-full" style={{ 
                              width: '40%', 
                              marginLeft: `${(i * 15) % 60}%` 
                            }} />
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              ))}

              {tracks.length === 0 && !lyriaAudio && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-700">
                  <Layers size={64} strokeWidth={1} className="mb-4 opacity-20" />
                  <h2 className="text-lg font-semibold text-zinc-600">The canvas is silent</h2>
                  <p className="text-sm max-w-xs text-center mt-2 opacity-50">
                    Use the track list on the left to add instruments, or ask Gemini to generate an entire session.
                  </p>
                </div>
              )}
            </div>

            {/* AI Generated Clips View (Overlay/Floating) */}
            <AnimatePresence>
              {lyriaAudio && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mx-6 my-4 p-6 bg-indigo-600/10 border border-indigo-500/20 rounded-2xl relative group overflow-hidden backdrop-blur-xl z-20 shadow-2xl"
                >
                  <div className="absolute top-0 right-0 p-2">
                    <button onClick={() => setLyriaAudio(null)} className="p-1 hover:bg-zinc-800 rounded transition-colors text-zinc-500">
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0 shadow-lg glow">
                      <Music size={24} className="text-white" />
                    </div>
                    <div>
                      <h3 className="font-bold text-indigo-300 flex items-center gap-2">
                        Gemini Lyria Output
                        <span className="text-[10px] bg-indigo-500/20 px-1.5 py-0.5 rounded uppercase tracking-widest border border-indigo-500/30">AI Generated</span>
                      </h3>
                      <p className="text-sm text-zinc-400 mt-1 max-w-xl">
                        "Futuristic ambient track with deep bass and shimmering synth arpeggios."
                      </p>
                      <div className="mt-4 flex items-center gap-4">
                        <audio controls src={lyriaAudio} className="h-8 rounded-lg w-full max-w-md invert hue-rotate-180 opacity-80" />
                        <button className="px-4 py-1.5 bg-indigo-600 rounded text-xs font-bold uppercase transition-transform active:scale-95">
                          Import to Track
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>

      <style>{`
        .glow {
          box-shadow: 0 0 15px rgba(99, 102, 241, 0.4);
        }
        @keyframes scan {
          from { transform: translateX(-100%); }
          to { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
