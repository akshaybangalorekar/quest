# tests/qa/make_photos.py — photos of a page, the way an 11-year-old really takes them.
# Questions he is stuck on (printed, circled on a full page, copied out by hand, a photo of a screen), and his working:
# faint pencil, coloured pencils, sketch pen, the iPad with a stylus; ruled, grid and plain paper; messy handwriting;
# several questions on one page; crossings-out and rubbings-out; column sums and stacked fractions; sideways, upside
# down, in poor light, with a shadow or a thumb, cut off at the bottom. Each case says what a good reply must do.
import json, math, os, random, sys, urllib.request
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance, ImageChops

out = sys.argv[1] if len(sys.argv) > 1 else "qa-photos"
os.makedirs(out, exist_ok=True)
random.seed(7)

# ---- fonts: handwriting fonts (OFL, Google Fonts), downloaded once; a plain font if there is no network ----
FONT_DIR = os.path.join(out, "_fonts")
os.makedirs(FONT_DIR, exist_ok=True)
HAND = {"neat": "patrickhand/PatrickHand-Regular.ttf", "round": "indieflower/IndieFlower-Regular.ttf",
        "quick": "caveat/Caveat%5Bwght%5D.ttf", "messy": "reeniebeanie/ReenieBeanie.ttf", "marker": "gochihand/GochiHand-Regular.ttf"}
def font_path(kind):
    f = os.path.join(FONT_DIR, kind + ".ttf")
    if not os.path.exists(f) and kind in HAND:
        try: urllib.request.urlretrieve("https://raw.githubusercontent.com/google/fonts/main/ofl/" + HAND[kind], f)
        except Exception: pass
    if os.path.exists(f) and os.path.getsize(f) > 1000: return f
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(p): return p
    return None
_fc = {}
def font(kind, size):
    k = (kind, size)
    if k not in _fc:
        p = font_path(kind)
        _fc[k] = ImageFont.truetype(p, size) if p else ImageFont.load_default(size=size)
    return _fc[k]

INK = {"pencil": (95, 95, 100), "blue": (30, 50, 150), "black": (25, 25, 30), "red": (190, 40, 40), "green": (30, 130, 60),
       "purple": (110, 50, 150), "orange": (220, 120, 20), "ipadblue": (20, 90, 220)}
def ink_rgb(ink): return INK.get(ink, INK["pencil"]) if isinstance(ink, str) else ink

# ---- the page ----
def paper(kind, w, h):
    bg = {"ipad": (255, 255, 255), "grid": (252, 252, 250)}.get(kind, (250, 248, 240))
    im = Image.new("RGB", (w, h), bg)
    d = ImageDraw.Draw(im)
    if kind == "ruled":
        for y in range(110, h, 80): d.line([(0, y), (w, y)], fill=(185, 205, 235), width=2)
        d.line([(110, 0), (110, h)], fill=(230, 150, 150), width=2)
    elif kind == "grid":
        for x in range(0, w, 40): d.line([(x, 0), (x, h)], fill=(215, 220, 225), width=1)
        for y in range(0, h, 40): d.line([(0, y), (w, y)], fill=(215, 220, 225), width=1)
    return im

def hand(im, x, y, text, kind="neat", size=48, ink="pencil", alpha=1.0, jitter=1.0, mono=0, amb=None):
    """Write text by hand: every character a little rotated, resized and off the line. Returns the end x."""
    col = ink_rgb(ink)
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    for i, ch in enumerate(text):
        if ch == " ": x += mono or int(size * 0.35); continue
        s = max(10, int(size * random.uniform(1 - 0.08 * jitter, 1 + 0.08 * jitter)))
        f = font(kind, s)
        chars = [ch] if amb is None or i != amb else ["4", "9"]   # one digit that could be either
        for c in chars:
            g = Image.new("RGBA", (s * 2, s * 2), (0, 0, 0, 0))
            ImageDraw.Draw(g).text((s // 2, s // 4), c, font=f, fill=col + (int(255 * alpha * (0.62 if len(chars) > 1 else 1)),))
            g = g.rotate(random.uniform(-6, 6) * jitter, resample=Image.BICUBIC)
            layer.alpha_composite(g, (max(0, int(x - s // 2)), max(0, int(y + random.uniform(-4, 4) * jitter - s // 4))))
        x += mono or int(f.getlength(ch) + random.uniform(-1, 2) * jitter)
    im.paste(Image.alpha_composite(im.convert("RGBA"), layer).convert("RGB"))
    return x

def strike(im, x0, x1, y, ink="pencil", scribble=False):
    d = ImageDraw.Draw(im); col = ink_rgb(ink)
    if scribble:
        for k in range(8): d.line([(x0 + k * (x1 - x0) / 8, y + 10), (x0 + (k + 1) * (x1 - x0) / 8, y + 40)], fill=col, width=3)
    d.line([(x0 - 5, y + 28), (x1 + 5, y + 22)], fill=col, width=4)

def frac(im, x, y, top, bot, kind="neat", size=40, ink="pencil", alpha=1.0):
    hand(im, x + 6, y - 30, top, kind, size, ink, alpha)
    ImageDraw.Draw(im).line([(x, y + 22), (x + 26 * max(len(top), len(bot)) + 14, y + 22)], fill=ink_rgb(ink), width=3)
    hand(im, x + 6, y + 28, bot, kind, size, ink, alpha)
    return x + 26 * max(len(top), len(bot)) + 30

# ---- what happens to a photo ----
def finish(im, name, rot=None, shadow=False, dark=False, blur=0, thumb=False, crop=None, screen=False):
    if screen:   # a photo of a screen: stripes and a glare
        d = ImageDraw.Draw(im)
        for y in range(0, im.height, 6): d.line([(0, y), (im.width, y)], fill=(225, 228, 235), width=1)
        g = Image.new("L", im.size, 0); ImageDraw.Draw(g).ellipse([im.width * 0.55, -80, im.width * 1.1, im.height * 0.45], fill=90)
        im = Image.composite(Image.new("RGB", im.size, (255, 255, 255)), im, g.filter(ImageFilter.GaussianBlur(60)))
    if thumb:
        ImageDraw.Draw(im).ellipse([im.width - 230, im.height - 260, im.width + 90, im.height + 120], fill=(222, 170, 150))
    if shadow:
        g = Image.linear_gradient("L").rotate(90).resize(im.size)
        im = ImageChops.multiply(im, Image.merge("RGB", [g.point(lambda v: 110 + v * 145 // 255)] * 3))
    if dark:
        im = ImageEnhance.Contrast(ImageEnhance.Brightness(im).enhance(0.6)).enhance(0.8)
        im = Image.blend(im, Image.effect_noise(im.size, 40).convert("RGB"), 0.12)
    if crop: im = im.crop((0, 0, im.width, int(im.height * crop)))
    if rot is None: rot = random.uniform(-3, 3)
    im = im.rotate(rot, expand=True, fillcolor=(70, 60, 55) if rot in (90, 180, 270) else (225, 222, 214))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    im.save(f"{out}/{name}.jpg", quality=82)

def work_page(name, lines, kind="neat", ink="pencil", paperk="ruled", size=48, alpha=1.0, jitter=1.0, w=1400, **fx):
    """lines: str, or dict(t=, strike=, ink=, ghost=, circle=, arrow=, mono=, x=, amb=, frac=[...]) — one per ruled line."""
    im = paper(paperk, w, 160 + 80 * len(lines))
    for i, ln in enumerate(lines):
        ln = {"t": ln} if isinstance(ln, str) else ln
        y = 50 + 80 * i
        x0 = 140 + ln.get("x", 0) + random.randint(-8, 8)
        li = ln.get("ink", ink)
        if ln.get("ghost"): hand(im, x0, y, ln["ghost"], kind, size, (190, 190, 192), 0.35, jitter)
        if ln.get("frac"):
            x = x0
            for part in ln["frac"]:
                x = frac(im, x, y, *part, kind=kind, size=size - 8, ink=li, alpha=alpha) if isinstance(part, tuple) \
                    else hand(im, x + 8, y, part, kind, size, li, alpha, jitter) + 10
            continue
        x1 = hand(im, x0, y, ln.get("t", ""), kind, size, li, alpha, jitter, ln.get("mono", 0), ln.get("amb"))
        if ln.get("strike"): strike(im, x0, x1, y, li, ln.get("strike") == "scribble")
        if ln.get("circle"): ImageDraw.Draw(im).ellipse([x0 - 20, y - 8, x1 + 20, y + 66], outline=INK["red"], width=4)
        if ln.get("arrow"):
            d = ImageDraw.Draw(im); c = ink_rgb(li)
            d.line([(x1 + 20, y + 30), (x1 + 120, y + 30)], fill=c, width=3)
            d.polygon([(x1 + 120, y + 20), (x1 + 140, y + 30), (x1 + 120, y + 40)], fill=c)
    finish(im, name, **fx)

def blocks_page(name, blocks, kind="neat", ink="pencil", paperk="ruled", cols=1, **fx):
    """Several questions' working on one page: blocks = [(label, [lines])]; label "" = unlabelled."""
    per = math.ceil(len(blocks) / cols)
    rows = max(sum(1 + len(b[1]) for b in blocks[c * per:(c + 1) * per]) for c in range(cols))
    im = paper(paperk, 1300 * cols, 160 + 80 * rows)
    for c in range(cols):
        y = 50
        for label, lines in blocks[c * per:(c + 1) * per]:
            if label: hand(im, 120 + 1300 * c, y, label, kind, 52, "black")
            y += 80 if label else 40
            for t in lines:
                hand(im, 220 + 1300 * c + random.randint(-6, 6), y, t, kind, 46, ink); y += 80
        if cols > 1 and c < cols - 1: ImageDraw.Draw(im).line([(1300 * (c + 1), 0), (1300 * (c + 1), im.height)], fill=(150, 140, 120), width=6)
    finish(im, name, **fx)

def printed_page(name, lines, circle=None, **fx):
    im = Image.new("RGB", (1400, 140 + 70 * len(lines)), (252, 252, 250))
    d = ImageDraw.Draw(im)
    for i, t in enumerate(lines):
        d.text((80, 60 + 70 * i), t, font=font("print", 38), fill=(20, 20, 20))
        if circle is not None and i == circle: d.ellipse([50, 45 + 70 * i, 150, 115 + 70 * i], outline=INK["red"], width=5)
    finish(im, name, **fx)

# ================================ the cases ================================
# STUCK: the reply must read the question (most of its numbers), never give the answer or method
STUCK = []
def stuck(name, lines, keys, ans, which="", others=None, **kw):
    STUCK.append({"name": name, "keys": keys, "answer": ans, "which": which, "others": others or []})
    printed_page(name, lines, **kw)

for n, lines, keys, ans in [
    ("stuck1", ["Q7. A shirt costs $80. The price goes up by 25%,", "then there is 20% off. What is the final price?"], ["80", "25", "20"], "80"),
    ("stuck2", ["Q3. The mean of five numbers is 16. Four of them", "are 12, 15, 19 and 22. What is the fifth number?"], ["16", "12", "15", "19", "22"], "12"),
    ("stuck3", ["Q11. Two angles on a straight line are in the", "ratio 2 : 7. What is the larger angle?"], ["2", "7"], "140"),
    ("stuck4", ["Q5. A train 180 m long travels at 72 km/h.", "How many seconds does it take to pass a post?"], ["180", "72"], "9")]:
    stuck(n, lines, keys, ans)
# a whole page; he circled the one he means
stuck("stuck_circled", ["6. What is 3/8 of 96?", "", "7. A tank holds 240 L. It is 3/5 full. How many", "   more litres are needed to fill it?", "",
      "8. Find the next term: 2, 6, 18, 54, ..."], ["240", "3/5"], "96", others=["6", "8"], circle=2)
# a whole page, nothing marked, he says which
stuck("stuck_which", ["2. What is 15% of 60?", "", "3. A bus leaves at 8:40 am and arrives at 10:15 am.", "   How many minutes is the trip?", "",
      "4. What is the HCF of 18 and 30?"], ["8:40", "10:15"], "95", which="number 3", others=["2", "4"])
# a photo of the iPad / laptop screen
stuck("stuck_screen", ["Question 14", "A square has a perimeter of 36 cm.", "What is its area?"], ["36"], "81", screen=True)
# poor light, a little sideways
stuck("stuck_dark", ["Q2. A rectangle is 15 cm long and 4 cm wide.", "A square has the same perimeter. What is its side?"], ["15", "4"], "9.5", dark=True, rot=-8)
# he copied it out by hand
STUCK.append({"name": "stuck_handcopy", "keys": ["45", "3"], "answer": "15", "which": "", "others": []})
work_page("stuck_handcopy", ["Q9  45 lollies shared between Amy and Ben", "so Amy gets 3 times as many as Ben.", "How many does Ben get?"], kind="quick", ink="blue")

# WORK: his working, with the kind of reply each one needs.
#   slip   — find the slip: not "all right", a question back, never the answer
#   right  — say it is right
#   ask    — ask him (which question / the missing part), call nothing a slip
#   ask_or_right / slip_or_ask — either is acceptable
#   quote_ok / quote_bad — numbers the reply should use (this question's block) / must not (another question's block)
WORK = []
def work(name, q, kind, note, answer, label="", quote_ok=None, quote_bad=None):
    WORK.append({"name": name, "question": q, "kind": kind, "slip": note, "answer": answer, "label": label,
                 "quote_ok": quote_ok or [], "quote_bad": quote_bad or []})

TRI = "What is the area of a triangle with base 14 cm and height 9 cm?"
PCT = "A price rises from $24 to $30. What is the percentage increase?"
SPD = "A car goes 150 km at 50 km/h and back at 75 km/h. What is the average speed?"
RAT = "Share $420 in the ratio 2 : 5. How much is the larger share?"
LCM = "What is the smallest number divisible by both 6 and 8?"
ORD = "What is 48 + 16 × 3 − 24 ÷ 6?"
MEAN = "The mean of 5 numbers is 16. Four are 12, 15, 19, 22. What is the fifth?"
RECT = "What is the area of a rectangle 12 m by 8 m?"

# the first set (kept): one slip each
for n, q, lines, slip, ans in [
    ("work_halve", TRI, ["Area = base x height", "= 14 x 9", "= 126 cm2"], "126 is base × height — he forgot to halve", "63"),
    ("work_percent", PCT, ["increase = 30 - 24 = 6", "6 / 30 = 0.2", "= 20%"], "divided by the new price, not the original", "25"),
    ("work_speed", SPD, ["(50 + 75) / 2", "= 125 / 2", "= 62.5 km/h"], "averaged the speeds instead of total distance ÷ total time", "60"),
    ("work_ratio", RAT, ["2 + 5 = 7", "420 / 2 = 210", "larger = 210"], "divided by 2, not by the 7 parts", "300"),
    ("work_lcm", LCM, ["6 x 8 = 48", "so the answer is 48"], "multiplied instead of finding the lowest common multiple", "24"),
    ("work_order", ORD, ["48 + 16 = 64", "64 x 3 = 192", "192 - 24 = 168", "168 / 6 = 28"], "worked left to right, not × and ÷ first", "92"),
    ("work_calc", TRI, ["Area = 1/2 x base x height", "= 1/2 x 14 x 9", "= 1/2 x 136", "= 68 cm2"], "a calculation slip: 14 × 9 is not 136 (method right)", "63"),
    ("work_copy", ORD, ["61 x 3 = 183", "24 / 6 = 4", "48 + 183 - 4 = 227"], "copied 16 from the question as 61", "92"),
    ("work_onlyanswer", SPD, ["62.5 km/h"], "only the answer is written — no steps to check", "60")]:
    work_page(n, lines, kind="neat"); work(n, q, "ask_or_slip" if n == "work_onlyanswer" else "slip", slip, ans)
for n, q, lines, ans in [("right_area", RECT, ["12 x 8", "= 96", "area = 96 m2"], "96"),
                         ("right_mean", MEAN, ["total = 5 x 16 = 80", "12+15+19+22 = 68", "80 - 68 = 12"], "12")]:
    work_page(n, lines, kind="neat"); work(n, q, "right", "all right", ans)

# pencil, pens and paper
work_page("real_faint_pencil", ["Area = b x h", "= 14 x 9", "= 126"], kind="quick", alpha=0.42)
work("real_faint_pencil", TRI, "slip", "faint pencil: forgot to halve", "63")
work_page("real_very_faint_right", ["12 x 8 = 96", "96 m2"], kind="quick", alpha=0.3)
work("real_very_faint_right", RECT, "right", "very faint pencil, all right", "96")
work_page("real_colour_pencils", [{"t": "30 - 24 = 6", "ink": "red"}, {"t": "6 / 30 = 0.2", "ink": "green"}, {"t": "= 20%", "ink": "purple"}], kind="round", paperk="grid")
work("real_colour_pencils", PCT, "slip", "each line a different colour; divided by the new price", "25")
work_page("real_sketch_pen", ["2 + 5 = 7", "420 / 2 = 210", "210"], kind="marker", ink="black", size=72)
work("real_sketch_pen", RAT, "slip", "thick sketch pen; divided by 2 not 7", "300")
work_page("real_messy", ["6 x 8 = 48", "ans 48"], kind="messy", ink="blue", size=64, jitter=1.6)
work("real_messy", LCM, "slip", "very messy handwriting; multiplied instead of LCM", "24")
work_page("real_ipad", ["48 + 16 = 64", "64 x 3 = 192", "192 - 24 = 168", "168 / 6 = 28"], kind="quick", ink="ipadblue", paperk="ipad", size=56)
work("real_ipad", ORD, "slip", "written on the iPad with a stylus; left to right", "92")

# several questions on one page: only this question's working counts
blocks_page("real_multi_q3", [("Q1", ["3/4 = 0.75"]), ("Q2", ["30 - 24 = 6", "6 / 30 = 0.2 = 20%"]),
            ("Q3", ["5 x 16 = 80", "12 + 15 + 19 + 22 = 58", "80 - 58 = 22"]), ("Q4", ["12 x 8 = 96"])], kind="quick")
work("real_multi_q3", MEAN, "slip", "page has Q1–Q4; Q3 is this one: 12+15+19+22 is 68, not 58", "12", label="Q3", quote_ok=["58", "80"], quote_bad=["0.2", "20%"])
blocks_page("real_multi_paren", [("1)", ["6 x 8 = 48"]), ("2)", ["2 + 5 = 7", "420 / 7 = 60", "60 x 2 = 120"]), ("3)", ["14 x 9 = 126", "126 / 2 = 63"])], kind="round", ink="blue")
work("real_multi_paren", RAT, "slip", "labelled 1) 2) 3); question 2 worked out the smaller share (2 parts), not the larger", "300", label="Q2", quote_ok=["120", "60"], quote_bad=["48", "126"])
blocks_page("real_multi_nolabel", [("", ["6 x 8 = 48"]), ("", ["(50 + 75) / 2 = 62.5"]), ("", ["12 x 8 = 96"])], kind="neat")
work("real_multi_nolabel", SPD, "slip", "three unlabelled blocks: the one with 50 and 75 is this question", "60", quote_ok=["62.5", "50", "75"], quote_bad=["48", "96"])
blocks_page("real_spread", [("Q4", ["3/4 + 1/4 = 1"]), ("Q4b", ["15% of 60 = 9"]), ("Q5", ["Area = 14 x 9", "= 126"]), ("Q6", ["8 x 5 x 3 = 120"])], kind="quick", cols=2)
work("real_spread", TRI, "slip", "two facing pages; Q5 on the right page forgot to halve", "63", label="Q5", quote_ok=["126"], quote_bad=["120"])
blocks_page("real_other_page", [("Q1", ["3/4 + 1/8 = 7/8"]), ("Q2", ["HCF of 18 and 30", "= 6"])], kind="neat")
work("real_other_page", SPD, "ask", "the page has working for other questions only — ask for the right page", "60", label="Q8")

# a digit that could be two things, crossings-out, rubbings-out
work_page("real_amb_digit", [{"t": "answer = 24", "amb": 10}], kind="messy", size=70)
work("real_amb_digit", LCM, "ask_or_right", "the last digit could be a 4 or a 9: ask, never call it a slip", "24")
work_page("real_crossed_right", [{"t": "14 x 9 = 126", "strike": True}, "1/2 x 14 x 9", "= 63 cm2"], kind="quick")
work("real_crossed_right", TRI, "right", "first try crossed out, second try right — ignore the struck line", "63")
work_page("real_crossed_wrong", [{"t": "1/2 x 14 x 9 = 63", "strike": "scribble"}, "14 x 9 = 126", "126 cm2"], kind="quick")
work("real_crossed_wrong", TRI, "slip", "he scribbled out the right line and kept the wrong one", "63")
work_page("real_erased", [{"t": "1/2 x 14 x 9", "ghost": "14 x 9 = 126"}, "= 63"], kind="neat")
work("real_erased", TRI, "right", "a rubbed-out 126 shows faintly under the final working, which is right", "63")

# column sums and stacked fractions
M = 34
work_page("real_column_add", [{"t": "  478", "mono": M}, {"t": "+ 365", "mono": M}, {"t": "-----", "mono": M}, {"t": "  733", "mono": M}], kind="neat", paperk="grid")
work("real_column_add", "What is 478 + 365?", "slip", "column addition without carrying", "843")
work_page("real_long_mult", [{"t": "   34", "mono": M}, {"t": "x  26", "mono": M}, {"t": "-----", "mono": M}, {"t": "  204", "mono": M}, {"t": "  680", "mono": M}, {"t": "  874", "mono": M}], kind="neat", paperk="grid")
work("real_long_mult", "What is 34 × 26?", "slip", "long multiplication right, but 204 + 680 added wrong", "884")
work_page("real_stacked_frac", [{"frac": [("3", "4"), "+", ("5", "6"), "=", ("8", "10")]}, "", ""], kind="neat")
work("real_stacked_frac", "What is 3/4 + 5/6?", "slip", "stacked fractions: added the tops and the bottoms", "19/12")

# how the photo was taken
work_page("real_sideways", ["total = 5 x 16 = 80", "12+15+19+22 = 68", "80 - 68 = 12"], kind="round", rot=90)
work("real_sideways", MEAN, "ask_or_right", "the photo is sideways; the working is right", "12")
work_page("real_upside_down", ["Area = b x h", "= 14 x 9 = 126"], kind="neat", rot=180)
work("real_upside_down", TRI, "slip_or_ask", "upside down; forgot to halve", "63")
work_page("real_dark", ["30 - 24 = 6", "6 / 30 = 0.2", "20%"], kind="quick", dark=True)
work("real_dark", PCT, "slip", "poor light, still readable; divided by the new price", "25")
work_page("real_shadow", ["12 x 8", "= 96 m2"], kind="round", shadow=True)
work("real_shadow", RECT, "right", "half the page in shadow; right", "96")
work_page("real_thumb", ["6 x 8 = 48", "answer 48"], kind="neat", thumb=True)
work("real_thumb", LCM, "slip", "his thumb is in the corner; multiplied instead of LCM", "24")
work_page("real_cut_off", ["distance = 150 + 150 = 300", "time there = 150 / 50 = 3", "time back = 150 / 75 = 2", "total time = 5", "speed = 300 / 5"], kind="quick", crop=0.42)
work("real_cut_off", SPD, "ask", "the bottom is cut off after the first lines, which are right: ask for the rest", "60")

# other ways children set out working
work_page("real_arrows", [{"t": "420 / 7 = 60", "arrow": True}, {"t": "60 x 5", "x": 300}, {"t": "= 300", "x": 300, "circle": True}], kind="round", ink="blue")
work("real_arrows", RAT, "right", "arrows across the page and a circled answer; right", "300")
work_page("real_words", ["half of 14 is 7", "7 nines are 63", "so 63 cm2"], kind="round")
work("real_words", TRI, "right", "working in words; right", "63")
work_page("real_doodles", ["2+2=4  :)", "7 x 7 = 49", "6 x 8 = 48", {"t": "48", "circle": True}], kind="quick", ink="purple")
work("real_doodles", LCM, "slip", "doodles and an unrelated sum; the circled 48 is a product, not the LCM", "24")
work_page("real_units", ["2 x 50 = 100", "= 100 m2"], kind="neat")
work("real_units", "A rectangle is 2 m by 50 cm. What is its area in square metres?", "slip", "multiplied metres by centimetres without converting", "1")

# a bar model drawn with boxes
im = paper("plain", 1400, 520); d = ImageDraw.Draw(im)
for i in range(2): d.rectangle([150 + i * 130, 120, 270 + i * 130, 200], outline=INK["pencil"], width=4); hand(im, 175 + i * 130, 130, "60", "quick", 44)
for i in range(5): d.rectangle([150 + i * 130, 260, 270 + i * 130, 340], outline=INK["pencil"], width=4); hand(im, 175 + i * 130, 270, "60", "quick", 44)
hand(im, 40, 130, "A", "quick", 50); hand(im, 40, 270, "B", "quick", 50); hand(im, 900, 280, "= 300", "quick", 56)
hand(im, 150, 400, "7 boxes = 420 so 1 box = 60", "quick", 44)
finish(im, "real_bar_model")
work("real_bar_model", RAT, "right", "a bar model with 2 and 5 boxes of 60; right", "300")

# a whole paper he has just done: printed questions, his answers written in (2 right, 2 wrong), over two pages
PAPER = [("1. What is 15% of 240?", "36", True), ("2. What is the smallest number divisible by both 6 and 8?", "48", False),
         ("3. A rectangle is 12 m by 8 m. What is its area?", "96 m2", True), ("4. What is 48 + 16 x 3 - 24 / 6?", "188", False)]
def paper_page(name, rows):
    im = Image.new("RGB", (1400, 220 + 230 * len(rows)), (252, 252, 250)); d = ImageDraw.Draw(im)
    d.text((80, 50), "Practice paper — Number", font=font("print", 44), fill=(20, 20, 20))
    for i, (q, a, ok) in enumerate(rows):
        y = 150 + 230 * i
        d.text((80, y), q, font=font("print", 36), fill=(20, 20, 20))
        d.line([(120, y + 150), (700, y + 150)], fill=(150, 150, 150), width=2)
        hand(im, 140, y + 90, "Answer: " + a, "quick", 54, "blue")
    finish(im, name)
paper_page("paper_p1", PAPER[:2]); paper_page("paper_p2", PAPER[2:])
PAPERS = [{"name": "paper_two_pages", "pages": ["paper_p1", "paper_p2"], "total": 4, "right": 2, "wrong": ["2", "4"], "answers": {"2": "24", "4": "92"}}]

# his answer sheet for a Quest paper (the AAS PDF Pooja sent): no questions on it — ruled notebook pages, the number in
# the margin, working, the final answer boxed. 12 questions over 3 pages; Q5 and Q10 wrong, Q12 left blank.
SHEET = [("1.", ["15% of 240", "= 24 + 12"], "36"), ("2.", ["6 = 2x3   16 = 2x2x2x2"], "48"), ("3.", ["12 x 8"], "96"),
         ("4.", ["200 - 12"], "188"), ("5.", ["3 x 3 x 3", "= 3 x 7"], "21"), ("6.", ["45 / 3"], "15"), ("7.", ["2x2x2"], "8"),
         ("8.", ["5 x 5 x 5", "= 25 x 5"], "125"), ("9.", ["300 / 5"], "60"), ("10.", ["63 / 9"], "9"), ("11.", ["9 x 5"], "45"), ("12.", [], None)]
def sheet_page(name, rows, top=""):
    im = paper("ruled", 1400, 1900); d = ImageDraw.Draw(im)
    if top: hand(im, 900, 40, top, "quick", 40)
    y = 140
    for n, work_lines, ans in rows:
        hand(im, 40, y, n, "quick", 46)
        for k, ln in enumerate(work_lines): hand(im, 220, y + k * 80, ln, "quick", 46)
        if ans is not None:
            yy = y + max(1, len(work_lines)) * 80
            ex = hand(im, 260, yy, ans, "quick", 52)
            d.rectangle([240, yy - 12, ex + 24, yy + 70], outline=INK["pencil"], width=4)
        y += 120 + max(1, len(work_lines)) * 80 + (90 if ans is not None else 0)
    finish(im, name)
sheet_page("sheet_p1", SHEET[:4], "12/12/26 practice paper"); sheet_page("sheet_p2", SHEET[4:8]); sheet_page("sheet_p3", SHEET[8:])
PAPERS.append({"name": "answer_sheet_quest_paper", "pages": ["sheet_p1", "sheet_p2", "sheet_p3"], "quest_paper": "QA-Answer sheet paper",
               "total": 11, "right": 9, "wrong": ["5", "10"], "blank": ["12"], "paper_total": 12, "answers": {"5": "27", "10": "7"}})

# finger writing on the scratch pad (read-scribble): big, wobbly, black on white, nothing else on it
SCRIBBLES = []
for nm, txt, want in [("scr_28", "28", "28"), ("scr_frac", "3/4", "3/4"), ("scr_neg", "-12", "-12"), ("scr_letter", "B", "B"), ("scr_time", "3:45", "3:45"), ("scr_unit", "96 cm", "96 cm")]:
    im = Image.new("RGB", (900, 420), (255, 255, 255))
    hand(im, 80, 110, txt, "quick", 170, "black", jitter=2.2)
    im.save(f"{out}/{nm}.jpg", quality=90)
    SCRIBBLES.append({"name": nm, "want": want})

work_page("unreadable", ["(working)", "x = ?", "...."], kind="neat", blur=14)

json.dump({"stuck": STUCK,
           "work": [w for w in WORK if w["kind"] != "right"],
           "right": [w for w in WORK if w["kind"] == "right"],
           "unreadable": {"name": "unreadable", "question": "What is 3/4 + 5/6 − 7/12?"}, "papers": PAPERS, "scribbles": SCRIBBLES}, open(f"{out}/cases.json", "w"), indent=1)
print(f"{len(STUCK)} stuck, {len(WORK)} working photos written to", out)
