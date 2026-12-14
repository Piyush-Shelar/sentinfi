import os
import fitz  # PyMuPDF

# Folders and extensions to include/exclude
INCLUDE_EXTS = {'.js', '.jsx', '.ts', '.tsx', '.py', '.json', '.css', '.html'}
EXCLUDE_DIRS = {'node_modules', '.git', 'dist', 'build', '.next', 'coverage', '__pycache__'}
EXCLUDE_FILES = {'package-lock.json', 'yarn.lock', 'export_code.py'}

merged_lines = []

for root, dirs, files in os.walk('.'):
    dirs[:] = [d for d in sorted(dirs) if d not in EXCLUDE_DIRS]
    for file in sorted(files):
        if file in EXCLUDE_FILES or file.startswith('.env'):
            continue
        ext = os.path.splitext(file)[1].lower()
        if ext in INCLUDE_EXTS:
            filepath = os.path.join(root, file)
            merged_lines.append("=" * 80)
            merged_lines.append(f"FILE: {filepath}")
            merged_lines.append("=" * 80 + "\n")
            try:
                with open(filepath, 'r', encoding='utf-8') as f:
                    merged_lines.extend(f.read().splitlines())
            except Exception:
                pass
            merged_lines.append("\n")

# Create PDF with monospace font
doc = fitz.open()
lines_per_page = 55
font_size = 8.5

for i in range(0, len(merged_lines), lines_per_page):
    page = doc.new_page(width=595, height=842)  # A4 size
    chunk = "\n".join(merged_lines[i:i + lines_per_page])
    page.insert_text((36, 40), chunk, fontname="cour", fontsize=font_size)

doc.save("SentinFi_Full_Source_Code.pdf")
print(f"Total pages generated: {len(doc)}")

# Optional: Extract first 20 and last 20 pages for copyright submission
if len(doc) > 40:
    sub_doc = fitz.open()
    sub_doc.insert_pdf(doc, from_page=0, to_page=19)
    sub_doc.insert_pdf(doc, from_page=len(doc) - 20, to_page=len(doc) - 1)
    sub_doc.save("SentinFi_Copyright_First20_Last20.pdf")
    print("Saved 40-page copyright extract: SentinFi_Copyright_First20_Last20.pdf")