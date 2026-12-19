#!/usr/bin/env python3
"""eKagajSetu — PDF generation helper (WeasyPrint).

Usage: python3 pdfgen.py <input.html> <output.pdf>

Runs the HTML through WeasyPrint (Pango + HarfBuzz text shaping) to
produce a real vector PDF with embedded Devanagari fonts. This is a
layout-engine render, NOT a browser screenshot.
"""
import sys
from weasyprint import HTML


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: pdfgen.py <input.html> <output.pdf>", file=sys.stderr)
        return 2
    src, dst = sys.argv[1], sys.argv[2]
    HTML(filename=src).write_pdf(dst)
    return 0


if __name__ == "__main__":
    sys.exit(main())
