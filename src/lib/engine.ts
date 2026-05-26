import * as Tone from 'tone';

export interface Clip {
  id: string;
  trackId: string;
  startTime: number; // in seconds
  duration: number; // in seconds
  notes: { note: string; time: string; duration: string }[];
  part?: Tone.Part;
}

export interface Track {
  id: string;
  name: string;
  type: 'synth' | 'sampler' | 'drum';
  instrument: any;
  volume: Tone.Volume;
  panner: Tone.Panner;
  eq: Tone.EQ3;
  muted: boolean;
  soloed: boolean;
  clips: Clip[];
}

class ToneEngine {
  private static instance: ToneEngine;
  public tracks: Map<string, Track> = new Map();
  private initialized = false;

  private constructor() {}

  static getInstance(): ToneEngine {
    if (!ToneEngine.instance) {
      ToneEngine.instance = new ToneEngine();
    }
    return ToneEngine.instance;
  }

  async init() {
    if (this.initialized) return;
    await Tone.start();
    Tone.Transport.bpm.value = 120;
    this.initialized = true;
    console.log('Audio Engine Standardized');
  }

  createTrack(id: string, name: string, type: 'synth' | 'drum'): Track {
    const volume = new Tone.Volume(0).toDestination();
    const panner = new Tone.Panner(0).connect(volume);
    const eq = new Tone.EQ3(0, 0, 0).connect(panner);
    
    let instrument: any;
    if (type === 'synth') {
      instrument = new Tone.PolySynth(Tone.Synth).connect(eq);
    } else {
      instrument = new Tone.MembraneSynth().connect(eq);
    }

    const track: Track = {
      id,
      name,
      type,
      instrument,
      volume,
      panner,
      eq,
      muted: false,
      soloed: false,
      clips: []
    };

    this.tracks.set(id, track);
    return track;
  }

  addClipToTrack(trackId: string, notes: Clip['notes'], startTime?: number): Clip {
    const track = this.tracks.get(trackId);
    if (!track) throw new Error('Track not found');

    const clipId = Math.random().toString(36).substr(2, 9);
    const clip: Clip = {
      id: clipId,
      trackId,
      startTime: startTime ?? Tone.Transport.seconds,
      duration: 4, // default 1 bar
      notes
    };

    // Schedule playback using Tone.Part
    clip.part = new Tone.Part((time, value) => {
      track.instrument.triggerAttackRelease(value.note, value.duration, time);
    }, notes.map(n => ({ time: n.time, note: n.note, duration: n.duration })));

    clip.part.start(clip.startTime);
    track.clips.push(clip);
    return clip;
  }

  removeClip(trackId: string, clipId: string) {
    const track = this.tracks.get(trackId);
    if (!track) return;
    const clipIndex = track.clips.findIndex(c => c.id === clipId);
    if (clipIndex !== -1) {
      const clip = track.clips[clipIndex];
      if (clip.part) {
        clip.part.dispose();
      }
      track.clips.splice(clipIndex, 1);
    }
  }

  reset() {
    this.tracks.forEach(track => {
      track.clips.forEach(clip => {
        if (clip.part) clip.part.dispose();
      });
      track.instrument.dispose();
      track.volume.dispose();
      track.panner.dispose();
      track.eq.dispose();
    });
    this.tracks.clear();
    Tone.Transport.stop();
    Tone.Transport.seconds = 0;
  }

  clearAllClips() {
    this.tracks.forEach(track => {
      track.clips.forEach(clip => {
        if (clip.part) clip.part.dispose();
      });
      track.clips = [];
    });
  }

  updateClipTime(trackId: string, clipId: string, newStartTime: number) {
    const track = this.tracks.get(trackId);
    if (!track) return;
    const clip = track.clips.find(c => c.id === clipId);
    if (clip) {
      clip.startTime = newStartTime;
      if (clip.part) {
        clip.part.start(newStartTime);
      }
    }
  }

  play() {
    Tone.Transport.start();
  }

  pause() {
    Tone.Transport.pause();
  }

  stop() {
    Tone.Transport.stop();
  }

  get bpm() {
    return Tone.Transport.bpm.value;
  }

  set bpm(value: number) {
    Tone.Transport.bpm.value = value;
  }

  get currentTime() {
    return Tone.Transport.seconds;
  }

  formatTime(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  }
}

export const engine = ToneEngine.getInstance();
