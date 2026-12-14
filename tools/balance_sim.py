"""
Simulador de balanceamento do STACK TOWER.

Lê os números DIRETO de js/config.js (as linhas "export const ..." e a lista WEAPONS),
então não existe cópia de valores aqui: mude o config e rode de novo.

    python tools/balance_sim.py              # tabelas de referência
    python tools/balance_sim.py --sim        # + partida simulada (torre automática)
    python tools/balance_sim.py --sim --segundos 600 --estrategia investir

O que ele calcula:
  1. DPS "ideal" de cada arma por nível de melhoria (sem mira, sem desvio, sem overkill).
  2. Tempo para matar (TTK) um alvo de cada onda.
  3. Vida/dano recebido: quanto tempo a torre leva para matar uma onda inteira.
  4. Simulação: uma torre que compra espaços e melhorias com o dinheiro que ganha,
     até o limite da partida, para conferir o ritmo de progressão.
"""
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "js" / "config.js"


# ---------------------------------------------------------------- leitura do config
def load_config(path=CONFIG):
    src = path.read_text(encoding="utf-8")
    # remove comentários de linha para não confundir o parser
    clean = re.sub(r"//[^\n]*", "", src)
    clean = re.sub(r"^\s*WEAPONS\.forEach\(Object\.freeze\);\s*$", "", clean, flags=re.M)
    clean = re.sub(r"^\s*Object\.freeze\(WEAPONS\);\s*$", "", clean, flags=re.M)

    env = {"math": math}

    def const(name):
        m = re.search(rf"export\s+const\s+{name}\s*=\s*", clean)
        if not m:
            raise KeyError(f"{name} não encontrado em {path}")
        start = m.end()
        depth = 0
        quote = None
        for i in range(start, len(clean)):
            ch = clean[i]
            if quote:
                if ch == quote:
                    quote = None
            elif ch in "'\"":
                quote = ch
            elif ch in "([{":
                depth += 1
            elif ch in ")]}":
                depth -= 1
            elif ch == ";" and depth <= 0:
                return eval_js(clean[start:i].strip())
        raise ValueError(f"não achei o fim de {name}")

    def eval_js(text):
        text = text.replace("Object.freeze(", "(")
        text = re.sub(r"\.freeze\(", "(", text)
        text = text.replace("Math.PI", str(math.pi))
        text = text.replace("true", "True").replace("false", "False")
        text = re.sub(r"([{,]\s*)([A-Za-z_$][\w$]*)\s*:", r"\1'\2':", text)  # chaves JS -> Python
        return eval(text, {"__builtins__": {}}, env)

    cfg = {}
    for name in ["WEAPONS", "WEAPON_SLOT_COUNT", "WEAPON_SLOT_PRICE", "STARTING_MONEY", "INITIAL_STATS",
                 "TOWER", "TOWER_XP", "ENEMIES_PER_WAVE", "MAX_WAVES", "ENEMY_SPAWN_INTERVAL_SECONDS",
                 "MAX_LIVE_TARGETS", "WAVE_DURATION_SECONDS", "MONEY_PER_KILL", "PASSIVE", "ENEMY",
                 "ARMOR_DAMAGE_REDUCTION_PER_POINT", "BOSS", "WAVE_CLEAR_REWARD", "FIREBALL",
                 "WEAPON_SLOT_UPGRADE_COSTS", "WEAPON_SLOT_UPGRADE_MAX_LEVEL",
                 "FIRE_REPEAT_HIT_DAMAGE_BASE", "FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL",
                 "ARROW_POISON_BASE_MAX_HP_PERCENT", "ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL",
                 "ARROW_POISON_TICK_INTERVAL_SECONDS", "ARROW_POISON_DURATION_SECONDS",
                 "BOOMERANG", "WAVE_ATTACK"]:
        value = const(name)
        cfg[name] = value
        env[name] = value
    return cfg


# ---------------------------------------------------------------- fórmulas do jogo
def tower_damage(cfg, level):
    c = max(0, min(level, cfg["TOWER"]["maxLevel"]) - 1)
    return cfg["TOWER"]["baseDamage"] + cfg["TOWER"]["damageIncrement"] * c * (c + 1) / 2


def xp_to_next(cfg, level):
    x = cfg["TOWER_XP"]
    return math.floor(x["firstLevel"] * x["growth"] ** (level - 1) + 0.5)


def xp_per_kill(cfg, wave):
    x = cfg["TOWER_XP"]
    i = min(cfg["MAX_WAVES"] - 1, max(0, wave - 1))
    return math.floor(x["perKill"] + x["waveGrowthAmount"] * (i / cfg["MAX_WAVES"]) ** 4 + 0.5)


def wave_hp(cfg, wave):
    """Vida comum: baseHp + hpGrowthAmount × ((onda-1)/100)^4 — igual a enemies.js."""
    e = cfg["ENEMY"]
    i = max(0, wave - 1)
    return math.floor(e["baseHp"] + e["hpGrowthAmount"] * (i / 100) ** 4 + 0.5)


def boss_hp(cfg, wave):
    """Vida do chefe: mesma curva aditiva dos comuns, com baseHp própria."""
    e = cfg["ENEMY"]
    i = max(0, wave - 1)
    return math.floor(cfg["BOSS"]["baseHp"] + e["hpGrowthAmount"] * (i / 100) ** 4 + 0.5)


def passive_bonus(cfg, weapons, effect):
    """Soma dos bônus de uma passiva equipada (igual a js/passives.js)."""
    total = 0.0
    for w in weapons:
        if w["on"] and w.get("passive") and w.get("effect") == effect:
            total += cfg["PASSIVE"][effect] + w["slot_level"] * w["passivePerLevel"]
    return total


def gold_multiplier(cfg, weapons):
    return 1 + passive_bonus(cfg, weapons, "ouro")


def damage_multiplier(cfg, weapons):
    return 1 + passive_bonus(cfg, weapons, "dano")


def rate_multiplier(cfg, weapons):
    return 1 + passive_bonus(cfg, weapons, "cadencia")


def weapon_damage(cfg, w, level, slot_level, mult=1.0):
    if w.get("passive"):
        return 0  # passiva não causa dano
    dmg = tower_damage(cfg, level) * mult * w["damagePercent"] * (1 + slot_level * w["damagePerLevel"]) / 100
    return max(1, round(dmg))


def weapon_cooldown(cfg, w, slot_level, mult=1.0):
    return 1 / (cfg["INITIAL_STATS"]["rate"] * mult * w["rate"] * (1 + slot_level * w["ratePerLevel"]))


def apply_damage(cfg, target, damage):
    reduction = min(1.0, max(0.0, target.get("armor", 0) * cfg["ARMOR_DAMAGE_REDUCTION_PER_POINT"]))
    target["hp"] -= damage * (1 - reduction)


def weapon_dps(cfg, w, level, slot_level, enemies=1):
    """DPS teórico de um disparo único (sem overkill, sem tempo de mira)."""
    dmg = weapon_damage(cfg, w, level, slot_level)
    shots = 1 / weapon_cooldown(cfg, w, slot_level)
    wid = w["id"]
    if wid == "tesla":
        n = min(enemies, cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"] + 1) if slot_level < cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"] else enemies
        return dmg * shots * n
    if wid == "bume":
        # acerta até 1 + slotLevel alvos por arremesso, respeitando hitCooldown
        n = min(enemies, 1 + slot_level)
        return dmg * shots * n
    if wid == "onda":
        # arco cresce com a melhoria; aproximação: fração do círculo coberta pelo arco
        prog = min(1, slot_level / cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"])
        arc = cfg["WAVE_ATTACK"]["baseArcDegrees"] + (360 - cfg["WAVE_ATTACK"]["baseArcDegrees"]) * prog
        return dmg * shots * max(1, min(enemies, arc / 360 * enemies))
    if wid == "fogo":
        # combo: +10% por acerto seguido (cresce sem limite). Dano médio dos 10 primeiros acertos.
        base = cfg["FIRE_REPEAT_HIT_DAMAGE_BASE"] + slot_level * cfg["FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL"]
        avg = sum(1 + i * base for i in range(10)) / 10
        return dmg * shots * avg
    if wid == "flecha":
        # + veneno: % da vida máx por acerto, renovado a cada acerto, 1 pulso por segundo
        return dmg * shots
    if wid == "raio":
        # Fire Ball: explosão (fração do tiro em quem está perto) + fogo no alvo que não acumula.
        # O fogo é contínuo, então aqui só entra o DPS por segundo de fogo do alvo atingido.
        burn = cfg["FIREBALL"]["burnPercent"] + slot_level * cfg["FIREBALL"]["burnPercentPerLevel"]
        return dmg * shots + dmg * burn
    return dmg * shots


def arrow_poison_dps(cfg, w, slot_level, target_hp):
    pct = cfg["ARROW_POISON_BASE_MAX_HP_PERCENT"] + slot_level * cfg["ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL"]
    hits_per_sec = 1 / weapon_cooldown(cfg, w, slot_level)
    # o veneno empilha e dá 1 pulso por segundo enquanto houver acertos
    stacks = min(hits_per_sec, 1 / cfg["ARROW_POISON_TICK_INTERVAL_SECONDS"])
    return target_hp * pct * stacks


# ---------------------------------------------------------------- simulação
def simulate(cfg, seconds=600, strategy="equilibrado", seed=1):
    rng = seed
    def rand():
        nonlocal rng
        rng = (rng * 1103515245 + 12345) % (2 ** 31)
        return rng / (2 ** 31)

    weapons = [dict(w, slot_level=0, on=False, cool=0.0) for w in cfg["WEAPONS"]]
    slots = [None] * cfg["WEAPON_SLOT_COUNT"]
    gold = cfg["INITIAL_STATS"]["gold"]
    level, xp, wave = 1, 0, 1
    targets = []  # dicts: hp, maxHp, theta, omega
    queue = []    # (remaining, hp, cooldown, boss, wave)
    kills = kills_toward = 0
    spent = 0
    wave_time = cfg["WAVE_DURATION_SECONDS"]
    t = 0.0
    dt = 1 / 60
    game_over = None
    wave_log = []
    R = cfg["ENEMY"]["orbitRadius"]
    omega_variants = cfg["ENEMY"]["omegaVariants"]
    next_id = 0
    dps_window = []

    def spawn(hp, boss=False, spawn_wave=None):
        nonlocal next_id
        targets.append({"id": next_id, "hp": hp, "maxHp": hp, "boss": boss,
                        "armor": cfg["BOSS"]["armor"] if boss else 0,
                        "wave": wave if spawn_wave is None else spawn_wave,
                        "theta": cfg["ENEMY"]["spawnAngle"],
                        "omega": cfg["ENEMY"]["baseOmega"] + ((next_id + 1) % omega_variants) * cfg["ENEMY"]["omegaStep"],
                        "poison": 0.0})
        next_id += 1

    def pay_clear_reward():
        """Venceu a onda (limpou tudo antes do tempo): prêmio fixo, como em waves.js."""
        nonlocal gold
        gold += cfg["WAVE_CLEAR_REWARD"]

    def boss_wave(w):
        every = cfg["BOSS"]["everyWaves"]
        return every > 0 and w % every == 0

    def new_wave():
        nonlocal wave, wave_time
        if wave >= cfg["MAX_WAVES"]:
            return
        wave += 1
        wave_time = cfg["WAVE_DURATION_SECONDS"]
        if boss_wave(wave):  # o chefe aparece antes dos inimigos comuns da onda
            queue.append([1, boss_hp(cfg, wave), cfg["ENEMY_SPAWN_INTERVAL_SECONDS"], True, wave])
        queue.append([cfg["ENEMIES_PER_WAVE"], wave_hp(cfg, wave),
                      cfg["ENEMY_SPAWN_INTERVAL_SECONDS"], False, wave])

    queue.append([cfg["ENEMIES_PER_WAVE"], wave_hp(cfg, 1),
                  cfg["ENEMY_SPAWN_INTERVAL_SECONDS"], False, 1])

    def spend():
        """Torre automática: compra espaço vazio e melhora a arma com melhor custo-benefício."""
        nonlocal gold, spent
        # 1) espaços vazios se ainda houver arma não equipada
        free_w = [w for w in weapons if not w["on"]]
        for i, s in enumerate(slots):
            if s is None and free_w and gold >= cfg["WEAPON_SLOT_PRICE"]:
                gold -= cfg["WEAPON_SLOT_PRICE"]
                spent += cfg["WEAPON_SLOT_PRICE"]
                w = free_w[int(rand() * len(free_w))]
                w["on"] = True
                w["slot_level"] = 0
                slots[i] = w
                free_w = [x for x in weapons if not x["on"]]
            elif s is not None:
                # 2) melhorias
                lvl = s["slot_level"]
                if lvl < cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"]:
                    cost = cfg["WEAPON_SLOT_UPGRADE_COSTS"][lvl]
                    if gold >= cost:
                        gold -= cost
                        spent += cost
                        s["slot_level"] += 1
                if strategy == "equilibrado" and gold < cfg["WEAPON_SLOT_PRICE"]:
                    break

    while t < seconds and game_over is None:
        t += dt
        wave_time -= dt
        if wave_time <= 0:
            new_wave()
        for tg in targets:
            tg["theta"] += tg["omega"] * dt
        # spawn
        if queue:
            q = queue[0]
            q[2] -= dt
            while queue and q[2] <= 0 and q[0] > 0:
                spawn(q[1], q[3], q[4])
                q[0] -= 1
                if sum(cfg["BOSS"]["liveTargetsSlots"] if t.get("boss") else 1 for t in targets) > cfg["MAX_LIVE_TARGETS"]:
                    game_over = f"alvos vivos > {cfg['MAX_LIVE_TARGETS']} (onda {wave})"
                    break
                q[2] += cfg["ENEMY_SPAWN_INTERVAL_SECONDS"]
            if queue and q[0] == 0:
                queue.pop(0)
        if game_over:
            break
        # veneno
        for tg in list(targets):
            if tg["poison"] > 0:
                apply_damage(cfg, tg, tg["maxHp"] * tg["poison"] * dt)
                tg["poison"] = max(0.0, tg["poison"] - dt)
        # bônus das passivas equipadas (muda assim que uma é comprada ou melhorada)
        dmg_mult = damage_multiplier(cfg, weapons)
        rate_mult = rate_multiplier(cfg, weapons)
        kill_reward = round(cfg["MONEY_PER_KILL"] * gold_multiplier(cfg, weapons))
        # armas: cada arma atira no alvo mais próximo (uma por vez) e aplica dano
        for w in weapons:
            if not w["on"] or w.get("passive"):
                continue  # passivas não atiram
            w["cool"] -= dt
            if w["cool"] > 0 or not targets:
                continue
            w["cool"] = weapon_cooldown(cfg, w, w["slot_level"], rate_mult)
            dmg = weapon_damage(cfg, w, level, w["slot_level"], dmg_mult)
            wid = w["id"]
            if wid == "tesla":
                n = len(targets) if w["slot_level"] >= cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"] else min(len(targets), w["slot_level"] + 1)
                order = sorted(targets, key=lambda x: x["theta"])
                for tg in order[:n]:
                    apply_damage(cfg, tg, dmg)
            elif wid == "onda":
                prog = min(1, w["slot_level"] / cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"])
                arc = cfg["WAVE_ATTACK"]["baseArcDegrees"] + (360 - cfg["WAVE_ATTACK"]["baseArcDegrees"]) * prog
                n = max(1, int(round(len(targets) * arc / 360)))
                order = sorted(targets, key=lambda x: x["theta"])
                for tg in order[:n]:
                    apply_damage(cfg, tg, dmg)
            elif wid == "bume":
                n = min(len(targets), 1 + w["slot_level"])
                order = sorted(targets, key=lambda x: x["theta"])
                for tg in order[:n]:
                    apply_damage(cfg, tg, dmg)
            elif wid == "fogo":
                tg = min(targets, key=lambda x: x["id"])
                base = cfg["FIRE_REPEAT_HIT_DAMAGE_BASE"] + w["slot_level"] * cfg["FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL"]
                apply_damage(cfg, tg, dmg * (1 + (w.get("combo", 0)) * base))
                w["combo"] = w.get("combo", 0) + 1
            elif wid == "flecha":
                tg = min(targets, key=lambda x: x["id"])
                apply_damage(cfg, tg, dmg)
                tg["poison"] += cfg["ARROW_POISON_BASE_MAX_HP_PERCENT"] + w["slot_level"] * cfg["ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL"]
            else:  # canhao / raio
                tg = min(targets, key=lambda x: x["id"])
                apply_damage(cfg, tg, dmg)
        # mortes
        for tg in list(targets):
            if tg["hp"] <= 0:
                targets.remove(tg)
                kills += 1
                kills_toward += 1
                # chefe paga e dá mais XP, mas conta como um abate só
                earned_xp = xp_per_kill(cfg, tg["wave"])
                if tg.get("boss"):
                    gold += cfg["BOSS"]["goldReward"]
                    xp += earned_xp * cfg["BOSS"]["xpScale"]
                else:
                    gold += kill_reward
                    xp += earned_xp
                while level < cfg["TOWER"]["maxLevel"] and xp >= xp_to_next(cfg, level):
                    xp -= xp_to_next(cfg, level)
                    level += 1
                if level == cfg["TOWER"]["maxLevel"]:
                    xp = 0
                if kills_toward >= cfg["ENEMIES_PER_WAVE"]:
                    kills_toward -= cfg["ENEMIES_PER_WAVE"]
                    new_wave()
        if not targets and not queue:
            pay_clear_reward()   # onda vencida
            if wave >= cfg["MAX_WAVES"]:
                game_over = "ondas concluídas"
            else:
                new_wave()
        spend()
        if abs(t - round(t)) < dt / 2:
            wave_log.append((round(t), wave, level, len(targets), gold, sum(1 for s in slots if s),
                             sum(s["slot_level"] for s in slots if s)))
    return {
        "tempo": round(t, 1), "onda": wave, "nivel_torre": level, "kills": kills,
        "ouro": gold, "armas": sum(1 for s in slots if s), "melhorias": sum(s["slot_level"] for s in slots if s),
        "gasto": spent,
        "fim": game_over or "sobreviveu até o fim do tempo",
        "log": wave_log,
    }


# ---------------------------------------------------------------- relatórios
def tabela_dps(cfg, level, enemies=6):
    print(f"\n=== DPS teórico — torre nível {level} (dano base {tower_damage(cfg, level):.0f}), {enemies} alvos ===")
    print(f"{'arma':<12}{'dano 0':>9}{'dano 8':>9}{'tiros/s 0':>11}{'tiros/s 8':>11}{'DPS 0':>10}{'DPS 8':>10}{'DPS/nível':>11}")
    linhas = []
    for w in cfg["WEAPONS"]:
        if w.get("passive"):
            print(f"{w['nome']:<12}  passiva ({w.get('effect')}): não atira, +"
                  f"{cfg['PASSIVE'][w.get('effect', 'dano')] * 100:.0f}% no nível 0")
            continue
        d0 = weapon_damage(cfg, w, level, 0)
        d8 = weapon_damage(cfg, w, level, cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"])
        r0 = 1 / weapon_cooldown(cfg, w, 0)
        r8 = 1 / weapon_cooldown(cfg, w, cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"])
        dps0 = weapon_dps(cfg, w, level, 0, enemies)
        dps8 = weapon_dps(cfg, w, level, cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"], enemies)
        linhas.append((w["nome"], d0, d8, r0, r8, dps0, dps8, dps8 / max(dps0, 0.01)))
        print(f"{w['nome']:<12}{d0:>9}{d8:>9}{r0:>11.2f}{r8:>11.2f}{dps0:>10.0f}{dps8:>10.0f}{dps8/dps0:>10.2f}x")
    return linhas


def tabela_ondas(cfg, arma_id="canhao", slot_level=0, nivel_torre_max=40):
    w = next(x for x in cfg["WEAPONS"] if x["id"] == arma_id)
    print(f"\n=== Vida dos alvos x dano da arma '{w['nome']}' (melhoria {slot_level}) ===")
    print(f"{'onda':>5}{'vida':>9}{'dano':>9}{'tiros p/ matar':>16}{'seg p/ matar':>14}{'onda inteira (s)':>19}")
    for wave in [1, 2, 3, 5, 8, 10, 15, 20, 25, 30, 40, 50]:
        hp = wave_hp(cfg, wave)
        # nível de torre plausível: ~1 nível a cada 1.5 onda (só para referência)
        level = min(nivel_torre_max, max(1, round(wave * 0.7)))
        dmg = weapon_damage(cfg, w, level, slot_level)
        shots = math.ceil(hp / dmg)
        ttk = shots * weapon_cooldown(cfg, w, slot_level)
        total = cfg["ENEMIES_PER_WAVE"] * ttk
        print(f"{wave:>5}{hp:>9}{dmg:>9}{shots:>16}{ttk:>14.2f}{total:>19.1f}")


def main():
    cfg = load_config()
    print("Config lido de", CONFIG.relative_to(ROOT))
    print(f"Torre: base {cfg['TOWER']['baseDamage']} + {cfg['TOWER']['damageIncrement']} acumulado/nível")
    print(f"Alvos: vida onda 1 = {cfg['ENEMY']['baseHp']}, "
          f"curva +{cfg['ENEMY']['hpGrowthAmount']:,} × (i/100)^4".replace(",", "."))
    print(f"Econ: R$ {cfg['MONEY_PER_KILL']}/morte · espaço R$ {cfg['WEAPON_SLOT_PRICE']} · "
          f"início R$ {cfg['INITIAL_STATS']['gold']} · melhorias {cfg['WEAPON_SLOT_UPGRADE_COSTS']}")
    tabela_dps(cfg, 1)
    tabela_dps(cfg, 10)
    tabela_dps(cfg, 25)
    for wid in ("flecha", "fogo", "canhao", "raio", "tesla", "bume", "onda"):
        tabela_ondas(cfg, wid, 0)
    if "--sim" in sys.argv:
        secs = 600
        strat = "equilibrado"
        if "--segundos" in sys.argv:
            secs = int(sys.argv[sys.argv.index("--segundos") + 1])
        if "--estrategia" in sys.argv:
            strat = sys.argv[sys.argv.index("--estrategia") + 1]
        for seed in (1, 2, 3):
            r = simulate(cfg, secs, strat, seed)
            print(f"\n=== SIMULAÇÃO (estratégia {strat}, seed {seed}, {secs}s) ===")
            print(json.dumps({k: v for k, v in r.items() if k != "log"}, ensure_ascii=False, indent=2))
            print("tempo | onda | nível | vivos | ouro | armas | melhorias")
            for row in r["log"][:: max(1, len(r["log"]) // 12)]:
                print("  ", row)


if __name__ == "__main__":
    main()
