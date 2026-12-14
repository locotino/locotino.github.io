"""Validador rápido do config.js sem Node.

    python tools/check_config.py

Lê js/config.js (só as linhas "export const ...") e confere com conta à mão:
  - todas as armas têm os campos que o jogo usa;
  - a vida dos alvos segue a fórmula documentada no README;
  - o dano de cada arma segue dano da torre × damagePercent × (1 + melhorias × damagePerLevel).
"""
import math
import re
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MATH = types.SimpleNamespace(**{k: getattr(math, k) for k in dir(math) if not k.startswith("_")})
MATH.PI = math.pi


def load_config(path=ROOT / "js" / "config.js"):
    orig = path.read_text(encoding="utf-8")
    # tira os comentários de linha, mantendo o número de linhas
    clean = "\n".join(line.split("//")[0] for line in orig.split("\n"))
    clean = clean.replace("Object.freeze(", "(")
    clean = clean.replace("Math.PI", str(math.pi))
    clean = clean.replace("true", "True").replace("false", "False")
    clean = re.sub(r"([{,]\s*)([A-Za-z_$][\w$]*)\s*:(?!:)", r"\1'\2':", clean)  # chaves JS -> Python

    env = {"math": math}
    values = {}
    for name in ("WEAPONS", "WEAPON_SLOT_COUNT", "WEAPON_SLOT_PRICE", "STARTING_MONEY",
                 "INITIAL_STATS", "TOWER", "TOWER_XP", "ENEMIES_PER_WAVE", "MAX_WAVES", "ENEMY",
                 "MONEY_PER_KILL", "PASSIVE", "ARMOR_DAMAGE_REDUCTION_PER_POINT", "BOSS", "FIREBALL",
                 "WEAPON_SLOT_UPGRADE_COSTS", "WEAPON_SLOT_UPGRADE_MAX_LEVEL"):
        m = re.search(rf"export\s+const\s+{name}\s*=\s*", clean)
        if not m:
            raise SystemExit(f"{name} não encontrado em {path}")
        # encontra o ';' que fecha a declaração (respeitando parênteses e listas)
        depth, quote, end = 0, None, None
        for i in range(m.end(), len(clean)):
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
                end = i
                break
        value = eval(clean[m.end():end].strip(), {"__builtins__": {}}, env)
        values[name] = value
        env[name] = value
    return values


def main():
    cfg = load_config()
    enemy = cfg["ENEMY"]
    print(f"Armas: {len(cfg['WEAPONS'])} · vida base {enemy['baseHp']} · "
          f"curva +{enemy['hpGrowthAmount']:,} × (i/100)^4".replace(",", "."))

    ok = True
    for w in cfg["WEAPONS"]:
        # Passivas não atiram: exigem só o bônus de apoio, não os campos de tiro.
        required = (("passivePerLevel", "effect") if w.get("passive") else
                    ("damagePercent", "damagePerLevel", "rate", "ratePerLevel") +
                    (() if w.get("class") == "summon" else ("speed",)))
        for field in ("id", "nome") + required:
            if field not in w:
                ok = False
                print(f"  FALTA o campo {field} em {w.get('nome', w.get('id'))}")
    assert ok, "arma sem campo obrigatório"

    effects = [w["effect"] for w in cfg["WEAPONS"] if w.get("passive")]
    print(f"Passivas: {', '.join(effects)} · bônus base {cfg['PASSIVE']}")

    def tower_damage(level):
        steps = max(0, level - 1)
        return cfg["TOWER"]["baseDamage"] + cfg["TOWER"]["damageIncrement"] * steps * (steps + 1) / 2

    def wave_hp(wave):
        i = max(0, wave - 1)
        return math.floor(enemy["baseHp"] + enemy["hpGrowthAmount"] * (i / 100) ** 4 + 0.5)

    def boss_hp(wave):
        i = max(0, wave - 1)
        return math.floor(cfg["BOSS"]["baseHp"] + enemy["hpGrowthAmount"] * (i / 100) ** 4 + 0.5)

    print("\nVida dos alvos (fórmula do README):")
    for wave in (1, 2, 5, 10, 50, 100):
        print(f"  onda {wave:>3}: {wave_hp(wave):>12}")
    print(f"  chefe na onda 10: {boss_hp(10):>12}")
    print(f"  chefe na onda 100: {boss_hp(100):>10}")

    xp = 0
    for wave in range(1, cfg["MAX_WAVES"] + 1):
        i = min(cfg["MAX_WAVES"] - 1, max(0, wave - 1))
        per_kill = math.floor(cfg["TOWER_XP"]["perKill"] +
                              cfg["TOWER_XP"]["waveGrowthAmount"] * (i / cfg["MAX_WAVES"]) ** 4 + 0.5)
        xp += cfg["ENEMIES_PER_WAVE"] * per_kill
        if wave % cfg["BOSS"]["everyWaves"] == 0:
            xp += per_kill * cfg["BOSS"]["xpScale"]
    level = 1
    while level < cfg["TOWER"]["maxLevel"]:
        needed = math.floor(cfg["TOWER_XP"]["firstLevel"] *
                            cfg["TOWER_XP"]["growth"] ** (level - 1) + 0.5)
        if xp < needed:
            break
        xp -= needed
        level += 1
    print(f"\nXP ao derrotar todos os inimigos: nível {level}/{cfg['TOWER']['maxLevel']}")
    assert level == cfg["TOWER"]["maxLevel"], "XP insuficiente para alcançar o nível máximo na onda final"

    print("\nDano por tiro/contato (torre nível 10):")
    top = cfg["WEAPON_SLOT_UPGRADE_MAX_LEVEL"]
    for w in cfg["WEAPONS"]:
        if w.get("passive"):
            print(f"  {w['nome']:<12} passiva ({w['effect']}): "
                  f"+{cfg['PASSIVE'][w['effect']] * 100:.0f}% no nível 0, "
                  f"+{(cfg['PASSIVE'][w['effect']] + top * w['passivePerLevel']) * 100:.0f}% no nível {top}")
            continue
        d0 = max(1, round(tower_damage(10) * w["damagePercent"] / 100))
        d8 = max(1, round(tower_damage(10) * w["damagePercent"] * (1 + top * w["damagePerLevel"]) / 100))
        print(f"  {w['nome']:<12} melhoria 0: {d0:>5}   melhoria {top}: {d8:>6}")

    print("\nconfig.js conferido.")


if __name__ == "__main__":
    main()
