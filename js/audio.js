// Sons do jogo. A simulação não toca nada: combat.js só ENFILEIRA um som em state.sounds,
// e o laço principal (main.js) drena essa fila e toca. Assim a lógica continua testável
// sem DOM e o áudio nunca atrasa a simulação.
//
// O navegador só libera som depois de um gesto do jogador (clique/tecla): até lá os sons
// são descartados e o estado "mudo" fica guardado em localStorage.

const MUTE_KEY = 'stackTower.muted';
// Limites separados impedem que rajadas de tiros ou mortes simultâneas dominem o áudio.
const MAX_SOUNDS_PER_SECOND = 8;
const MAX_WEAPON_SOUNDS_PER_SECOND = 12;

const WEAPON_SOUNDS = Object.freeze({
  flecha:   { type: 'triangle', startHz: 950, endHz: 260, duration: 0.08, volume: 0.18, cooldownMs: 90 },
  fogo:     { type: 'square',   startHz: 280, endHz: 120, duration: 0.05, volume: 0.12, cooldownMs: 100 },
  canhao:   { type: 'sawtooth',startHz: 150, endHz: 48,  duration: 0.24, volume: 0.22, cooldownMs: 180 },
  raio:     { type: 'sawtooth',startHz: 720, endHz: 130, duration: 0.16, volume: 0.16, cooldownMs: 110 },
  tesla:    { type: 'square',   startHz: 1500,endHz: 340, duration: 0.13, volume: 0.13, cooldownMs: 110 },
  bume:     { type: 'triangle', startHz: 330, endHz: 850, duration: 0.14, volume: 0.15, cooldownMs: 110 },
  onda:     { type: 'sine',     startHz: 170, endHz: 560, duration: 0.25, volume: 0.17, cooldownMs: 150 },
  truck:    { type: 'sawtooth',startHz: 100, endHz: 52,  duration: 0.16, volume: 0.16, cooldownMs: 220 },
  cyclone:  { type: 'sine',     startHz: 480, endHz: 145, duration: 0.2,  volume: 0.15, cooldownMs: 220 }
});

export const SOUND_SRC = Object.freeze({
  morteAlvo: 'assets/audio/morte-alvo.m4a'
});

export function createAudio(options = {}) {
  const sources = { ...SOUND_SRC, ...(options.sources || {}) };
  const clips = new Map();
  const AudioContextConstructor = globalThis.AudioContext || globalThis.webkitAudioContext;
  let unlocked = false;
  let muted = false;
  let audioContext = null;
  let masterGain = null;
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false; // modo privado do navegador: segue sem lembrar a escolha
  }
  let playedThisSecond = 0;
  let secondStart = 0;
  let weaponSoundsThisSecond = 0;
  let weaponSecondStart = 0;
  const lastWeaponSoundAt = new Map();

  for (const [id, src] of Object.entries(sources)) {
    const audio = new Audio(src);
    audio.preload = 'auto';
    clips.set(id, audio);
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    if (AudioContextConstructor) {
      audioContext = new AudioContextConstructor();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.35;
      masterGain.connect(audioContext.destination);
      const resumed = audioContext.resume();
      if (resumed && resumed.catch) resumed.catch(() => {});
    }
    // toca e para na hora: o gesto do jogador libera os sons seguintes
    for (const audio of clips.values()) {
      audio.volume = 0;
      const played = audio.play();
      if (played && played.then) played.then(() => audio.pause()).catch(() => {});
      audio.volume = 1;
    }
  }

  function playWeaponSound(id, now) {
    const profile = WEAPON_SOUNDS[id];
    if (!profile || !audioContext || audioContext.state === 'closed') return false;
    if (now - weaponSecondStart >= 1000 || now < weaponSecondStart) {
      weaponSecondStart = now;
      weaponSoundsThisSecond = 0;
    }
    if (weaponSoundsThisSecond >= MAX_WEAPON_SOUNDS_PER_SECOND ||
        now - (lastWeaponSoundAt.get(id) ?? -Infinity) < profile.cooldownMs) return false;

    const start = audioContext.currentTime;
    const end = start + profile.duration;
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = profile.type;
    oscillator.frequency.setValueAtTime(profile.startHz, start);
    oscillator.frequency.exponentialRampToValueAtTime(profile.endHz, end);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(profile.volume, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.start(start);
    oscillator.stop(end + 0.01);

    lastWeaponSoundAt.set(id, now);
    weaponSoundsThisSecond++;
    return true;
  }

  return {
    get muted() { return muted; },

    // Chamado no primeiro clique/tecla da página.
    unlock,

    setMuted(value) {
      muted = Boolean(value);
      try {
        localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // sem localStorage: o mudo vale só nesta partida
      }
    },

    toggle() {
      this.setMuted(!muted);
      return muted;
    },

    // Toca o som id; devolve false quando não tocou (mudo, bloqueado ou fora do limite).
    play(id, now = performance.now()) {
      if (muted || !unlocked) return false;
      if (id.startsWith('weapon:')) return playWeaponSound(id.slice(7), now);

      const clip = clips.get(id);
      if (!clip) return false;
      if (now - secondStart >= 1000) {
        secondStart = now;
        playedThisSecond = 0;
      }
      if (playedThisSecond >= MAX_SOUNDS_PER_SECOND) return false;
      playedThisSecond++;
      const sound = clip.cloneNode(); // clona para vários alvos poderem soar ao mesmo tempo
      sound.volume = 1;
      const played = sound.play();
      if (played && played.catch) played.catch(() => {});
      return true;
    },

    // Toca tudo o que a simulação enfileirou desde o último quadro.
    drain(state, now = performance.now()) {
      if (!state || !state.sounds || state.sounds.length === 0) return 0;
      let count = 0;
      for (const id of state.sounds) if (this.play(id, now)) count++;
      state.sounds.length = 0;
      return count;
    }
  };
}
