/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  Mic, 
  Sparkles, 
  Plus, 
  Layers, 
  Loader2, 
  MousePointer2, 
  Pencil, 
  Scissors,
  Volume2, 
  Music, 
  Drum, 
  Wand2, 
  Timer, 
  Settings2,
  Trash2,
  Zap,
  SlidersHorizontal,
  RotateCcw,
  Download
} from 'lucide-react';
import { motion, AnimatePresence, useMotionValue } from 'motion/react';
import { engine, Track, Clip } from './lib/engine';
import { 
  generatePattern, 
  generateClip, 
  generateArrangement, 
  generateEQSettings, 
  generateDrumPattern, 
  generateContinuation,
  ContinuationSuggestion
} from './lib/ai';
import * as Tone from 'tone';

const exportToJSON = (clip: Clip) => {
  const data = JSON.stringify(clip.notes, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `drum-pattern-${clip.id}.json`;
  a.click();
  URL.revokeObjectURL(url);
};

const getSectionColor = (name: string) => {
  const n = name.toLowerCase();
  if (n.includes('intro')) return 'rgba(129, 140, 248, 0.1)'; // Indigo
  if (n.includes('verse')) return 'rgba(16, 185, 129, 0.05)'; // Emerald
  if (n.includes('chorus')) return 'rgba(239, 68, 68, 0.08)'; // Red
  if (n.includes('outro')) return 'rgba(245, 158, 11, 0.05)'; // Amber
  return 'rgba(107, 114, 128, 0.05)'; // Gray
};

const getSectionTextAndBorder = (name: string) => {
  const n = name.toLowerCase();
  if (n.includes('intro')) return { text: 'text-indigo-400', border: 'border-indigo-500/40', bg: 'bg-indigo-500/20' };
  if (n.includes('verse')) return { text: 'text-emerald-400', border: 'border-emerald-500/40', bg: 'bg-emerald-500/20' };
  if (n.includes('chorus')) return { text: 'text-red-400', border: 'border-red-500/40', bg: 'bg-red-500/20' };
  if (n.includes('outro')) return { text: 'text-amber-400', border: 'border-amber-500/40', bg: 'bg-amber-500/20' };
  return { text: 'text-zinc-400', border: 'border-zinc-500/40', bg: 'bg-zinc-500/20' };
};

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentTime, setCurrentTime] = useState('00:00.00');
  const [lyriaAudio, setLyriaAudio] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<'select' | 'pencil' | 'scissors'>('select');
  const [sections, setSections] = useState<{ name: string; start: number; duration: number }[]>([]);
  const [activePanel, setActivePanel] = useState<'tracks' | 'timeline'>('timeline');
  const [arrangementOptions, setArrangementOptions] = useState({
    targetDuration: 60,
    preferences: 'Dynamic structure with 2 choruses',
    genre: 'Futuristic Cyberpunk'
  });
  const [drumOptions, setDrumOptions] = useState({
    genre: 'Techno',
    complexity: 'moderate' as 'simple' | 'moderate' | 'complex',
    type: 'loop' as 'loop' | 'fill' | 'variation'
  });
  const [showAIConfig, setShowAIConfig] = useState(false);
  const [showDrumConfig, setShowDrumConfig] = useState(false);

  // AI Continuation State
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [continuationStyle, setContinuationStyle] = useState('Melodic Techno');
  const [continuationComplexity, setContinuationComplexity] = useState<'simple' | 'moderate' | 'complex'>('moderate');
  const [continuationType, setContinuationType] = useState<'melody' | 'chords' | 'mixed'>('melody');
  const [continuationPrompt, setContinuationPrompt] = useState('');
  const [suggestions, setSuggestions] = useState<ContinuationSuggestion[]>([]);
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const playlistRef = useRef<HTMLDivElement>(null);
  const previewNotesTimeoutRef = useRef<number[]>([]);

  useEffect(() => {
    // Sync time
    const updateTime = () => {
      setCurrentTime(engine.formatTime(engine.currentTime));
      timerRef.current = requestAnimationFrame(updateTime);
    };
    updateTime();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleStart();
      }
      if (e.key.toLowerCase() === 'v') setActiveTool('select');
      if (e.key.toLowerCase() === 'p') setActiveTool('pencil');
      if (e.key.toLowerCase() === 's') setActiveTool('scissors');
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (timerRef.current) cancelAnimationFrame(timerRef.current);
      window.removeEventListener('keydown', handleKeyDown);
      previewNotesTimeoutRef.current.forEach(id => clearTimeout(id));
    };
  }, [isPlaying]); // Need isPlaying in deps or use refs for current state

  useEffect(() => {
    const playlist = playlistRef.current;
    if (!playlist) return;
    
    const handleScroll = () => {
      const ruler = document.getElementById('timeline-ruler');
      if (ruler) {
        ruler.scrollLeft = playlist.scrollLeft;
      }
    };
    
    playlist.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      playlist.removeEventListener('scroll', handleScroll);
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

  const handleLaneClick = (e: React.MouseEvent, trackId: string) => {
    if (activeTool !== 'pencil') return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left + e.currentTarget.scrollLeft;
    const startTime = (x - 96) / 50; // Offset by 96px track header
    if (startTime < 0) return;
    
    // Create a basic 1-bar pattern (4 quarter notes) if it's a synth
    const track = tracks.find(t => t.id === trackId);
    let notes: Clip['notes'] = [];
    if (track?.type === 'synth') {
      notes = [
        { note: 'C4', time: '0:0:0', duration: '4n' },
        { note: 'E4', time: '0:1:0', duration: '4n' },
        { note: 'G4', time: '0:2:0', duration: '4n' },
        { note: 'C5', time: '0:3:0', duration: '4n' },
      ];
    } else {
      notes = [
        { note: 'C2', time: '0:0:0', duration: '4n' },
        { note: 'C2', time: '0:1:0', duration: '4n' },
        { note: 'C2', time: '0:2:0', duration: '4n' },
        { note: 'C2', time: '0:3:0', duration: '4n' },
      ];
    }

    engine.addClipToTrack(trackId, notes, startTime);
    setTracks([...tracks]);
  };

  const deleteClip = (trackId: string, clipId: string) => {
    engine.removeClip(trackId, clipId);
    setTracks([...tracks]);
  };

  const handleAIDrums = async () => {
    if (!selectedTrackId) return;
    const track = tracks.find(t => t.id === selectedTrackId);
    if (!track || track.type !== 'drum') {
      alert('Please select a drum track first.');
      return;
    }

    setIsGenerating(true);
    try {
      const pattern = await generateDrumPattern(drumOptions.genre, drumOptions.complexity, bpm, drumOptions.type);
      engine.addClipToTrack(selectedTrackId, pattern.notes);
      setTracks([...tracks]);
    } catch (error) {
      console.error('Drum Pattern Error:', error);
    } finally {
      setIsGenerating(false);
    }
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

  const handleContinuation = async () => {
    if (!selectedTrackId || !selectedClipId) {
      alert('Please select a musical clip from the timeline first!');
      return;
    }
    const track = tracks.find(t => t.id === selectedTrackId);
    if (!track) return;
    const clip = track.clips.find(c => c.id === selectedClipId);
    if (!clip) return;

    if (clip.notes.length === 0) {
      alert('Selected clip has no notes. Please write some notes first or select a preset to continue!');
      return;
    }

    setIsGenerating(true);
    setSuggestions([]);
    try {
      const result = await generateContinuation(
        clip.notes,
        continuationStyle,
        continuationComplexity,
        bpm,
        continuationType,
        continuationPrompt
      );
      setSuggestions(result.suggestions || []);
    } catch (error) {
      console.error('AI Continuation Error:', error);
      alert('Could not generate continuations. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const stopPreview = () => {
    previewNotesTimeoutRef.current.forEach(id => clearTimeout(id));
    previewNotesTimeoutRef.current = [];
    setPreviewingId(null);
  };

  const handlePreviewSuggestion = (suggestionId: string, notes: { note: string; time: string; duration: string }[]) => {
    stopPreview();
    
    const track = tracks.find(t => t.id === selectedTrackId);
    if (!track) return;
    
    setPreviewingId(suggestionId);
    
    notes.forEach(n => {
      try {
        const relativeSeconds = Tone.Time(n.time).toSeconds();
        const timeoutId = window.setTimeout(() => {
          track.instrument.triggerAttackRelease(n.note, n.duration);
        }, relativeSeconds * 1000);
        previewNotesTimeoutRef.current.push(timeoutId);
      } catch (err) {
        console.error("Preview note trigger error:", err);
      }
    });

    let maxTime = 2;
    try {
      const times = notes.map(n => Tone.Time(n.time).toSeconds() + Tone.Time(n.duration).toSeconds());
      if (times.length > 0) {
        maxTime = Math.max(...times);
      }
    } catch (e) {}
    
    const finishTimeoutId = window.setTimeout(() => {
      setPreviewingId(null);
    }, (maxTime + 0.1) * 1000);
    previewNotesTimeoutRef.current.push(finishTimeoutId);
  };

  const handleApplySuggestion = (suggestionNotes: { note: string; time: string; duration: string }[], method: 'append' | 'replace') => {
    if (!selectedTrackId || !selectedClipId) return;
    
    const track = tracks.find(t => t.id === selectedTrackId);
    if (!track) return;
    
    const clip = track.clips.find(c => c.id === selectedClipId);
    if (!clip) return;
    
    if (method === 'replace') {
      clip.notes = [...suggestionNotes];
      if (clip.part) {
        clip.part.dispose();
      }
      clip.part = new Tone.Part((time, value) => {
        track.instrument.triggerAttackRelease(value.note, value.duration, time);
      }, clip.notes.map(n => ({ time: n.time, note: n.note, duration: n.duration })));
      clip.part.start(clip.startTime);
      setTracks([...tracks]);
    } else {
      const newStartTime = clip.startTime + clip.duration;
      engine.addClipToTrack(selectedTrackId, suggestionNotes, newStartTime);
      setTracks([...tracks]);
    }
    
    stopPreview();
    setSuggestions([]);
  };

  const handleResetSession = () => {
    if (confirm('Clear entire project? This cannot be undone.')) {
      engine.reset();
      setTracks([]);
      setSections([]);
      setSelectedTrackId(null);
      setSelectedClipId(null);
      setSuggestions([]);
      setLyriaAudio(null);
      setIsPlaying(false);
    }
  };

  const handleResetEQ = () => {
    if (!selectedTrackId) return;
    const track = tracks.find(t => t.id === selectedTrackId);
    if (!track) return;
    track.eq.low.value = 0;
    track.eq.mid.value = 0;
    track.eq.high.value = 0;
    setTracks([...tracks]);
  };

  const handleAIArrange = async () => {
    setIsGenerating(true);
    try {
      await engine.init();
      
      let currentTracks = [...tracks];
      if (currentTracks.length === 0) {
        // Create initial tracks synchronously in the engine
        const dId = Math.random().toString(36).substr(2, 9);
        const sId1 = Math.random().toString(36).substr(2, 9);
        const sId2 = Math.random().toString(36).substr(2, 9);
        
        currentTracks = [
          engine.createTrack(dId, 'Beat AI', 'drum'),
          engine.createTrack(sId1, 'Bass AI', 'synth'),
          engine.createTrack(sId2, 'Lead AI', 'synth'),
        ];
      }

      const trackData = currentTracks.map(t => ({ id: t.id, type: t.type }));
      const arrangement = await generateArrangement(arrangementOptions.genre, trackData, {
        targetDuration: arrangementOptions.targetDuration,
        preferences: arrangementOptions.preferences
      });
      
      engine.clearAllClips();
      arrangement.clips.forEach(c => {
        engine.addClipToTrack(c.trackId, c.notes || [
          { note: 'C4', time: '0:0:0', duration: '4n' },
          { note: 'G4', time: '0:1:0', duration: '4n' },
        ], c.startTime);
      });

      setSections(arrangement.sections);
      setTracks([...currentTracks]);
    } catch (error) {
      console.error('Arrangement Error:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSmartEQ = async () => {
    if (!selectedTrackId) return;
    const track = tracks.find(t => t.id === selectedTrackId);
    if (!track) return;

    setIsGenerating(true);
    try {
      const settings = await generateEQSettings(track.name, track.type);
      track.eq.low.value = settings.low;
      track.eq.mid.value = settings.mid;
      track.eq.high.value = settings.high;
      setTracks([...tracks]);
    } catch (error) {
      console.error('Smart EQ Error:', error);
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
      <header className="min-h-[4rem] border-b border-daw-border flex flex-col md:flex-row items-center justify-between px-4 md:px-6 py-3 md:py-0 bg-daw-bg/80 backdrop-blur-md z-10 gap-3 md:gap-0 relative shrink-0">
        <div className="flex items-center justify-between w-full md:w-auto gap-3">
          <div className="flex items-center gap-1.5 bg-zinc-900 px-2.5 py-1 rounded-lg border border-daw-border shadow-inner">
            <Zap size={15} className="text-indigo-400 fill-indigo-400/20" />
            <h1 className="text-xs md:text-sm font-bold tracking-tighter uppercase text-zinc-400">BeatBrain AI</h1>
          </div>
          <div className="h-4 w-[1px] bg-daw-border mx-1" />
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-center">
              <span className="text-[8px] md:text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Tempo</span>
              <input 
                type="number" 
                value={bpm} 
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  setBpm(val);
                  engine.bpm = val;
                }}
                className="bg-transparent text-sm md:text-lg font-mono w-10 md:w-12 text-center focus:outline-none focus:text-indigo-400"
              />
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[8px] md:text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Position</span>
              <span className="text-sm md:text-lg font-mono text-indigo-300 tabular-nums">{currentTime}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 md:absolute md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 z-10 py-1 md:py-0">
          <button 
            onClick={() => engine.stop()}
            className="p-2 md:p-3 rounded-full hover:bg-zinc-800 transition-colors text-zinc-400"
          >
            <div className="w-2.5 h-2.5 md:w-3 md:h-3 bg-current rounded-sm" />
          </button>
          <button 
            onClick={handleStart}
            className={`w-10 h-10 md:w-12 md:h-12 flex items-center justify-center rounded-full shadow-lg transition-all transform active:scale-95 ${
              isPlaying ? 'bg-indigo-500 text-white shadow-indigo-500/20 glow' : 'bg-zinc-100 text-zinc-950'
            }`}
          >
            {isPlaying ? <Pause size={20} className="md:size-6" /> : <Play size={20} className="ml-1 md:size-6" />}
          </button>
          <button className="p-2 md:p-3 rounded-full hover:bg-zinc-800 transition-colors text-zinc-500 hover:text-red-500">
            <Mic size={18} className="md:size-[22px]" />
          </button>
        </div>

        <div className="flex items-center justify-between md:justify-end w-full md:w-auto gap-2">
          {/* Drum AI */}
          <div className="relative">
            <div className="flex items-center">
              <button 
                onClick={handleAIDrums}
                disabled={isGenerating}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3 md:px-4 py-2 rounded-l-full border-r border-emerald-400/30 font-medium text-xs md:text-sm transition-all shadow-lg shadow-emerald-500/20"
              >
                {isGenerating ? <Loader2 size={14} className="animate-spin" /> : <Drum size={14} />}
                <span className="hidden sm:inline">Gen Drums</span>
              </button>
              <button 
                onClick={() => setShowDrumConfig(!showDrumConfig)}
                className={`p-2 rounded-r-full transition-all border-l border-emerald-400/30 text-xs md:text-sm ${showDrumConfig ? 'bg-emerald-700 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}
              >
                <SlidersHorizontal size={14} />
              </button>
            </div>
            <AnimatePresence>
              {showDrumConfig && (
                <motion.div 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute right-0 mt-3 w-64 bg-zinc-900 border border-daw-border rounded-xl shadow-2xl p-4 z-50 text-left"
                >
                  <h4 className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-4 flex items-center gap-2">
                    <Drum size={12} />
                    Drum Settings
                  </h4>
                  <div className="space-y-4">
                    <div className="space-y-2">
                       <label className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Genre</label>
                       <input value={drumOptions.genre} onChange={e => setDrumOptions({...drumOptions, genre: e.target.value})} className="w-full bg-zinc-950 p-2 text-xs rounded" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Type</label>
                       <select value={drumOptions.type} onChange={e => setDrumOptions({...drumOptions, type: e.target.value as any})} className="w-full bg-zinc-950 p-2 text-xs rounded">
                         <option value="loop">Loop</option>
                         <option value="fill">Fill</option>
                         <option value="variation">Variation</option>
                       </select>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Arrangement AI */}
          <div className="relative">
            <div className="flex items-center">
              <button 
                onClick={handleAIArrange}
                disabled={isGenerating}
                className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-3 md:px-4 py-2 rounded-l-full border-r border-indigo-400/30 font-medium text-xs md:text-sm transition-all shadow-lg shadow-indigo-500/20"
              >
                {isGenerating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                <span className="hidden sm:inline">Compose Song</span>
              </button>
              <button 
                onClick={() => setShowAIConfig(!showAIConfig)}
                className={`p-2 rounded-r-full transition-all border-l border-indigo-400/30 text-xs md:text-sm ${showAIConfig ? 'bg-indigo-700 text-white' : 'bg-indigo-600 hover:bg-indigo-500 text-white'}`}
              >
                <SlidersHorizontal size={14} />
              </button>
            </div>

            <AnimatePresence>
              {showAIConfig && (
                <motion.div 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="absolute right-0 mt-3 w-72 bg-zinc-900 border border-daw-border rounded-xl shadow-2xl p-4 z-50 text-left"
                >
                  <h4 className="text-xs font-bold uppercase tracking-widest text-indigo-400 mb-4 flex items-center gap-2">
                    <Sparkles size={12} />
                    Arrangement Settings
                  </h4>
                  
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Genre</label>
                      <select 
                        value={arrangementOptions.genre}
                        onChange={(e) => setArrangementOptions({ ...arrangementOptions, genre: e.target.value })}
                        className="w-full bg-zinc-950 border border-daw-border rounded-lg p-2 text-xs text-zinc-300 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="Futuristic Cyberpunk">Futuristic Cyberpunk</option>
                        <option value="Melodic Techno">Melodic Techno</option>
                        <option value="Lo-Fi Hip Hop">Lo-Fi Hip Hop</option>
                        <option value="Synthwave">Synthwave</option>
                        <option value="Deep House">Deep House</option>
                        <option value="Cinematic Orchestral">Cinematic Orchestral</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Target Duration ({arrangementOptions.targetDuration}s)</label>
                      <input 
                        type="range"
                        min="15"
                        max="180"
                        step="5"
                        value={arrangementOptions.targetDuration}
                        onChange={(e) => setArrangementOptions({ ...arrangementOptions, targetDuration: parseInt(e.target.value) })}
                        className="w-full accent-indigo-505 bg-zinc-800 rounded-lg h-1.5 cursor-pointer"
                      />
                      <div className="flex justify-between text-[8px] font-mono text-zinc-600">
                        <span>15s</span>
                        <span>180s</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Preferences</label>
                      <textarea 
                        value={arrangementOptions.preferences}
                        onChange={(e) => setArrangementOptions({ ...arrangementOptions, preferences: e.target.value })}
                        placeholder="e.g., 2 choruses, long intro, upbeat bridge..."
                        className="w-full bg-zinc-950 border border-daw-border rounded-lg p-2 text-xs text-zinc-300 focus:outline-none focus:border-indigo-500 min-h-[80px] resize-none"
                      />
                    </div>

                    <button 
                      onClick={() => setShowAIConfig(false)}
                      className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <button 
            onClick={handleResetSession}
            className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors"
            title="Reset Session"
          >
            <RotateCcw size={18} />
          </button>
          <button className="p-1.5 text-zinc-400 hover:text-white transition-colors">
            <Settings2 size={18} />
          </button>
        </div>
      </header>

      {/* Mobile Tab Navigation Bar */}
      <div className="md:hidden flex border-b border-daw-border bg-daw-bg/95 shrink-0 z-10">
        <button 
          onClick={() => setActivePanel('tracks')}
          className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider text-center border-b-2 transition-all flex items-center justify-center gap-2 ${
            activePanel === 'tracks'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <SlidersHorizontal size={14} />
          Tracks & AI Mixer
        </button>
        <button 
          onClick={() => setActivePanel('timeline')}
          className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider text-center border-b-2 transition-all flex items-center justify-center gap-2 ${
            activePanel === 'timeline'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Layers size={14} />
          Arrangement Timeline
        </button>
      </div>

      {/* Main Content Split View */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar: Track Controls */}
        <aside className={`border-r border-daw-border bg-daw-bg flex flex-col shrink-0 ${activePanel === 'tracks' ? 'flex w-full md:w-80' : 'hidden md:flex md:w-80'}`}>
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
                        <div className="flex items-center justify-between text-[10px] uppercase font-bold text-zinc-500 tracking-widest">
                          <div className="flex items-center gap-2">
                            <SlidersHorizontal size={10} />
                            <span>Equalizer</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleResetEQ(); }}
                              className="text-[9px] px-1.5 py-0.5 rounded border border-zinc-700 hover:border-zinc-500 transition-colors"
                              title="Reset to 0dB"
                            >
                              Reset
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleSmartEQ(); }}
                              disabled={isGenerating}
                              className="text-[9px] px-1.5 py-0.5 rounded border border-indigo-500/30 hover:bg-indigo-500/10 transition-colors flex items-center gap-1"
                            >
                              {isGenerating ? <Loader2 size={8} className="animate-spin" /> : <Sparkles size={8} />}
                              Smart
                            </button>
                          </div>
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
                                  value={track.eq[band].value}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    track.eq[band].value = val;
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

                      {/* Clips & AI continuation block */}
                      {(() => {
                        const selectedClip = track.clips.find(c => c.id === selectedClipId);
                        if (!selectedClip) return null;
                        return (
                          <div className="mt-4 pt-3 border-t border-zinc-700/50 space-y-3" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-between text-[10px] uppercase font-bold text-zinc-400 tracking-wider">
                              <span className="flex items-center gap-1">
                                <Sparkles size={10} className="text-amber-500" />
                                Selected Snippet
                              </span>
                              <button 
                                onClick={(e) => { e.stopPropagation(); setSelectedClipId(null); }}
                                className="text-[9px] hover:text-white text-zinc-550 uppercase font-mono bg-zinc-900 border border-zinc-850 px-1 py-0.5 rounded"
                              >
                                Clear Selection
                              </button>
                            </div>

                            {/* Snippet Notes List & Presets */}
                            <div className="bg-zinc-950/60 p-2 rounded-lg border border-daw-border/50 text-[11px] space-y-2">
                              {/* Short Visual Note List */}
                              <div className="max-h-24 overflow-y-auto font-mono custom-scrollbar text-zinc-400 space-y-1 pr-1">
                                {selectedClip.notes.map((n, idx) => (
                                  <div key={idx} className="flex items-center justify-between bg-zinc-900/60 px-1.5 py-0.5 rounded text-[10px]">
                                    <span className="text-zinc-300 font-bold">{n.note}</span>
                                    <span className="text-zinc-555">at {n.time}</span>
                                    <span className="text-zinc-555">[{n.duration}]</span>
                                    <button 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        selectedClip.notes.splice(idx, 1);
                                        // Rebuild part
                                        if (selectedClip.part) selectedClip.part.dispose();
                                        selectedClip.part = new Tone.Part((time, value) => {
                                          track.instrument.triggerAttackRelease(value.note, value.duration, time);
                                        }, selectedClip.notes.map(note => ({ time: note.time, note: note.note, duration: note.duration })));
                                        selectedClip.part.start(selectedClip.startTime);
                                        setTracks([...tracks]);
                                      }}
                                      className="text-red-400/70 hover:text-red-400 text-[10px] ml-1 bg-red-950/20 px-1 rounded border border-red-900/10"
                                    >
                                      x
                                    </button>
                                  </div>
                                ))}
                                {selectedClip.notes.length === 0 && (
                                  <div className="text-[10px] text-zinc-650 text-center py-2 italic">
                                    No notes. Click preset or add below
                                  </div>
                                )}
                              </div>

                              {/* Simple Add Note form */}
                              <div className="flex gap-1">
                                <input 
                                  type="text" 
                                  placeholder="e.g. C4"
                                  id={`add-note-pitch-${selectedClip.id}`}
                                  defaultValue="C4"
                                  className="w-10 bg-zinc-900 border border-zinc-800 text-[10px] font-mono rounded px-1 text-center uppercase text-zinc-200" 
                                />
                                <input 
                                  type="text" 
                                  placeholder="0:0:0"
                                  id={`add-note-time-${selectedClip.id}`}
                                  defaultValue="0:0:0"
                                  className="flex-1 bg-zinc-900 border border-zinc-805 text-[10px] font-mono rounded px-1 text-center text-zinc-200" 
                                />
                                <select 
                                  id={`add-note-dur-${selectedClip.id}`}
                                  defaultValue="4n"
                                  className="bg-zinc-900 border border-zinc-805 text-[10px] rounded px-1 text-zinc-300"
                                >
                                  <option value="4n">1/4 (4n)</option>
                                  <option value="8n">1/8 (8n)</option>
                                  <option value="16n">1/16 (16n)</option>
                                  <option value="2n">1/2 (2n)</option>
                                </select>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const pitchEl = document.getElementById(`add-note-pitch-${selectedClip.id}`) as HTMLInputElement;
                                    const timeEl = document.getElementById(`add-note-time-${selectedClip.id}`) as HTMLInputElement;
                                    const durEl = document.getElementById(`add-note-dur-${selectedClip.id}`) as HTMLSelectElement;
                                    if (pitchEl && timeEl && durEl) {
                                      const pitch = pitchEl.value.trim().toUpperCase() || "C4";
                                      const time = timeEl.value.trim() || "0:0:0";
                                      const duration = durEl.value || "4n";
                                      
                                      selectedClip.notes.push({ note: pitch, time, duration });
                                      
                                      // Rebuild part
                                      if (selectedClip.part) selectedClip.part.dispose();
                                      selectedClip.part = new Tone.Part((time, value) => {
                                        track.instrument.triggerAttackRelease(value.note, value.duration, time);
                                      }, selectedClip.notes.map(note => ({ time: note.time, note: note.note, duration: note.duration })));
                                      selectedClip.part.start(selectedClip.startTime);
                                      setTracks([...tracks]);
                                    }
                                  }}
                                  className="bg-indigo-600 hover:bg-indigo-505 rounded px-2 text-[10px] font-bold text-white uppercase"
                                >
                                  +
                                </button>
                              </div>

                              {/* Presets Row */}
                              <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-zinc-900">
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectedClip.notes = [
                                      { note: 'C4', time: '0:0:0', duration: '4n' },
                                      { note: 'E4', time: '0:1:0', duration: '4n' },
                                      { note: 'G4', time: '0:2:0', duration: '4n' },
                                      { note: 'C5', time: '0:3:0', duration: '4n' },
                                    ];
                                    if (selectedClip.part) selectedClip.part.dispose();
                                    selectedClip.part = new Tone.Part((time, value) => {
                                      track.instrument.triggerAttackRelease(value.note, value.duration, time);
                                    }, selectedClip.notes.map(note => ({ time: note.time, note: note.note, duration: note.duration })));
                                    selectedClip.part.start(selectedClip.startTime);
                                    setTracks([...tracks]);
                                  }}
                                  className="text-[8px] bg-zinc-900 border border-zinc-800 hover:border-zinc-700 p-1 rounded font-bold uppercase text-zinc-300"
                                >
                                  C Maj Arp
                                </button>
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectedClip.notes = [
                                      { note: 'A3', time: '0:0:0', duration: '2n' },
                                      { note: 'C4', time: '0:0:0', duration: '2n' },
                                      { note: 'E4', time: '0:0:0', duration: '2n' },
                                      { note: 'G3', time: '0:2:0', duration: '2n' },
                                      { note: 'B3', time: '0:2:0', duration: '2n' },
                                      { note: 'D4', time: '0:2:0', duration: '2n' },
                                    ];
                                    if (selectedClip.part) selectedClip.part.dispose();
                                    selectedClip.part = new Tone.Part((time, value) => {
                                      track.instrument.triggerAttackRelease(value.note, value.duration, time);
                                    }, selectedClip.notes.map(note => ({ time: note.time, note: note.note, duration: note.duration })));
                                    selectedClip.part.start(selectedClip.startTime);
                                    setTracks([...tracks]);
                                  }}
                                  className="text-[8px] bg-zinc-900 border border-zinc-800 hover:border-zinc-700 p-1 rounded font-bold uppercase text-zinc-300"
                                >
                                  Am/G Chords
                                </button>
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectedClip.notes = [];
                                    if (selectedClip.part) selectedClip.part.dispose();
                                    setTracks([...tracks]);
                                  }}
                                  className="text-[8px] bg-red-950/40 border border-red-900/40 hover:bg-red-900/30 p-1 rounded font-bold uppercase text-red-400"
                                >
                                  Clear Notes
                                </button>
                              </div>
                            </div>

                            {/* Gemini Continuation Config */}
                            <div className="space-y-2 pt-2 border-t border-zinc-800/50">
                              <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider block">AI Continuator</span>
                              
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <label className="text-[9px] text-zinc-550 font-bold uppercase block">Style</label>
                                  <select 
                                    value={continuationStyle} 
                                    onChange={e => setContinuationStyle(e.target.value)}
                                    className="w-full bg-zinc-950 border border-zinc-805 text-[11px] rounded p-1 text-zinc-300"
                                  >
                                    <option value="Melodic Techno">Melodic Techno</option>
                                    <option value="Neo-Classical">Neo-Classical</option>
                                    <option value="Lo-Fi Hip Hop">Lo-Fi Hip Hop</option>
                                    <option value="Synthwave">Synthwave</option>
                                    <option value="Jazz Fusion">Jazz Fusion</option>
                                    <option value="Epic Cinematic">Epic Cinematic</option>
                                  </select>
                                </div>
                                
                                <div className="space-y-1">
                                  <label className="text-[9px] text-zinc-550 font-bold uppercase block">Task Type</label>
                                  <select 
                                    value={continuationType} 
                                    onChange={e => setContinuationType(e.target.value as any)}
                                    className="w-full bg-zinc-950 border border-zinc-805 text-[11px] rounded p-1 text-zinc-300"
                                  >
                                    <option value="melody">Melody Continuation</option>
                                    <option value="chords">Chord Progression</option>
                                    <option value="mixed">Mixed Phrase</option>
                                  </select>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[9px] text-zinc-555 font-bold uppercase block">Complexity</label>
                                <div className="grid grid-cols-3 gap-1">
                                  {(['simple', 'moderate', 'complex'] as const).map(lev => (
                                    <button
                                      key={lev}
                                      onClick={() => setContinuationComplexity(lev)}
                                      className={`text-[9px] font-bold py-1 border rounded uppercase transition-colors ${
                                        continuationComplexity === lev 
                                        ? 'bg-indigo-600 border-indigo-500 text-white font-black' 
                                        : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700 text-zinc-400'
                                      }`}
                                    >
                                      {lev}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-1">
                                <label className="text-[9px] text-zinc-555 font-bold uppercase block">Custom Direction (Optional)</label>
                                <input 
                                  type="text"
                                  value={continuationPrompt}
                                  onChange={e => setContinuationPrompt(e.target.value)}
                                  placeholder="e.g., transition to Gm, add syncopation"
                                  className="w-full bg-zinc-950 border border-zinc-805 text-[11px] rounded p-1 text-zinc-300 placeholder-zinc-650 focus:outline-none focus:border-indigo-500"
                                />
                              </div>

                              <button
                                onClick={handleContinuation}
                                disabled={isGenerating || selectedClip.notes.length === 0}
                                className="w-full mt-1.5 py-1.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white text-[10px] font-bold uppercase tracking-wider rounded-lg shadow-lg shadow-indigo-500/15 flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all active:scale-95"
                              >
                                {isGenerating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                                Ask Gemini to Continue
                              </button>
                            </div>

                            {/* Suggestions Showcase */}
                            {suggestions.length > 0 && (
                              <div className="mt-4 pt-4 border-t-2 border-dashed border-zinc-800/80 space-y-3">
                                <h5 className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                                  <Sparkles size={11} className="animate-pulse" />
                                  Suggested Harmonies
                                </h5>
                                
                                <div className="space-y-2">
                                  {suggestions.map((sug) => (
                                    <div 
                                      key={sug.id}
                                      className="p-2 rounded-lg bg-zinc-950 border border-zinc-800 hover:border-zinc-700/80 transition-all space-y-1.5 text-left"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold text-zinc-200">{sug.name}</span>
                                        <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-1 font-mono uppercase rounded border border-emerald-500/20">{sug.id}</span>
                                      </div>
                                      
                                      <p className="text-[10px] text-zinc-400 leading-normal">{sug.description}</p>
                                      
                                      <div className="flex gap-1.5 pt-1">
                                        <button
                                          onClick={() => handlePreviewSuggestion(sug.id, sug.notes)}
                                          className={`flex-1 py-1 rounded text-[9px] font-bold uppercase transition-all flex items-center justify-center gap-1 ${
                                            previewingId === sug.id
                                            ? 'bg-red-500/20 border border-red-500/30 text-red-400 font-bold'
                                            : 'bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 text-zinc-350'
                                          }`}
                                        >
                                          {previewingId === sug.id ? 'Stop Preview' : 'Audition'}
                                        </button>
                                        <button
                                          onClick={() => handleApplySuggestion(sug.notes, 'append')}
                                          className="px-2 py-1 bg-indigo-600/20 border border-indigo-500/30 hover:bg-indigo-600 text-indigo-400 hover:text-white rounded text-[9px] font-bold uppercase transition-colors"
                                          title="Append to timeline as a continuation bar"
                                        >
                                          Append
                                        </button>
                                        <button
                                          onClick={() => handleApplySuggestion(sug.notes, 'replace')}
                                          className="px-2 py-1 bg-zinc-850 hover:bg-zinc-700 hover:text-white rounded text-[9px] font-bold uppercase transition-colors text-zinc-305"
                                          title="Replace active snippet notes"
                                        >
                                          Overdub
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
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
        <main className={`flex-1 bg-zinc-950 flex flex-col relative overflow-hidden ${activePanel === 'timeline' ? 'flex' : 'hidden md:flex'}`}>
          {/* Tool Bar */}
          <div className="h-10 border-b border-daw-border bg-daw-bg/50 flex items-center px-4 gap-2 z-20">
            <button 
              onClick={() => setActiveTool('select')}
              className={`p-1.5 rounded transition-all ${activeTool === 'select' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-zinc-500 hover:text-zinc-300'}`}
              title="Select Tool (V)"
            >
              <MousePointer2 size={16} />
            </button>
            <button 
              onClick={() => setActiveTool('pencil')}
              className={`p-1.5 rounded transition-all ${activeTool === 'pencil' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-zinc-500 hover:text-zinc-300'}`}
              title="Pencil Tool (P)"
            >
              <Pencil size={16} />
            </button>
            <button 
              onClick={() => setActiveTool('scissors')}
              className={`p-1.5 rounded transition-all ${activeTool === 'scissors' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-zinc-500 hover:text-zinc-300'}`}
              title="Scissors Tool (S)"
            >
              <Scissors size={16} />
            </button>
          </div>

          {/* Rulers / Timeline Grid */}
          <div id="timeline-ruler" className="h-8 border-b border-daw-border bg-daw-bg/50 flex items-center relative overflow-x-hidden overflow-y-hidden shrink-0">
            <div className="min-w-[6496px] h-full relative">
              {/* Sticky Ruler Corner Badge */}
              <div className="sticky left-0 top-0 bottom-0 h-full w-24 bg-daw-bg border-r border-daw-border/80 z-20 flex items-center px-1.5 md:px-2.5 text-[9px] font-black uppercase tracking-wider text-zinc-500 pointer-events-none">
                Measures
              </div>
              {[...Array(64)].map((_, i) => (
               <div 
                 key={i} 
                 className={`absolute h-full flex items-center text-[9px] font-mono border-l border-zinc-800 ${i % 4 === 0 ? 'text-zinc-500 border-zinc-700' : 'text-transparent'}`} 
                 style={{ left: `${96 + i * 100}px`, width: '100px' }}
               >
                 {Math.floor(i / 4) + 1}
               </div>
             ))}
             {/* Section Markers */}
             {sections.map((section, idx) => {
               const style = getSectionTextAndBorder(section.name);
               return (
                 <div 
                   key={idx}
                   className={`absolute top-0 bottom-0 px-2 py-0.5 ${style.bg} ${style.text} text-[10px] font-bold border-l-2 ${style.border} flex items-center gap-1.5 z-10`}
                   style={{ left: `${96 + section.start * 50}px`, width: `${section.duration * 50}px` }}
                 >
                   <div className={`w-1 h-1 rounded-full ${style.text.replace('text', 'bg')}`} />
                   {section.name}
                 </div>
               );
             })}

            </div>
          </div>

          <div ref={playlistRef} className="flex-1 relative overflow-auto custom-scrollbar playlist-container">
            {/* Section Highlights */}
            <div className="absolute inset-y-0 left-0 pointer-events-none min-w-[6496px]">
              {sections.map((section, idx) => (
                <div 
                  key={idx}
                  className="absolute h-full border-l border-white/[0.03]"
                  style={{ 
                    left: `${96 + section.start * 50}px`, 
                    width: `${section.duration * 50}px`,
                    backgroundColor: getSectionColor(section.name)
                  }}
                />
              ))}
            </div>

            {/* Grid Pattern */}
            <div className="absolute inset-y-0 left-0 pointer-events-none opacity-[0.05]" 
              style={{ 
                backgroundSize: '100px 100%', 
                backgroundImage: 'linear-gradient(to right, white 1px, transparent 1px)',
                width: '6400px'
              }} 
            />
            
            {/* Playhead */}
            <div 
              className="absolute top-0 bottom-0 w-[2px] bg-indigo-500 z-30 pointer-events-none shadow-[0_0_10px_rgba(99,102,241,0.8)]"
              style={{ left: `${96 + engine.currentTime * 50}px` }}
            />

            {/* Track Lanes */}
            <div className="min-w-[6496px]">
              {tracks.map((track) => (
                <div 
                  key={track.id} 
                  onClick={(e) => handleLaneClick(e, track.id)}
                  className={`h-24 border-b border-daw-border/30 relative bg-zinc-900/10 group ${activeTool === 'pencil' ? 'cursor-cell' : ''}`}
                >
                  {/* Sticky Track Info Badge at start of lane */}
                  <div className="sticky left-0 top-0 bottom-0 h-full w-24 bg-zinc-950 border-r border-daw-border/30 z-20 flex flex-col justify-center px-2 pointer-events-none select-none shrink-0">
                    <span className="text-[10px] font-bold text-zinc-300 truncate">{track.name}</span>
                    <span className="text-[8px] font-mono text-zinc-500 uppercase tracking-tighter">{track.type}</span>
                  </div>

                  <div className="absolute inset-y-0 left-[96px] right-0 hover:bg-white/[0.02] transition-colors pointer-events-none" />
                  
                  {/* Clips on this track */}
                  {track.clips.map((clip) => (
                    <motion.div
                      key={clip.id}
                      drag={activeTool === 'select' ? "x" : false}
                      dragMomentum={false}
                      dragElastic={0}
                      onDragEnd={(_, info) => {
                        const newX = (clip.startTime * 50) + info.offset.x;
                        const newStartTime = Math.max(0, newX / 50);
                        engine.updateClipTime(track.id, clip.id, newStartTime);
                        setTracks([...tracks]);
                      }}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activeTool === 'scissors') {
                          deleteClip(track.id, clip.id);
                          if (selectedClipId === clip.id) setSelectedClipId(null);
                        } else {
                          setSelectedTrackId(track.id);
                          setSelectedClipId(clip.id);
                        }
                      }}
                      className={`absolute inset-y-2 rounded-md border shadow-lg cursor-grab active:cursor-grabbing overflow-hidden group/clip ${
                        track.type === 'synth' 
                        ? 'bg-indigo-500/20 border-indigo-500/40 hover:bg-indigo-500/30' 
                        : 'bg-emerald-500/20 border-emerald-500/40 hover:bg-emerald-500/30'
                      } ${activeTool === 'scissors' ? 'hover:border-red-500 hover:bg-red-500/20' : ''}`}
                      style={{ 
                        left: `${96 + clip.startTime * 50}px`, 
                        width: `${clip.duration * 50}px` 
                      }}
                    >
                      <div className="absolute inset-0 flex flex-col p-2">
                        <div className="flex items-center justify-between text-[8px] font-bold uppercase tracking-widest text-white/50 mb-1">
                          <span className="truncate">{track.name} Clip</span>
                          <span className="shrink-0">{clip.notes.length} Events</span>
                        </div>
                        {/* Mini Piano Roll Preview */}
                        <div className="flex-1 relative space-y-px opacity-30 mt-1">
                          {clip.notes.slice(0, 6).map((n, i) => (
                            <div key={i} className="h-1 bg-white/60 rounded-full" style={{ 
                               width: '30%', 
                               marginLeft: `${(i * 15) % 70}%` 
                            }} />
                          ))}
                        </div>
                      </div>
                      
                      {/* Selection Border */}
                      {selectedClipId === clip.id ? (
                        <div className="absolute inset-0 border-2 border-amber-500 pointer-events-none rounded-md shadow-[0_0_8px_rgba(245,158,11,0.5)] z-40" />
                      ) : selectedTrackId === track.id && (
                        <div className="absolute inset-0 border-2 border-indigo-500/50 pointer-events-none rounded-md" />
                      )}

                      {/* Delete Hotspot for Select Tool */}
                      {activeTool === 'select' && (
                        <div className="absolute top-1 right-1 flex items-center gap-1 opacity-0 group-hover/clip:opacity-100 transition-opacity">
                          <button 
                            onClick={(e) => { e.stopPropagation(); exportToJSON(clip); }}
                            className="p-1 bg-zinc-900/80 rounded hover:text-emerald-400"
                            title="Export MIDI"
                          >
                            <Download size={8} />
                          </button>
                          <button 
                            onClick={(e) => { e.stopPropagation(); deleteClip(track.id, clip.id); }}
                            className="p-1 bg-zinc-900/80 rounded hover:text-red-400"
                          >
                            <Trash2 size={8} />
                          </button>
                        </div>
                      )}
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
