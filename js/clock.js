// Relógio da simulação: transforma o tempo real que passou em passos fixos de simulação.
// Fica separado do main.js (que depende do navegador) para poder ser testado no Node.

export function createSimulationClock({ stepSeconds, maxCatchUpSeconds, startMs = null }) {
  let lastMs = startMs;
  let accumulator = 0;      // segundos reais ainda não simulados
  let discarded = 0;        // segundos que passaram do limite e foram descartados

  return {
    get discardedSeconds() { return discarded; },

    // nowMs   relógio atual em milissegundos (performance.now())
    // runStep chamada uma vez por passo, com stepSeconds
    // isOver  quando devolve true, para de simular (a partida acabou)
    // Devolve quantos passos rodou.
    tick(nowMs, runStep, isOver = () => false) {
      if (lastMs === null) lastMs = nowMs;
      accumulator += (nowMs - lastMs) / 1000;
      lastMs = nowMs;

      // Ficou muito tempo parado: recupera só o máximo permitido.
      if (accumulator > maxCatchUpSeconds) {
        discarded += accumulator - maxCatchUpSeconds;
        accumulator = maxCatchUpSeconds;
      }

      let steps = 0;
      while (accumulator >= stepSeconds && !isOver()) {
        runStep(stepSeconds);
        accumulator -= stepSeconds;
        steps++;
      }
      if (isOver()) accumulator = 0;
      return steps;
    }
  };
}
