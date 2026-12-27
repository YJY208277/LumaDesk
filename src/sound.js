export const TRACKS = [
  {
    id: 'snow', title: '雪线以北', subtitle: '雪松 · 冷风 · 远湖', duration: 222,
    palette: ['#33564c', '#7f9994'], icon: 'mountain'
  },
  {
    id: 'sunset', title: '山谷日落', subtitle: '暖阳 · 木吉他动机', duration: 198,
    palette: ['#b46d50', '#e7b98e'], icon: 'sun'
  },
  {
    id: 'rain', title: '雨落窗边', subtitle: '细雨 · 屋檐 · 书页', duration: 245,
    palette: ['#596b82', '#a8b6c7'], icon: 'cloudRain'
  },
  {
    id: 'fire', title: '炉火与书', subtitle: '柴火 · 低频暖垫', duration: 234,
    palette: ['#8b593b', '#e4a56c'], icon: 'flame'
  },
  {
    id: 'ocean', title: '潮汐呼吸', subtitle: '海浪 · 慢呼吸节拍', duration: 268,
    palette: ['#346172', '#85abb3'], icon: 'waves'
  },
  {
    id: 'night', title: '深夜书房', subtitle: '夜虫 · 低亮度钢琴', duration: 302,
    palette: ['#3c4557', '#8d90a5'], icon: 'moon'
  }
];

export const AMBIENTS = [
  { id: 'rain', name: '雨声', icon: 'cloudRain' },
  { id: 'ocean', name: '潮汐', icon: 'waves' },
  { id: 'fire', name: '炉火', icon: 'flame' },
  { id: 'wind', name: '林风', icon: 'wind' },
  { id: 'night', name: '夜虫', icon: 'moon' }
];

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
const WARM = [130.81, 196.0, 261.63, 329.63, 392.0];
const ALPINE = [110.0, 164.81, 220.0, 261.63, 329.63];
const NIGHT = [110.0, 164.81, 196.0, 293.66];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.trackBus = null;
    this.ambientBus = null;
    this.noiseBuffer = null;
    this.impulse = null;
    this.volume = 0.72;
    this.trackId = 'snow';
    this.playing = false;
    this.elapsed = 0;
    this.ambientOn = new Set();
    this.channels = new Map();
    this.trackReg = null;
    this.trackIn = null;
    this.tickTimer = null;
    this.listeners = new Set();
  }

  configure({ volume, trackId, ambients } = {}) {
    if (typeof volume === 'number') this.volume = Math.min(1, Math.max(0, volume));
    if (trackId && TRACKS.some((track) => track.id === trackId)) this.trackId = trackId;
    if (Array.isArray(ambients)) {
      this.ambientOn = new Set(ambients.filter((id) => AMBIENTS.some((item) => item.id === id)));
    }
    if (this.master) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
    this.notify();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(kind = 'state') {
    for (const listener of this.listeners) {
      try {
        listener(kind, this.getState());
      } catch (error) {
        console.warn('[LumaDesk] sound listener error', error);
      }
    }
  }

  getState() {
    return {
      playing: this.playing,
      trackId: this.trackId,
      volume: this.volume,
      ambients: Array.from(this.ambientOn),
      elapsed: this.elapsed,
      duration: this.currentTrack()?.duration || 0
    };
  }

  currentTrack() {
    return TRACKS.find((track) => track.id === this.trackId) || TRACKS[0];
  }

  getAmbientVolume(channelGain) {
    channelGain.gain.setTargetAtTime(this.volume * 0.88, this.ctx.currentTime, 0.06);
  }

  async ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try { await this.ctx.resume(); } catch { /* audio may require a gesture */ }
      }
      return this.ctx;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('当前环境不支持 Web Audio');
    this.ctx = new AudioContextClass();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this.trackBus = this.ctx.createGain();
    this.trackBus.gain.value = 0;
    this.trackBus.connect(this.master);
    this.ambientBus = this.ctx.createGain();
    this.ambientBus.gain.value = 0.9;
    this.ambientBus.connect(this.master);
    this.noiseBuffer = this._makeNoiseBuffer();
    this.impulse = this._makeImpulse();
    if (this.ctx.state === 'suspended') {
      try { await this.ctx.resume(); } catch { /* ignore */ }
    }
    return this.ctx;
  }

  _makeNoiseBuffer() {
    const length = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _makeImpulse() {
    const seconds = 2.2;
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const impulse = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const decay = Math.pow(1 - i / length, 2.6);
        data[i] = (Math.random() * 2 - 1) * decay * 0.7;
      }
    }
    return impulse;
  }

  _makeReg() {
    return { nodes: [], timers: [], alive: true };
  }

  _clearReg(reg) {
    if (!reg) return;
    reg.alive = false;
    reg.timers.forEach((timer) => clearTimeout(timer));
    reg.timers = [];
    reg.nodes.forEach((node) => {
      try { if (typeof node.stop === 'function') node.stop(); } catch { /* already stopped */ }
      try { node.disconnect(); } catch { /* already disconnected */ }
    });
    reg.nodes = [];
  }

  _every(reg, minMs, maxMs, fn, initialDelay = null) {
    if (!reg.alive) return;
    const schedule = () => {
      if (!reg.alive) return;
      try { fn(); } catch { /* keep the ambience alive */ }
      if (!reg.alive) return;
      const delay = minMs + Math.random() * Math.max(0, maxMs - minMs);
      const timer = setTimeout(schedule, delay);
      reg.timers.push(timer);
    };
    const delay = initialDelay ?? (minMs + Math.random() * Math.max(0, maxMs - minMs));
    const timer = setTimeout(schedule, delay);
    reg.timers.push(timer);
  }

  _addNoise(reg, destination, options = {}) {
    const {
      filterType = 'lowpass', freq = 700, q = 0.7, gain = 0.08,
      lfoRate = 0, lfoDepth = 0, type = 'white', rate = 1
    } = options;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    source.playbackRate.value = rate;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(destination);
    source.start();
    reg.nodes.push(source);
    if (lfoRate > 0) {
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = lfoRate;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = lfoDepth;
      lfo.connect(lfoGain);
      lfoGain.connect(amp.gain);
      lfo.start();
      reg.nodes.push(lfo);
    }
    return { source, filter, amp, type };
  }

  _addBrownNoise(reg, destination, options = {}) {
    const {
      freq = 420, q = 0.6, gain = 0.07, lfoRate = 0, lfoDepth = 0
    } = options;
    return this._addNoise(reg, destination, {
      filterType: 'lowpass', freq, q, gain, lfoRate, lfoDepth, rate: 0.55
    });
  }

  _addPad(reg, destination, frequencies, options = {}) {
    const {
      type = 'sine', gain = 0.035, filterFreq = 700, lfoRate = 0.05, lfoDepth = 0.08,
      detune = 4
    } = options;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.4;
    const bus = this.ctx.createGain();
    bus.gain.value = 1;
    filter.connect(bus);
    bus.connect(destination);
    const spread = gain / Math.sqrt(Math.max(1, frequencies.length));
    frequencies.forEach((frequency, index) => {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      osc.detune.value = (index % 2 === 0 ? -1 : 1) * detune;
      const amp = this.ctx.createGain();
      amp.gain.value = spread;
      const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      osc.connect(amp);
      if (pan) {
        pan.pan.value = (index - (frequencies.length - 1) / 2) / Math.max(1, frequencies.length);
        amp.connect(pan);
        pan.connect(filter);
      } else {
        amp.connect(filter);
      }
      osc.start();
      reg.nodes.push(osc);
    });
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = lfoRate;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = lfoDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(bus.gain);
    lfo.start();
    reg.nodes.push(lfo);
    return { filter, bus };
  }

  _pluck(destination, frequency, options = {}) {
    const {
      type = 'sine', gain = 0.06, duration = 2.4, delay = 0, detune = 0
    } = options;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.detune.value = detune;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.025);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(destination);
    osc.start(now);
    osc.stop(now + duration + 0.12);
  }

  _noiseBurst(destination, options = {}) {
    const {
      type = 'bandpass', freq = 1600, q = 1.2, gain = 0.04, duration = 0.12, when = 0
    } = options;
    const now = this.ctx.currentTime + when;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const offset = Math.random() * Math.max(0.1, 4 - duration);
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(destination);
    source.start(now, offset, duration + 0.05);
    source.stop(now + duration + 0.08);
  }

  _crackle(reg, destination, amount = 0.04) {
    const freq = 700 + Math.random() * 1900;
    const gain = (0.3 + Math.random() * 0.7) * amount;
    this._noiseBurst(destination, {
      type: 'bandpass', freq, q: 1.1, gain, duration: 0.035 + Math.random() * 0.06
    });
    if (Math.random() < 0.18) {
      this._noiseBurst(destination, {
        type: 'lowpass', freq: 320, gain: gain * 1.8, duration: 0.16 + Math.random() * 0.2
      });
    }
  }

  _drop(reg, destination, amount = 0.024) {
    this._noiseBurst(destination, {
      type: 'bandpass',
      freq: 1600 + Math.random() * 2400,
      q: 2.4,
      gain: amount * (0.4 + Math.random() * 0.6),
      duration: 0.03 + Math.random() * 0.045
    });
  }

  _cricket(reg, destination) {
    const now = this.ctx.currentTime;
    const freq = 3600 + Math.random() * 900;
    const pulses = Math.random() < 0.5 ? 2 : 3;
    for (let i = 0; i < pulses; i += 1) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const amp = this.ctx.createGain();
      const start = now + i * 0.11;
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(0.007, start + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + 0.06);
      osc.connect(amp);
      amp.connect(destination);
      osc.start(start);
      osc.stop(start + 0.08);
    }
  }

  _buildTrack() {
    const ctx = this.ctx;
    const reg = this._makeReg();
    const input = ctx.createGain();
    input.gain.value = 1;
    input.connect(this.trackBus);
    reg.nodes.push(input);
    const convolver = ctx.createConvolver();
    convolver.buffer = this.impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.2;
    input.connect(convolver);
    convolver.connect(wet);
    wet.connect(this.trackBus);
    reg.nodes.push(convolver, wet);
    this.trackReg = reg;
    this.trackIn = input;

    if (this.trackId === 'snow') {
      this._addNoise(reg, input, { filterType: 'bandpass', freq: 520, q: 0.55, gain: 0.075, lfoRate: 0.07, lfoDepth: 0.035 });
      this._addNoise(reg, input, { filterType: 'highpass', freq: 2200, q: 0.5, gain: 0.012, lfoRate: 0.11, lfoDepth: 0.008 });
      this._addPad(reg, input, ALPINE, { type: 'sine', gain: 0.042, filterFreq: 800, lfoRate: 0.045, lfoDepth: 0.08 });
      this._every(reg, 4200, 7600, () => {
        const note = [440, 523.25, 659.25, 783.99][Math.floor(Math.random() * 4)];
        this._pluck(input, note, { type: 'sine', gain: 0.04, duration: 3.1 });
        if (Math.random() < 0.4) this._pluck(input, note * 1.5, { type: 'sine', gain: 0.018, duration: 2.6, delay: 0.18 });
      }, 2600);
    } else if (this.trackId === 'sunset') {
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 460, q: 0.5, gain: 0.035, lfoRate: 0.05, lfoDepth: 0.015 });
      this._addPad(reg, input, WARM, { type: 'triangle', gain: 0.038, filterFreq: 690, lfoRate: 0.05, lfoDepth: 0.08 });
      this._every(reg, 2200, 3900, () => {
        const note = PENTATONIC[5 + Math.floor(Math.random() * 4)];
        this._pluck(input, note, { type: 'triangle', gain: 0.045, duration: 2.9 });
        if (Math.random() < 0.45) {
          this._pluck(input, note / 2, { type: 'sine', gain: 0.04, duration: 3.3, delay: 0.08 });
        }
        if (Math.random() < 0.3) {
          this._pluck(input, note * 1.5, { type: 'sine', gain: 0.018, duration: 2.2, delay: 0.25 });
        }
      }, 1400);
    } else if (this.trackId === 'rain') {
      this._addNoise(reg, input, { filterType: 'highpass', freq: 1300, q: 0.5, gain: 0.085, lfoRate: 0.09, lfoDepth: 0.02 });
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 900, q: 0.5, gain: 0.045 });
      this._addBrownNoise(reg, input, { freq: 260, gain: 0.035, lfoRate: 0.05, lfoDepth: 0.015 });
      this._addPad(reg, input, [98.0, 146.83], { type: 'sine', gain: 0.02, filterFreq: 420, lfoRate: 0.04, lfoDepth: 0.06 });
      this._every(reg, 160, 620, () => this._drop(reg, input, 0.024), 500);
    } else if (this.trackId === 'fire') {
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 520, q: 0.5, gain: 0.075, lfoRate: 0.08, lfoDepth: 0.025 });
      this._addPad(reg, input, [87.31, 130.81, 174.61], { type: 'sine', gain: 0.018, filterFreq: 380, lfoRate: 0.04, lfoDepth: 0.05 });
      this._every(reg, 260, 1100, () => this._crackle(reg, input, 0.05), 150);
    } else if (this.trackId === 'ocean') {
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 520, q: 0.45, gain: 0.12, lfoRate: 0.065, lfoDepth: 0.09 });
      this._addNoise(reg, input, { filterType: 'bandpass', freq: 1450, q: 0.6, gain: 0.024, lfoRate: 0.11, lfoDepth: 0.018 });
      this._addPad(reg, input, [82.41, 123.47], { type: 'sine', gain: 0.012, filterFreq: 360, lfoRate: 0.05, lfoDepth: 0.07 });
    } else {
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 360, q: 0.5, gain: 0.05, lfoRate: 0.06, lfoDepth: 0.015 });
      this._addPad(reg, input, NIGHT, { type: 'sine', gain: 0.032, filterFreq: 620, lfoRate: 0.04, lfoDepth: 0.08 });
      this._every(reg, 800, 2000, () => this._cricket(reg, input), 900);
      this._every(reg, 4800, 8200, () => {
        const note = [261.63, 329.63, 392, 440][Math.floor(Math.random() * 4)];
        this._pluck(input, note, { type: 'sine', gain: 0.035, duration: 3.2 });
      }, 3200);
    }
  }

  _rampTrackBus(target) {
    if (!this.ctx || !this.trackBus) return;
    const now = this.ctx.currentTime;
    this.trackBus.gain.cancelScheduledValues(now);
    this.trackBus.gain.setValueAtTime(this.trackBus.gain.value, now);
    this.trackBus.gain.linearRampToValueAtTime(target, now + 0.55);
  }

  _startTicker() {
    this._stopTicker();
    this.tickTimer = setInterval(() => {
      if (!this.playing) return;
      const duration = this.currentTrack().duration || 1;
      this.elapsed = (this.elapsed + 1) % duration;
      this.notify('tick');
    }, 1000);
  }

  _stopTicker() {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
  }

  _teardownTrack() {
    const reg = this.trackReg;
    this.trackReg = null;
    this.trackIn = null;
    if (!reg) return;
    reg.alive = false;
    reg.timers.forEach((timer) => clearTimeout(timer));
    reg.timers = [];
    setTimeout(() => this._clearReg(reg), 420);
  }

  async play(trackId = this.trackId) {
    await this.ensure();
    const valid = TRACKS.some((track) => track.id === trackId);
    if (!valid) trackId = 'snow';
    if (trackId !== this.trackId) {
      this.trackId = trackId;
      this.elapsed = 0;
    }
    if (this.playing && this.trackReg) {
      this.notify();
      return;
    }
    this.playing = true;
    this._buildTrack();
    this._rampTrackBus(0.96);
    this._startTicker();
    this.notify();
  }

  pause() {
    if (!this.playing && !this.trackReg) {
      this.playing = false;
      return;
    }
    this.playing = false;
    this._rampTrackBus(0);
    this._stopTicker();
    this._teardownTrack();
    this.notify();
  }

  async toggle() {
    if (this.playing) this.pause();
    else await this.play();
  }

  async setTrack(trackId) {
    if (!TRACKS.some((track) => track.id === trackId)) return;
    const wasPlaying = this.playing;
    if (wasPlaying) {
      this.playing = false;
      this._rampTrackBus(0);
      this._stopTicker();
      this._teardownTrack();
    }
    this.trackId = trackId;
    this.elapsed = 0;
    if (wasPlaying) {
      await this.play(trackId);
    } else {
      this.notify();
    }
  }

  async next(direction = 1) {
    const index = TRACKS.findIndex((track) => track.id === this.trackId);
    const next = TRACKS[(index + direction + TRACKS.length) % TRACKS.length];
    await this.setTrack(next.id);
    if (!this.playing) {
      try { await this.play(next.id); } catch { /* ignore */ }
    }
    return next;
  }

  setVolume(value) {
    this.volume = Math.min(1, Math.max(0, Number(value) || 0));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
    this.notify();
  }

  _ambientChannelAppend(channel) {
    const reg = this._makeReg();
    const input = this.ctx.createGain();
    input.gain.value = 1;
    input.connect(channel);
    reg.nodes.push(input);
    if (channel === 'rain' || channel.id === 'rain') {
      this._addNoise(reg, input, { filterType: 'highpass', freq: 900, q: 0.5, gain: 0.12, lfoRate: 0.1, lfoDepth: 0.018 });
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 900, q: 0.5, gain: 0.05 });
      this._every(reg, 200, 700, () => this._drop(reg, input, 0.02));
    } else if (channel.id === 'ocean') {
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 480, q: 0.45, gain: 0.13, lfoRate: 0.07, lfoDepth: 0.09 });
      this._addNoise(reg, input, { filterType: 'bandpass', freq: 1350, q: 0.6, gain: 0.024, lfoRate: 0.12, lfoDepth: 0.018 });
    } else if (channel.id === 'fire') {
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 550, q: 0.45, gain: 0.09, lfoRate: 0.08, lfoDepth: 0.02 });
      this._every(reg, 300, 1300, () => this._crackle(reg, input, 0.045));
    } else if (channel.id === 'wind') {
      this._addNoise(reg, input, { filterType: 'bandpass', freq: 360, q: 0.7, gain: 0.085, lfoRate: 0.08, lfoDepth: 0.055 });
      this._addNoise(reg, input, { filterType: 'bandpass', freq: 920, q: 0.8, gain: 0.032, lfoRate: 0.13, lfoDepth: 0.022 });
    } else if (channel.id === 'night') {
      this._addNoise(reg, input, { filterType: 'lowpass', freq: 460, q: 0.5, gain: 0.028 });
      this._every(reg, 850, 2300, () => this._cricket(reg, input), 700);
    }
    return { channel, input, reg };
  }

  async _addAmbient(id) {
    await this.ensure();
    if (this.channels.has(id)) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.ambientBus);
    const entry = { id, gain, reg: null, input: null };
    const built = this._ambientChannelAppend({ ...entry, id });
    entry.reg = built.reg;
    entry.input = built.input;
    this.channels.set(id, entry);
    gain.gain.setTargetAtTime(0.88, this.ctx.currentTime, 0.08);
  }

  async _removeAmbient(id) {
    const entry = this.channels.get(id);
    if (!entry) return;
    this.channels.delete(id);
    entry.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    setTimeout(() => {
      this._clearReg(entry.reg);
      try { entry.gain.disconnect(); } catch { /* ignore */ }
    }, 420);
  }

  async toggleAmbient(id) {
    if (!AMBIENTS.some((ambient) => ambient.id === id)) return;
    await this.ensure();
    if (this.ambientOn.has(id)) {
      this.ambientOn.delete(id);
      await this._removeAmbient(id);
    } else {
      this.ambientOn.add(id);
      await this._addAmbient(id);
    }
    this.notify();
  }

  async setAmbients(ids = []) {
    await this.ensure();
    const next = new Set(ids.filter((id) => AMBIENTS.some((ambient) => ambient.id === id)));
    for (const id of Array.from(this.ambientOn)) {
      if (!next.has(id)) {
        this.ambientOn.delete(id);
        await this._removeAmbient(id);
      }
    }
    for (const id of next) {
      if (!this.ambientOn.has(id)) {
        this.ambientOn.add(id);
        await this._addAmbient(id);
      }
    }
    this.notify();
  }

  async chime() {
    try {
      await this.ensure();
      if (!this.ctx || this.ctx.state !== 'running') return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, index) => {
        const when = this.ctx.currentTime + index * 0.16;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const amp = this.ctx.createGain();
        amp.gain.setValueAtTime(0.0001, when);
        amp.gain.exponentialRampToValueAtTime(0.14, when + 0.03);
        amp.gain.exponentialRampToValueAtTime(0.0001, when + 1.15);
        osc.connect(amp);
        amp.connect(this.master);
        osc.start(when);
        osc.stop(when + 1.25);
      });
    } catch {
      // chime is best-effort only
    }
  }
}

export const sound = new SoundEngine();
