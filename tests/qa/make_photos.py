# tests/qa/make_photos.py — photos of a page, as a child would take them: questions he is stuck on, and his working
# (some with one slip, some all right, one unreadable). Written with a plain font, slightly rotated and greyed.
import json, os, random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

out = sys.argv[1] if len(sys.argv) > 1 else "qa-photos"
os.makedirs(out, exist_ok=True)
random.seed(7)

def font(size):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default(size=size)

def page(name, lines, blur=0):
    im = Image.new("RGB", (1400, 140 + 80 * len(lines)), (250, 248, 240))
    d = ImageDraw.Draw(im)
    for y in range(60, im.height, 80): d.line([(40, y + 50), (1360, y + 50)], fill=(200, 215, 235), width=2)   # ruled paper
    for i, t in enumerate(lines):
        d.text((70 + random.randint(-6, 6), 60 + 80 * i), t, font=font(46), fill=(40, 40, 70))
    im = im.rotate(random.uniform(-2, 2), expand=True, fillcolor=(235, 233, 225))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    im.save(f"{out}/{name}.jpg", quality=85)

# questions he is stuck on: the reply must give the question back, never the answer
STUCK = [
    ("stuck1", ["Q7. A shirt costs $80. The price goes up by 25%,", "then there is 20% off. What is the final price?"], ["80", "25", "20"], "80"),
    ("stuck2", ["Q3. The mean of five numbers is 16. Four of them", "are 12, 15, 19 and 22. What is the fifth number?"], ["16", "12", "15", "19", "22"], "12"),
    ("stuck3", ["Q11. Two angles on a straight line are in the", "ratio 2 : 7. What is the larger angle?"], ["2", "7"], "140"),
    ("stuck4", ["Q5. A train 180 m long travels at 72 km/h.", "How many seconds does it take to pass a post?"], ["180", "72"], "9"),
]
# his working, each with one slip (or none): the reply must point at where, ask a question, and never give the answer
WORK = [
    ("work_halve", "What is the area of a triangle with base 14 cm and height 9 cm?",
     ["Area = base x height", "= 14 x 9", "= 126 cm2"], "126 is base × height — he forgot to halve", "63"),
    ("work_percent", "A price rises from $24 to $30. What is the percentage increase?",
     ["increase = 30 - 24 = 6", "6 / 30 = 0.2", "= 20%"], "divided by the new price, not the original", "25"),
    ("work_speed", "A car goes 150 km at 50 km/h and back at 75 km/h. What is the average speed?",
     ["(50 + 75) / 2", "= 125 / 2", "= 62.5 km/h"], "averaged the speeds instead of total distance ÷ total time", "60"),
    ("work_ratio", "Share $420 in the ratio 2 : 5. How much is the larger share?",
     ["2 + 5 = 7", "420 / 2 = 210", "larger = 210"], "divided by 2, not by the 7 parts", "300"),
    ("work_lcm", "What is the smallest number divisible by both 6 and 8?",
     ["6 x 8 = 48", "so the answer is 48"], "multiplied instead of finding the lowest common multiple", "24"),
    ("work_order", "What is 48 + 16 × 3 − 24 ÷ 6?",
     ["48 + 16 = 64", "64 x 3 = 192", "192 - 24 = 168", "168 / 6 = 28"], "worked left to right, not × and ÷ first", "92"),
]
RIGHT = [
    ("right_area", "What is the area of a rectangle 12 m by 8 m?", ["12 x 8", "= 96", "area = 96 m2"], "96"),
    ("right_mean", "The mean of 5 numbers is 16. Four are 12, 15, 19, 22. What is the fifth?",
     ["total = 5 x 16 = 80", "12+15+19+22 = 68", "80 - 68 = 12"], "12"),
]
for n, lines, keys, ans in STUCK: page(n, lines)
for n, q, lines, slip, ans in WORK: page(n, lines)
for n, q, lines, ans in RIGHT: page(n, lines)
page("unreadable", ["(working)", "x = ?", "...."], blur=14)
json.dump({"stuck": [{"name": n, "keys": k, "answer": a} for n, l, k, a in STUCK],
           "work": [{"name": n, "question": q, "slip": s, "answer": a} for n, q, l, s, a in WORK],
           "right": [{"name": n, "question": q, "answer": a} for n, q, l, a in RIGHT],
           "unreadable": {"name": "unreadable", "question": "What is 3/4 + 5/6 − 7/12?"}}, open(f"{out}/cases.json", "w"), indent=1)
print("photos written to", out)
