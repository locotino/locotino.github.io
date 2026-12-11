"""Monta a planilha de status das armas e DPS esperado por nível, com 15 alvos vivos.

Uso:  python tools/dps_table.py
Saida: planilha-stats-armas.xlsx na raiz do repo.

O DPS "esperado" aqui e o dano efetivo por segundo que a arma entrega quando 15 alvos estao
vivos, sem overkill e sem mira (a torre acerta). Cada arma tem seu multiplicador de alvos,
que vem da logica real em js/*.js:

  Flecha    1 alvo por tiro (+ veneno de 1% da vida maxima/s, se o alvo estiver com a marca)
  GATLING   1 alvo por tiro (+ combo de acertos seguidos no MESMO alvo)
  Canhao    1 alvo por tiro (+ marcas no chao que atingem quem passar por cima)
  Fire Ball 1 alvo + 50% do dano nos vizinhos no raio de 70px + queimadura no alvo
  Tesla     1 alvo + 1 salto por nivel (todos os alvos no nivel 8)
  Bumerangue atinge cada alvo no maximo 1x por passada (hitCooldown 0,18s)
  Sonic Wave arco que cresce de 40 a 360 graus; volta e bate de novo no nivel 8
"""
import re
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
CFG = (ROOT / "js" / "config.js").read_text(encoding="utf-8")


def num(pattern, default=None):
    m = re.search(pattern, CFG)
    if not m:
        if default is None:
            raise SystemExit(f"nao achei no config.js: {pattern}")
        return default
    return float(m.group(1))


# ---------- numeros lidos do config.js ----------
BASE_DAMAGE = num(r"baseDamage:\s*([\d.]+)")
DAMAGE_INCREMENT = num(r"damageIncrement:\s*([\d.]+)")
RATE = num(r"INITIAL_STATS = Object.freeze\(\{[^}]*?rate:\s*([\d.]+)")
MAX_LEVEL = int(num(r"WEAPON_SLOT_UPGRADE_MAX_LEVEL\s*=\s*(\d+)"))

WEAPONS = []
for line in CFG.splitlines():
    if not line.strip().startswith("{ id:"):
        continue
    if "passive: true" in line:
        continue
    wid = re.search(r"id: '([^']+)'", line).group(1)
    WEAPONS.append({
        "id": wid,
        "nome": re.search(r"nome: '([^']+)'", line).group(1),
        "desc": re.search(r"desc: '([^']+)'", line).group(1),
        "damagePercent": float(re.search(r"damagePercent:\s*([\d.]+)", line).group(1)),
        "damagePerLevel": float(re.search(r"damagePerLevel:\s*([\d.]+)", line).group(1)),
        "rate": float(re.search(r"rate:\s*([\d.]+)", line).group(1)),
        "ratePerLevel": float(re.search(r"ratePerLevel:\s*([\d.]+)", line).group(1)),
        "speed": float(re.search(r"speed:\s*([\d.]+)", line).group(1)),
        "r": float(re.search(r"r:\s*([\d.]+)", line).group(1)),
        "len": float(re.search(r"len:\s*([\d.]+)", line).group(1)),
        "w": float(re.search(r"w:\s*([\d.]+)", line).group(1)),
    })

PASSIVES = []
for line in CFG.splitlines():
    if "passive: true" not in line or not line.strip().startswith("{ id:"):
        continue
    PASSIVES.append({
        "id": re.search(r"id: '([^']+)'", line).group(1),
        "nome": re.search(r"nome: '([^']+)'", line).group(1),
        "desc": re.search(r"desc: '([^']+)'", line).group(1),
        "passivePerLevel": float(re.search(r"passivePerLevel:\s*([\d.]+)", line).group(1)),
        "effect": re.search(r"effect: '([^']+)'", line).group(1),
    })

PASSIVE_BASE = {
    "ouro": num(r"ouro:\s*([\d.]+)"),
    "dano": num(r"dano:\s*([\d.]+)"),
    "cadencia": num(r"cadencia:\s*([\d.]+)"),
}
FIREBALL_SPLASH = num(r"splashPercent:\s*([\d.]+)")
FIREBALL_BURN = num(r"burnPercent:\s*([\d.]+)")
FIREBALL_BURN_PER_LEVEL = num(r"burnPercentPerLevel:\s*([\d.]+)")
FIREBALL_BURN_SECONDS = num(r"burnSeconds:\s*([\d.]+)")
FIRE_COMBO_BASE = num(r"FIRE_REPEAT_HIT_DAMAGE_BASE\s*=\s*([\d.]+)")
FIRE_COMBO_PER_LEVEL = num(r"FIRE_REPEAT_HIT_DAMAGE_PER_LEVEL\s*=\s*([\d.]+)")
POISON_BASE = num(r"ARROW_POISON_BASE_MAX_HP_PERCENT\s*=\s*([\d.]+)")
POISON_PER_LEVEL = num(r"ARROW_POISON_MAX_HP_PERCENT_PER_LEVEL\s*=\s*([\d.]+)")
POISON_DURATION = num(r"ARROW_POISON_DURATION_SECONDS\s*=\s*([\d.]+)")
WAVE_ARC_BASE = num(r"baseArcDegrees:\s*([\d.]+)")
BOOMERANG_COOLDOWN = num(r"hitCooldown:\s*([\d.]+)")
MARK_RADIUS = 10.0
MARK_SPREAD = 0.42

ALVOS = 15
RANGE = 260.0
ORBIT = 205.0
ENEMY_RADIUS = 20.0

# vida do alvo: usa a formula do config (baseHp x linear x composto) numa onda de referencia
ENEMY_BASE = num(r"baseHp:\s*([\d.]+)")
ENEMY_LIN = num(r"hpGrowthLinearPerWave:\s*([\d.]+)")
ENEMY_COMP = num(r"hpGrowthPerWave:\s*([\d.]+)")


def tower_damage(level):
    completed = max(0, level - 1)
    return BASE_DAMAGE + DAMAGE_INCREMENT * completed * (completed + 1) / 2


def enemy_hp(wave):
    return ENEMY_BASE * (1 + ENEMY_LIN * (wave - 1)) * (1 + ENEMY_COMP) ** (wave - 1)


# ---------- multiplicador de alvos com 15 alvos vivos ----------
def targets_hit(weapon, level):
    """Quantos alvos distintos a arma atinge por tiro/uso, com 15 alvos no mapa."""
    wid = weapon["id"]
    if wid == "tesla":
        # fireTesla: slotLevel + 1 alvos (o alvo principal + 1 salto por nivel);
        # no nivel maximo o choque atinge todos os alvos vivos.
        return ALVOS if level >= MAX_LEVEL else min(ALVOS, level + 1)
    if wid == "onda":
        progress = min(1.0, level / MAX_LEVEL)
        arc = WAVE_ARC_BASE + (360 - WAVE_ARC_BASE) * progress
        return max(1.0, ALVOS * arc / 360.0)
    if wid == "raio":
        # alvo + vizinhos dentro do raio de explosao. Alvos na orbita de 205px, 15 deles:
        # espacamento angular medio de 24 graus -> ~53px de arco. Raio 70px pega ~3 vizinhos.
        return 1 + min(ALVOS - 1, 3)
    if wid == "bume":
        # por passada: 1 alvo a cada hitCooldown enquanto atravessa a orbita
        return 1.0  # ja contado pela cadencia efetiva abaixo
    return 1.0


def effective_rate(weapon, level, rate_mult=1.0):
    return RATE * weapon["rate"] * (1 + level * weapon["ratePerLevel"]) * rate_mult


def dps_of(weapon, level, tower_level, wave, dano_mult=1.0, rate_mult=1.0):
    """DPS esperado com 15 alvos vivos. Devolve (dps, dano_por_uso, usos_por_segundo, alvos)."""
    wid = weapon["id"]
    dmg = max(1.0, round(tower_damage(tower_level) * dano_mult *
                         weapon["damagePercent"] * (1 + level * weapon["damagePerLevel"]) / 100))
    rate = effective_rate(weapon, level, rate_mult)
    alvos = targets_hit(weapon, level)

    if wid == "fogo":
        # combo: acertos seguidos no mesmo alvo. Com 15 alvos o alvo troca, mas a cadencia
        # alta mantem o combo dentro do alvo enquanto ele estiver vivo; usamos o combo medio
        # de uma rajada de 5 acertos.
        bonus = FIRE_COMBO_BASE + level * FIRE_COMBO_PER_LEVEL
        combo_medio = 1 + bonus * 2  # 0, 1, 2, 3, 4 -> media 2
        return dmg * combo_medio * rate, dmg * combo_medio, rate, 1.0

    if wid == "flecha":
        hp = enemy_hp(wave)
        veneno = hp * (POISON_BASE + level * POISON_PER_LEVEL) * POISON_DURATION
        return (dmg + veneno) * rate, dmg + veneno, rate, 1.0

    if wid == "canhao":
        # cada tiro deixa 1 + nivel marcas que dão o dano cheio em quem passar por cima.
        # Alvos na orbita passam devagar: ~1 marca por tiro acerta outro alvo a cada tiro.
        marcas = 1 + level
        return dmg * rate * (1 + min(marcas, 1)), dmg, rate, 1.0 + min(marcas, 1)

    if wid == "raio":
        queimadura = dmg * (FIREBALL_BURN + level * FIREBALL_BURN_PER_LEVEL) * FIREBALL_BURN_SECONDS
        total = dmg * alvos + queimadura
        return total * rate, total, rate, alvos

    if wid == "bume":
        # O bumerangue so pode dar 1 acerto por alvo por passada (hitCooldown 0,18s), e a
        # cadencia dele (0,5/s) e menor que 1/0,18s = 5,6/s, entao a cadencia e quem manda.
        usos = min(rate, 1 / BOOMERANG_COOLDOWN)
        return dmg * usos, dmg, usos, 1.0

    if wid == "onda":
        voltas = 2 if level >= MAX_LEVEL else 1
        total = dmg * alvos * voltas
        return total * rate, total, rate, alvos

    return dmg * alvos * rate, dmg * alvos, rate, alvos


# ---------- planilha ----------
wb = openpyxl.Workbook()
HEAD = PatternFill("solid", fgColor="1F3B2C")
HEAD_FONT = Font(bold=True, color="FFFFFF", size=11)
SUB = PatternFill("solid", fgColor="DCE8DF")
THIN = Side(style="thin", color="B7C4BB")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)


def style_header(ws, row=1):
    for cell in ws[row]:
        if cell.value is None:
            continue
        cell.fill = HEAD
        cell.font = HEAD_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[row].height = 34


def widths(ws, values):
    for i, w in enumerate(values, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


# ---- aba 1: status das armas ----
ws = wb.active
ws.title = "Status das armas"
ws.append(["Arma", "Descrição", "Dano (% da torre)", "Dano por nível",
           "Cadência base", "Cadência por nível", "Tiro/s no nível 0", "Tiro/s no nível 8",
           "Velocidade", "Raio", "Cano (comp × larg)", "Alvos por uso (15 vivos)"])
for w in WEAPONS:
    ws.append([
        w["nome"], w["desc"], w["damagePercent"], w["damagePerLevel"],
        w["rate"], w["ratePerLevel"],
        round(effective_rate(w, 0), 2), round(effective_rate(w, MAX_LEVEL), 2),
        w["speed"], w["r"], f"{w['len']:.0f} × {w['w']:.0f}",
        round(targets_hit(w, MAX_LEVEL), 2),
    ])
style_header(ws)
widths(ws, [16, 34, 15, 13, 12, 15, 14, 14, 11, 7, 15, 18])
for row in ws.iter_rows(min_row=2):
    for cell in row:
        cell.border = BORDER
        cell.alignment = Alignment(vertical="center", wrap_text=cell.column == 2)
ws.freeze_panes = "A2"

# ---- aba 2: DPS por nível (torre nível 10) ----
NIVEL_TORRE = 10
ONDA = 50
ws2 = wb.create_sheet("DPS por nível")
ws2.append([f"DPS esperado com {ALVOS} alvos vivos · torre nível {NIVEL_TORRE} · onda {ONDA}",
            None, None, None])
ws2.merge_cells(start_row=1, start_column=1, end_row=1, end_column=MAX_LEVEL + 2)
ws2["A1"].font = Font(bold=True, size=12, color="1F3B2C")

head = ["Arma"] + [f"Nível {l}" for l in range(MAX_LEVEL + 1)] + ["Ganho 0→8"]
ws2.append(head)
for w in WEAPONS:
    valores = [dps_of(w, l, NIVEL_TORRE, ONDA)[0] for l in range(MAX_LEVEL + 1)]
    ganho = valores[-1] / valores[0] if valores[0] else 0
    ws2.append([w["nome"]] + [round(v) for v in valores] + [f"{ganho:.1f}×"])
style_header(ws2, row=2)
widths(ws2, [16] + [11] * (MAX_LEVEL + 1) + [12])
for row in ws2.iter_rows(min_row=3):
    for cell in row:
        cell.border = BORDER
        if cell.column > 1:
            cell.number_format = "#,##0"
            cell.alignment = Alignment(horizontal="center")
ws2.freeze_panes = "B3"

# destaca o maior DPS de cada linha (onde o ganho por nivel explode) e o nivel maximo
for row in ws2.iter_rows(min_row=3, max_row=ws2.max_row):
    for cell in row[2:-1]:
        cell.fill = PatternFill("solid", fgColor="EAF3EC")
    row[-1].alignment = Alignment(horizontal="center")
    ganho = float(str(row[-1].value).replace("×", ""))
    if ganho >= 20:
        row[-1].fill = PatternFill("solid", fgColor="F6D5CF")
        row[-1].font = Font(bold=True, color="8A2E1C")

# ---- aba 3: DPS por nível da torre (nível de arma 0 e 8) ----
ws3 = wb.create_sheet("DPS × nível da torre")
NIVEIS_TORRE = [1, 5, 10, 15, 20, 25, 30, 35, 40]
ws3.append(["DPS com 15 alvos vivos · arma no nível 0 e no nível 8"])
ws3.merge_cells(start_row=1, start_column=1, end_row=1, end_column=2 + 2 * len(NIVEIS_TORRE))
ws3["A1"].font = Font(bold=True, size=12, color="1F3B2C")
linha = ["Arma"]
for t in NIVEIS_TORRE:
    linha.append(f"T{t} · nível 0")
    linha.append(f"T{t} · nível 8")
ws3.append(linha)
for w in WEAPONS:
    linha = [w["nome"]]
    for t in NIVEIS_TORRE:
        linha.append(round(dps_of(w, 0, t, ONDA)[0]))
        linha.append(round(dps_of(w, MAX_LEVEL, t, ONDA)[0]))
    ws3.append(linha)
style_header(ws3, row=2)
widths(ws3, [16] + [14] * (2 * len(NIVEIS_TORRE)))
for row in ws3.iter_rows(min_row=3):
    for cell in row:
        cell.border = BORDER
        if cell.column > 1:
            cell.number_format = "#,##0"
            cell.alignment = Alignment(horizontal="center")
ws3.freeze_panes = "B3"

# ---- aba 4: detalhe do cálculo ----
ws4 = wb.create_sheet("Como o DPS foi calculado")
ws4.append(["Arma", "Dano por uso", "Usos/s", "Alvos atingidos", "DPS", "Observação"])
OBS = {
    "flecha": "1 alvo + veneno de % da vida máxima (1s, renovado a cada acerto)",
    "fogo": "1 alvo; combo de acertos seguidos (média de 5 acertos na rajada)",
    "canhao": "1 alvo + marcas no chão que atingem outro alvo (1 marca extra por tiro)",
    "raio": "alvo + 3 vizinhos no raio de explosão (70px) + queimadura de 3s",
    "tesla": "alvo + 1 salto por nível (todos os 15 no nível 8)",
    "bume": "cada alvo 1× por passada; limitado pelo hitCooldown de 0,18s",
    "onda": "arco de 40° a 360°; no nível 8 volta e bate de novo (2 golpes)",
}
for w in WEAPONS:
    for nivel in (0, MAX_LEVEL):
        dps, por_uso, usos, alvos = dps_of(w, nivel, NIVEL_TORRE, ONDA)
        ws4.append([f"{w['nome']} (nível {nivel})", round(por_uso), round(usos, 2),
                    round(alvos, 2), round(dps), OBS.get(w["id"], "")])
style_header(ws4)
widths(ws4, [24, 14, 10, 15, 11, 62])
for row in ws4.iter_rows(min_row=2):
    for cell in row:
        cell.border = BORDER
        if cell.column in (2, 5):
            cell.number_format = "#,##0"
        if cell.column in (3, 4):
            cell.number_format = "0.00"
        cell.alignment = Alignment(vertical="center", wrap_text=cell.column == 6)

# ---- aba 5: passivas ----
ws5 = wb.create_sheet("Passivas")
ws5.append(["Passiva", "Descrição", "Bônus no nível 0", "Bônus por melhoria",
            "Bônus no nível 8", "Total no nível 8"])
for p in PASSIVES:
    base = PASSIVE_BASE[p["effect"]]
    ws5.append([p["nome"], p["desc"], base, p["passivePerLevel"],
                p["passivePerLevel"], base + p["passivePerLevel"] * MAX_LEVEL])
style_header(ws5)
widths(ws5, [16, 44, 16, 18, 16, 16])
for row in ws5.iter_rows(min_row=2):
    for cell in row:
        cell.border = BORDER
        if cell.column >= 3:
            cell.number_format = "0%"
            cell.alignment = Alignment(horizontal="center")
        cell.alignment = Alignment(vertical="center", wrap_text=cell.column == 2)

# ---- aba 6: premissas ----
ws6 = wb.create_sheet("Premissas")
premissas = [
    ["Premissa", "Valor", "Por que"],
    ["Alvos vivos", ALVOS, "Pedido da planilha; é o máximo de alvos comuns por onda"],
    ["Alcance da torre", RANGE, "INITIAL_STATS.range — todos os alvos estão dentro"],
    ["Raio da órbita", ORBIT, "ENEMY.orbitRadius — distância dos alvos à torre"],
    ["Raio do alvo", ENEMY_RADIUS, "ENEMY.radius"],
    ["Nível da torre (aba DPS por nível)", NIVEL_TORRE, "Referência de meio de partida"],
    ["Onda de referência", ONDA, "Usada só para o veneno da Flecha (% da vida máxima)"],
    ["Vida do alvo na onda de referência", round(enemy_hp(ONDA)), "Fórmula do config: base × linear × composto"],
    ["Espaçamento entre alvos", round(2 * 3.14159 * ORBIT / ALVOS), "Arco médio entre 15 alvos na órbita (px)"],
    ["Marcas do Canhão", f"{1 + 0} a {1 + MAX_LEVEL}", "leaveCannonMarks: 1 + nível, dano cheio"],
    ["Combo da GATLING", f"+{FIRE_COMBO_BASE:.0%} por acerto (+{FIRE_COMBO_PER_LEVEL:.0%}/nível)",
     "Média de 5 acertos consecutivos na rajada"],
    ["Tesla", "1 alvo + 1 salto por nível", "fireTesla; no nível 8 atinge todos"],
    ["Sonic Wave", f"arco de {WAVE_ARC_BASE:.0f}° a 360°", "fireWave; no nível 8 volta (2 golpes)"],
    ["Bumerangue", f"1 alvo a cada {BOOMERANG_COOLDOWN}s", "BOOMERANG.hitCooldown"],
    ["", "", ""],
    ["NÃO está na conta", "", ""],
    ["Mira e tempo de voo", "ignorados", "Assume que a arma sempre acerta (sem lead, sem erro)"],
    ["Overkill", "ignorado", "Assume que o dano excedente não é desperdiçado"],
    ["Núcleo / Ventilador", "não incluídos", "São passivas: multiplique o DPS por (1 + bônus)"],
    ["Morte do alvo no meio do voo", "ignorada", "Projéteis teleguiados podem trocar de alvo"],
]
for linha in premissas:
    ws6.append(linha)
style_header(ws6)
widths(ws6, [38, 34, 56])
for row in ws6.iter_rows(min_row=2):
    for cell in row:
        cell.border = BORDER
        cell.alignment = Alignment(vertical="center", wrap_text=True)

out = ROOT / "planilha-stats-armas.xlsx"
wb.save(out)
print(f"planilha salva em {out}")
print(f"armas: {len(WEAPONS)} | passivas: {len(PASSIVES)} | niveis: 0..{MAX_LEVEL}")
for w in WEAPONS:
    print(f"  {w['nome']:12} nivel 0: {dps_of(w, 0, NIVEL_TORRE, ONDA)[0]:8,.0f}  "
          f"nivel 8: {dps_of(w, MAX_LEVEL, NIVEL_TORRE, ONDA)[0]:8,.0f}")
