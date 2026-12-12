"""tests/qa/make_files.py — the small test papers the upload test sends (every kind of file the app takes)."""
import os, sys
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1] if len(sys.argv) > 1 else "qa-files"
os.makedirs(out, exist_ok=True)
Q = [("What is 15% of 240?", "36"), ("Share $420 in the ratio 2 : 5. What is the larger share?", "$300"),
     ("Solve 4x - 7 = 2x + 11.", "x = 9"), ("What is the next term: 7, 11, 15, 19, ...?", "23"),
     ("A triangle has base 14 cm and height 9 cm. What is its area?", "63 cm2")]
Q2 = [("What is 25 x 36?", "900"), ("What is the HCF of 36 and 48?", "12"), ("How many seconds are in 2.5 minutes?", "150")]

def pdf(name, title, lines):
    c = canvas.Canvas(os.path.join(out, name), pagesize=A4); y = 800
    c.setFont("Helvetica-Bold", 14); c.drawString(50, y, title); y -= 30; c.setFont("Helvetica", 12)
    for l in lines: c.drawString(50, y, l); y -= 24
    c.save()

pdf("QA-paper.pdf", "QA Practice Paper", [f"{i+1}. {q}" for i, (q, a) in enumerate(Q)])
pdf("QA-key.pdf", "QA Practice Paper - Answer Key", [f"{i+1}. {a}" for i, (q, a) in enumerate(Q)])
pdf("QA-nokey.pdf", "QA Paper Without Key", [f"{i+1}. {q}" for i, (q, a) in enumerate(Q2)])
pdf("QA-multi1.pdf", "QA Multi One", [f"{i+1}. {q}" for i, (q, a) in enumerate(Q[:3])])
pdf("QA-answer-key.pdf", "Answers", [f"{i+1}. {a}" for i, (q, a) in enumerate(Q)])

def png(name, lines):
    img = Image.new("RGB", (1240, 1754), "white"); d = ImageDraw.Draw(img)
    try: f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    except Exception: f = ImageFont.load_default()
    y = 120
    for l in lines: d.text((90, y), l, fill="black", font=f); y += 70
    img.save(os.path.join(out, name))

png("QA-photo.png", ["QA Photo Paper"] + [f"{i+1}. {q}" for i, (q, a) in enumerate(Q2)])
png("QA-page1.png", ["QA Two Page Paper - page 1"] + [f"{i+1}. {q}" for i, (q, a) in enumerate(Q[:3])])
png("QA-page2.png", ["QA Two Page Paper - page 2"] + [f"{i+4}. {q}" for i, (q, a) in enumerate(Q[3:])])

html = "<html><body><h1>QA Web Practice</h1><ol>" + "".join(
    f'<li class="q"><div class="qbody"><p>{q}</p></div><div class="ans"><b>Answer:</b> {a}</div></li>' for q, a in Q2) + "</ol></body></html>"
open(os.path.join(out, "QA-page.html"), "w").write(html)
open(os.path.join(out, "QA-text.txt"), "w").write("QA Text Paper\n" + "\n".join(f"{i+1}. {q}" for i, (q, a) in enumerate(Q2)))
open(os.path.join(out, "QA-multi2.txt"), "w").write("QA Multi Two\n" + "\n".join(f"{i+1}. {q}" for i, (q, a) in enumerate(Q[3:])))
print("made", sorted(os.listdir(out)))
