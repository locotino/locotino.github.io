// Sons do jogo. A simulação não toca nada: combat.js só ENFILEIRA um som em state.sounds,
// e o laço principal (main.js) drena essa fila e toca. Assim a lógica continua testável
// sem DOM e o áudio nunca atrasa a simulação.
//
// O navegador só libera som depois de um gesto do jogador (clique/tecla): até lá os sons
// são descartados e o estado "mudo" fica guardado em localStorage.

const MUTE_KEY = 'stackTower.muted';
// Um alvo morto por tiro vira vários num mesmo quadro (canhão, tesla); o mesmo som tocando
// 10 vezes ao mesmo tempo vira estouro de volume, então limitamos os disparos por segundo.
const MAX_SOUNDS_PER_SECOND = 8;

export const SOUND_SRC = Object.freeze({
  morteAlvo: 'assets/audio/morte-alvo.m4a'
});

export function createAudio(options = {}) {
  const sources = { ...SOUND_SRC, ...(options.sources || {}) };
  const clips = new Map();
  let unlocked = false;
  let muted = false;
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false; // modo privado do navegador: segue sem lembrar a escolha
  }
  let playedThisSecond = 0;
  let secondStart = 0;

  for (const [id, src] of Object.entries(sources)) {
    const audio = new Audio(src);
    audio.preload = 'auto';
    clips.set(id, audio);
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    // toca e para na hora: o gesto do jogador libera os sons seguintes
    for (const audio of clips.values()) {
      audio.volume = 0;
      const played = audio.play();
      if (played && played.then) played.then(() => audio.pause()).catch(() => {});
      audio.volume = 1;
    }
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
      const clip = clips.get(id);
      if (!clip || muted || !unlocked) return false;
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
