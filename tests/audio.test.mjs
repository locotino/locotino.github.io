import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../js/audio.js';

class FakeAudio {
  constructor(src) {
    this.src = src;
    this.volume = 1;
  }
  cloneNode() { return new FakeAudio(this.src); }
  play() { return Promise.resolve(); }
  pause() {}
}

class FakeAudioParam {
  setValueAtTime(value) { this.value = value; }
  exponentialRampToValueAtTime(value) { this.value = value; }
}

class FakeAudioContext {
  static instances = [];
  constructor() {
    this.state = 'suspended';
    this.currentTime = 0;
    this.destination = {};
    this.oscillators = [];
    FakeAudioContext.instances.push(this);
  }
  createGain() {
    return { gain: new FakeAudioParam(), connect() {} };
  }
  createOscillator() {
    const oscillator = {
      frequency: new FakeAudioParam(),
      connect() {},
      start(when) { this.startedAt = when; },
      stop(when) { this.stoppedAt = when; }
    };
    this.oscillators.push(oscillator);
    return oscillator;
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
}

test('efeitos de arma são sintetizados no Web Audio e respeitam desbloqueio e mudo', () => {
  const previousAudio = globalThis.Audio;
  const previousAudioContext = globalThis.AudioContext;
  globalThis.Audio = FakeAudio;
  globalThis.AudioContext = FakeAudioContext;

  try {
    FakeAudioContext.instances.length = 0;
    const audio = createAudio();
    assert.equal(audio.play('weapon:flecha', 1000), false, 'o áudio ainda não foi desbloqueado');
    audio.unlock();

    assert.equal(audio.play('weapon:flecha', 1000), true);
    assert.equal(audio.play('weapon:flecha', 1050), false, 'a mesma arma tem limite de repetição');
    for (const [index, id] of ['fogo', 'canhao', 'raio', 'tesla', 'bume', 'onda', 'truck', 'cyclone'].entries()) {
      assert.equal(audio.play(`weapon:${id}`, 1200 + index * 100), true, `${id} deve ter um som`);
    }

    const context = FakeAudioContext.instances[0];
    assert.equal(context.state, 'running');
    assert.equal(context.oscillators.length, 9);
    assert.ok(context.oscillators.every(oscillator =>
      Number.isFinite(oscillator.startedAt) && oscillator.stoppedAt > oscillator.startedAt));

    audio.setMuted(true);
    assert.equal(audio.play('weapon:flecha', 3000), false);
    assert.equal(context.oscillators.length, 9, 'mudo não cria novas vozes');
  } finally {
    if (previousAudio === undefined) delete globalThis.Audio;
    else globalThis.Audio = previousAudio;
    if (previousAudioContext === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = previousAudioContext;
  }
});
