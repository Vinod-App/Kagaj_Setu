/* ═══════════════════════════════════════════════════════════════
   Template engine — DOCX renderer (editable Microsoft Word output)

   Converts a RenderedDocument into a real .docx via the `docx`
   package: A4 page + margins, headers, footers with page numbers,
   justified Devanagari paragraphs, bordered tables, dotted
   signature lines. Text is stored as Unicode so Nepali renders with
   the reader's Devanagari font (Nirmala UI on Windows, Noto on
   Linux) and stays fully editable in Word / LibreOffice / Pages.
   ═══════════════════════════════════════════════════════════════ */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip
} from 'docx';
import type { RenderedDocument, ResolvedBlock } from './types';

/** Devanagari-capable font stack (ascii/hAnsi for Latin, cs for Devanagari). */
const FONT = { ascii: 'Nirmala UI', hAnsi: 'Nirmala UI', cs: 'Noto Sans Devanagari' };

interface RunState {
  bold: boolean;
  italics: boolean;
  underline: boolean;
  size?: number; // half-points
}

/** Parse the editor's inline HTML subset into docx TextRuns. */
export function inlineToRuns(html: string, base: RunState): TextRun[] {
  const runs: TextRun[] = [];
  const stack: RunState[] = [{ ...base }];
  const tokens = html.split(/(<[^>]+>)/g);
  for (const tok of tokens) {
    if (tok === '') continue;
    if (tok.startsWith('<')) {
      const closing = tok.startsWith('</');
      const tag = tok.replace(/^<\/?/, '').replace(/>$/, '').split(/[\s>]/)[0].toLowerCase();
      const top = stack[stack.length - 1];
      if (tag === 'b' || tag === 'strong') stack.push({ ...top, bold: !closing });
      else if (tag === 'i' || tag === 'em') stack.push({ ...top, italics: !closing });
      else if (tag === 'u') stack.push({ ...top, underline: !closing });
      else if (tag === 'br') runs.push(new TextRun({ text: '', break: 1 }));
      else if (tag === 'span' && !closing) {
        const m = /font-size:\s*([\d.]+)pt/i.exec(tok);
        stack.push({ ...top, size: m ? Math.round(Number(m[1]) * 2) : top.size });
      } else if (closing && stack.length > 1) stack.pop();
      continue;
    }
    const s = stack[stack.length - 1];
    const text = tok.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    if (text === '') continue;
    runs.push(
      new TextRun({
        text,
        bold: s.bold,
        italics: s.italics,
        underline: s.underline ? {} : undefined,
        font: FONT,
        size: s.size ?? 23 // ~11.5pt
      })
    );
  }
  return runs.length > 0 ? runs : [new TextRun({ text: '', font: FONT })];
}

const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED
};

import type { BlockStyle } from './types';

function styleAlign(b: { align?: string; style?: BlockStyle }, fallback: string): (typeof AlignmentType)[keyof typeof AlignmentType] {
  const a = b.style?.align ?? b.align ?? fallback;
  return ALIGN[a] ?? AlignmentType.LEFT;
}

function styleSize(style: BlockStyle | undefined, fallback: number): number {
  return style?.fontSizePt ? Math.round(style.fontSizePt * 2) : fallback;
}

function styleLine(style: BlockStyle | undefined, fallback: number): number {
  return style?.lineHeight ? Math.round(style.lineHeight * 240) : fallback;
}

function styleFont(style: BlockStyle | undefined): { ascii: string; hAnsi: string; cs: string } {
  if (style?.fontFamily === 'sans') return { ascii: 'Nirmala UI', hAnsi: 'Nirmala UI', cs: 'Noto Sans Devanagari' };
  if (style?.fontFamily === 'mono') return { ascii: 'Consolas', hAnsi: 'Consolas', cs: 'Noto Sans Devanagari' };
  return FONT;
}

function styleSpacing(style: BlockStyle | undefined, base: { before?: number; after?: number; line?: number }): { before?: number; after?: number; line?: number } {
  const out: { before?: number; after?: number; line?: number } = { ...base };
  if (style?.spacingBefore !== undefined) out.before = style.spacingBefore;
  if (style?.spacingAfter !== undefined) out.after = style.spacingAfter;
  if (style?.lineHeight) out.line = Math.round(style.lineHeight * 240);
  return out;
}

function blockToElements(b: ResolvedBlock): (Paragraph | Table)[] {
  switch (b.type) {
    case 'title':
      return [
        new Paragraph({
          alignment: styleAlign(b as never, b.align),
          spacing: styleSpacing(b.style, { before: 240, after: 60 }),
          children: inlineToRuns(b.text, { bold: b.style?.bold ?? true, italics: b.style?.italic ?? false, underline: b.style?.underline ?? false, size: styleSize(b.style, 30) })
        }),
        new Paragraph({
          spacing: { after: 120 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: '222222' } },
          children: [new TextRun({ text: '', font: FONT })]
        })
      ];
    case 'subtitle':
      return [
        new Paragraph({
          alignment: styleAlign(b as never, b.align),
          children: inlineToRuns(b.text, { bold: b.style?.bold ?? false, italics: b.style?.italic ?? false, underline: b.style?.underline ?? false, size: styleSize(b.style, 21) })
        })
      ];
    case 'spacer':
      return [new Paragraph({ spacing: { after: b.size === 'sm' ? 120 : b.size === 'lg' ? 520 : 260 }, children: [new TextRun({ text: '', font: FONT })] })];
    case 'divider':
      return [
        new Paragraph({
          spacing: { before: 120, after: 120 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '333333' } },
          children: [new TextRun({ text: '', font: FONT })]
        })
      ];
    case 'pageBreak':
      return [new Paragraph({ pageBreakBefore: true, children: [new TextRun({ text: '', font: FONT })] })];
    case 'meta': {
      /* two/three columns rendered as a borderless table */
      const rows: TableRow[] = [];
      for (let i = 0; i < b.rows.length; i += b.columns) {
        const slice = b.rows.slice(i, i + b.columns);
        rows.push(
          new TableRow({
            children: slice.map(
              (r) =>
                new TableCell({
                  borders: noBorders,
                  children: [
                    new Paragraph({
                      alignment: r.align === 'right' ? AlignmentType.RIGHT : AlignmentType.LEFT,
                      children: [
                        ...(r.label ? inlineToRuns(`${r.label} `, { bold: true, italics: false, underline: false, size: 20 }) : []),
                        ...inlineToRuns(r.text, { bold: false, italics: false, underline: false, size: 20 })
                      ]
                    })
                  ]
                })
            )
          })
        );
      }
      return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })];
    }
    case 'subject':
      return [
        new Paragraph({
          spacing: styleSpacing(b.style, { before: 200, after: 80 }),
          children: [
            new TextRun({ text: 'विषय: ', bold: true, font: FONT }),
            ...inlineToRuns(b.text, { bold: b.style?.bold ?? true, italics: b.style?.italic ?? false, underline: b.style?.underline ?? false, size: b.style?.fontSizePt ? styleSize(b.style, 23) : undefined })
          ]
        })
      ];
    case 'salutation':
      return [new Paragraph({ spacing: styleSpacing(b.style, { before: 120, after: 60 }), children: inlineToRuns(b.text, { bold: b.style?.bold ?? true, italics: b.style?.italic ?? false, underline: b.style?.underline ?? false }) })];
    case 'paragraph':
      return [
        new Paragraph({
          alignment: styleAlign(b as never, b.align),
          spacing: styleSpacing(b.style, { after: 100, line: 340 }),
          indent: b.indent ? { firstLine: convertMillimetersToTwip(8) } : undefined,
          children: inlineToRuns(b.html, { bold: b.style?.bold ?? b.bold, italics: b.style?.italic ?? false, underline: b.style?.underline ?? false, size: b.style?.fontSizePt ? styleSize(b.style, 23) : undefined })
        })
      ];
    case 'numbered':
      return b.items.map(
        (item, i) =>
          new Paragraph({
            alignment: styleAlign(b as never, 'justify'),
            spacing: styleSpacing(b.style, { after: 60, line: 320 }),
            indent: { left: convertMillimetersToTwip(6), hanging: convertMillimetersToTwip(5) },
            children: [new TextRun({ text: `${b.start + i}. `, bold: true, font: FONT }), ...inlineToRuns(item, { bold: b.style?.bold ?? false, italics: b.style?.italic ?? false, underline: b.style?.underline ?? false, size: b.style?.fontSizePt ? styleSize(b.style, 23) : undefined })]
          })
      );
    case 'fieldTable': {
      const rows: TableRow[] = [];
      for (let i = 0; i < b.rows.length; i += b.columns) {
        const slice = b.rows.slice(i, i + b.columns);
        rows.push(
          new TableRow({
            children: slice.map((r) => new TableCell({
              borders: noBorders,
              columnSpan: r.span === 2 ? 2 : 1,
              children: [
                new Paragraph({
                  spacing: { after: 60 },
                  children: [
                    ...inlineToRuns(`${r.label}: `, { bold: true, italics: false, underline: false, size: 21 }),
                    ...inlineToRuns(r.text, { bold: false, italics: false, underline: false, size: 21 })
                  ]
                })
              ]
            }))
          })
        );
      }
      return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })];
    }
    case 'repeatTable': {
      const headerRow = new TableRow({
        tableHeader: true,
        children: b.columns.map(
          (c) =>
            new TableCell({
              shading: { fill: 'F0F0F0' },
              children: [new Paragraph({ children: [new TextRun({ text: c.label, bold: true, font: FONT, size: 20 })] })]
            })
        )
      });
      const bodyRows = b.rows.map(
        (row) =>
          new TableRow({
            children: b.columns.map((c) => new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: row[c.key] ?? '', font: FONT, size: 20 })] })]
            }))
          })
      );
      const totalRow = b.totalRow
        ? [
            new TableRow({
              children: b.totalRow.cells.map(
                (cell) =>
                  new TableCell({
                    shading: { fill: 'F7F7F7' },
                    children: [new Paragraph({ children: [new TextRun({ text: cell, bold: true, font: FONT, size: 20 })] })]
                  })
              )
            })
          ]
        : [];
      return [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [headerRow, ...bodyRows, ...totalRow]
        })
      ];
    }
    case 'declaration':
      return [
        new Paragraph({
          alignment: styleAlign(b as never, 'left'),
          spacing: styleSpacing(b.style, { before: 240, after: 120 }),
          border: boxBorder,
          children: inlineToRuns(b.text, { bold: b.style?.bold ?? false, italics: b.style?.italic ?? false, underline: b.style?.underline ?? false, size: styleSize(b.style, 21) })
        }),
        signatureSlot({ name: b.signatureLabel, role: '', showDate: false })
      ];
    case 'signatures': {
      if (b.layout === 'right') {
        return [
          new Paragraph({ children: [new TextRun({ text: '', font: FONT })] }),
          ...b.slots.map((slot) => signatureSlot({ name: slot.name, role: slot.role, showDate: slot.showDate, label: slot.label }))
        ];
      }
      /* spread layout: borderless table so slots sit side by side */
      return [
        new Paragraph({ children: [new TextRun({ text: '', font: FONT })] }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: b.slots.map((slot) => new TableCell({ borders: noBorders, children: [sigParagraph(slot)] }))
            })
          ]
        })
      ];
    }
    case 'witnesses':
      return [
        new Paragraph({ spacing: { before: 240 }, children: [new TextRun({ text: b.title, bold: true, font: FONT })] }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [new TableRow({ children: b.slots.map((s) => new TableCell({ borders: noBorders, children: [sigParagraph({ name: s.name, role: s.address, showDate: false })] })) })]
        })
      ];
    case 'annexList':
      return [
        new Paragraph({ spacing: { before: 240, after: 60 }, children: [new TextRun({ text: b.title, bold: true, font: FONT })] }),
        ...b.items.map(
          (item) =>
            new Paragraph({
              bullet: { level: 0 },
              children: inlineToRuns(item, { bold: false, italics: false, underline: false, size: 20 })
            })
        )
      ];
  }
}

function sigParagraph(s: { label?: string; name: string; role: string; showDate: boolean }): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 460 },
    children: [
      new TextRun({ text: ' ', font: FONT, size: 2, underline: {} }),
      new TextRun({ text: '', break: 1 }),
      ...(s.label ? [new TextRun({ text: s.label, font: FONT, size: 18, color: '555555' })] : []),
      ...(s.label ? [new TextRun({ text: '', break: 1 })] : []),
      new TextRun({ text: s.name, bold: true, font: FONT, size: 21 }),
      ...(s.role ? [new TextRun({ text: ` (${s.role})`, font: FONT, size: 19, color: '444444' })] : [])
    ],
    border: { top: { style: BorderStyle.DOTTED, size: 6, color: '333333', space: 4 } }
  });
}

function signatureSlot(s: { label?: string; name: string; role: string; showDate: boolean }): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.RIGHT,
    spacing: { before: 420, after: 60 },
    indent: { right: convertMillimetersToTwip(4) },
    children: [
      ...(s.label ? [new TextRun({ text: s.label, font: FONT, size: 18, color: '555555' }), new TextRun({ text: '', break: 1 })] : []),
      new TextRun({ text: s.name, bold: true, font: FONT, size: 21 }),
      ...(s.role ? [new TextRun({ text: ` (${s.role})`, font: FONT, size: 19, color: '444444' })] : []),
      new TextRun({ text: '', break: 1 }),
      new TextRun({ text: ' ', size: 2, font: FONT })
    ],
    border: { top: { style: BorderStyle.DOTTED, size: 6, color: '333333', space: 6 } }
  });
}

const noBorders = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
};

const boxBorder = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '999999', space: 4 },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '999999', space: 4 },
  left: { style: BorderStyle.SINGLE, size: 4, color: '999999', space: 4 },
  right: { style: BorderStyle.SINGLE, size: 4, color: '999999', space: 4 }
};

/** RenderedDocument → .docx file bytes. */
export async function renderedDocToDocx(doc: RenderedDocument): Promise<Uint8Array> {
  const children: (Paragraph | Table)[] = [];

  if (doc.header.style !== 'none') {
    const headerTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: noBorders,
              children: doc.header.officeLines.map((l) => new Paragraph({ children: [new TextRun({ text: l, bold: true, font: FONT, size: 21 })] }))
            }),
            new TableCell({
              borders: noBorders,
              children: [
                ...(doc.header.showReferenceNo && doc.header.referenceNo
                  ? [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: doc.header.referenceNo, font: FONT, size: 18 })] })]
                  : []),
                ...(doc.header.showDate ? [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: doc.header.dateBsNumeric, font: FONT, size: 18 })] })] : [])
              ]
            })
          ]
        })
      ]
    });
    children.push(headerTable);
    children.push(
      new Paragraph({
        spacing: { after: 160 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: '333333' } },
        children: [new TextRun({ text: '', font: FONT })]
      })
    );
  }

  for (const block of doc.blocks) children.push(...blockToElements(block));

  if (doc.footer.footerNote) {
    children.push(new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: doc.footer.footerNote, font: FONT, size: 17, color: '555555' })] }));
  }
  if (doc.footer.disclaimer) {
    children.push(
      new Paragraph({
        spacing: { before: 160 },
        border: boxBorder,
        children: [new TextRun({ text: doc.footer.disclaimer, font: FONT, size: 16, color: '7A2222' })]
      })
    );
  }

  const sectionFooter = doc.footer.showPageNumbers
    ? new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], font: FONT, size: 17, color: '444444' })
            ]
          })
        ]
      })
    : undefined;

  const m = doc.page.margins;
  const document = new Document({
    creator: 'eKagajSetu',
    title: doc.titleNe || doc.title,
    description: `eKagajSetu generated document${doc.docNumber ? ` (${doc.docNumber})` : ''}`,
    sections: [
      {
        properties: {
          page: {
            size: { width: convertMillimetersToTwip(210), height: convertMillimetersToTwip(297) },
            margin: {
              top: convertMillimetersToTwip(m.top),
              right: convertMillimetersToTwip(m.right),
              bottom: convertMillimetersToTwip(m.bottom),
              left: convertMillimetersToTwip(m.left)
            }
          }
        },
        ...(sectionFooter ? { footers: { default: sectionFooter } } : {}),
        children
      }
    ]
  });

  /* toBlob (not toBuffer) — Blob is available on Bun AND Cloudflare
     Workers, so DOCX generation stays fully portable. */
  const blob = await Packer.toBlob(document);
  return new Uint8Array(await blob.arrayBuffer());
}
