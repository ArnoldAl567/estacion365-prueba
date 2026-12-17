import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { LocalOperationsApi } from '../../../../services/local-operations-api.service';
const SOUND_PREFERENCE_KEY = 'estacion-ops-sound';
@Injectable()
export class OperationsSound {
  private readonly api = inject(LocalOperationsApi);
  readonly sound = signal(false);
  readonly soundReady = signal(false);
  private audio?: AudioContext;
  private bellOutput?: GainNode;
  constructor() {
    const unlock = () => this.unlockSoundOnInteraction();
    window.addEventListener('click', unlock);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('click', unlock);
      this.muteSound(false);
      if (this.audio) {
        this.audio.onstatechange = null;
        void this.audio.close();
      }
    });
  }
  async toggleSound(): Promise<void> {
    if (this.sound()) {
      this.muteSound();
      return;
    }
    this.sound.set(true);
    this.saveSoundPreference();
    if (await this.resumeSound()) {
      await this.playSound();
    }
  }
  muteSound(savePreference = true): void {
    this.sound.set(false);
    this.soundReady.set(false);
    if (savePreference)
      this.saveSoundPreference();
    this.bellOutput?.disconnect();
    this.bellOutput = undefined;
  }
  private saveSoundPreference(): void {
    const user = this.api.user();
    if (!user)
      return;
    try {
      window.localStorage.setItem(`${SOUND_PREFERENCE_KEY}:${user.id}`, this.sound() ? '1' : '0');
      if (window.sessionStorage.getItem(SOUND_PREFERENCE_KEY) === String(user.id)) {
        window.sessionStorage.removeItem(SOUND_PREFERENCE_KEY);
      }
    }
    catch {
      // La preferencia sigue activa en memoria si el almacenamiento está bloqueado.
    }
  }
  restoreSound(): void {
    this.muteSound(false);
    const user = this.api.user();
    if (!user)
      return;
    let enabled = false;
    try {
      const key = `${SOUND_PREFERENCE_KEY}:${user.id}`;
      let saved = window.localStorage.getItem(key);
      if (saved === null && window.sessionStorage.getItem(SOUND_PREFERENCE_KEY) === String(user.id)) {
        saved = '1';
        window.localStorage.setItem(key, saved);
        window.sessionStorage.removeItem(SOUND_PREFERENCE_KEY);
      }
      enabled = saved === '1';
    }
    catch {
      return;
    }
    this.sound.set(enabled);
    if (enabled)
      void this.resumeSound();
  }
  unlockSoundOnInteraction(): void {
    if (this.sound() && !this.soundReady())
      void this.resumeSound();
  }
  private async resumeSound(): Promise<boolean> {
    if (!this.sound() || !this.api.user())
      return false;
    try {
      if (!this.audio) {
        const audio = new AudioContext();
        audio.onstatechange = () => this.soundReady.set(this.sound() && audio.state === 'running');
        this.audio = audio;
      }
      if (this.audio.state !== 'running')
        await this.audio.resume();
      const ready = this.sound() && this.audio.state === 'running';
      this.soundReady.set(ready);
      return ready;
    }
    catch {
      this.soundReady.set(false);
      return false;
    }
  }
  async playSound(pattern: 'arrival' | 'status' | 'delay' = 'arrival'): Promise<void> {
    const audio = this.audio;
    if (!this.sound() || !audio || audio.state === 'closed')
      return;
    if (audio.state !== 'running' && !(await this.resumeSound()))
      return;
    if (!this.sound() || audio.state !== 'running')
      return;
    // Reemplaza cualquier repique activo para evitar que se sumen los picos.
    this.bellOutput?.disconnect();
    const output = audio.createGain();
    output.connect(audio.destination);
    this.bellOutput = output;
    // Los armónicos agudos se apagan antes, como en una campanilla de metal.
    const partials = [
      { frequency: 1150, level: 0.5, decay: 0.19 },
      { frequency: 1646, level: 0.15, decay: 0.11 },
      { frequency: 2495, level: 0.12, decay: 0.08 },
      { frequency: 3428, level: 0.1, decay: 0.05 },
      { frequency: 4712, level: 0.04, decay: 0.027 },
    ];
    const firstStrike = audio.currentTime + 0.01;
    const strikes = pattern === 'delay' ? [0, 0.2, 0.65, 0.85] : pattern === 'arrival' ? [0, 0.4, 0.8] : [0];
    for (const offset of strikes) {
      const start = firstStrike + offset;
      for (const { frequency, level, decay } of partials) {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(level, start + 0.004);
        gain.gain.setTargetAtTime(0, start + 0.004, decay);
        oscillator.connect(gain).connect(output);
        oscillator.start(start);
        oscillator.stop(start + 1);
      }
    }
  }
}
