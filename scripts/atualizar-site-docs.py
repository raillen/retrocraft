#!/usr/bin/env python3
"""Sincroniza docs/index.html a partir dos capítulos canônicos docs/[0-9][0-9]-*.md.

Preserva o cabeçalho CSS, a navegação lateral e o script de busca de docs/index.html,
atualizando o markdown base64 de cada capítulo, o pacote consolidado pesquisa-completa.md
e o corpo HTML renderizado de cada <section id="XX-...">.
"""
from __future__ import annotations

import base64
import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
INDEX_HTML = DOCS / "index.html"


def render_inline(text: str, docs_dir: pathlib.Path) -> str:
    # Check if the whole paragraph is an SVG image reference: ![alt](file.svg)
    m_img = re.fullmatch(r"!\[([^\]]*)\]\(([^)]+)\)", text.strip())
    if m_img:
        alt, target = m_img.group(1), m_img.group(2)
        svg_path = (docs_dir / target).resolve()
        if svg_path.exists() and svg_path.suffix.lower() == ".svg":
            svg_raw = svg_path.read_text(encoding="utf-8").strip()
            svg_raw = re.sub(r"^<\?xml[^>]*\?>\s*", "", svg_raw)
            return svg_raw
        return f'<img alt="{html.escape(alt)}" src="{html.escape(target)}">'

    # Escape HTML first, protecting inline code spans
    code_spans: list[str] = []

    def save_code(match: re.Match[str]) -> str:
        idx = len(code_spans)
        code_spans.append(f"<code>{html.escape(match.group(1))}</code>")
        return f"\x00CODE{idx}\x00"

    processed = re.sub(r"`([^`]+)`", save_code, text)
    processed = html.escape(processed, quote=False)

    # Links: [label](url)
    def replace_link(match: re.Match[str]) -> str:
        label = match.group(1)
        url = html.unescape(match.group(2))
        return f'<a href="{html.escape(url, quote=True)}">{label}</a>'

    processed = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", replace_link, processed)
    # Bold and italic
    processed = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", processed)
    processed = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", processed)

    for idx, span in enumerate(code_spans):
        processed = processed.replace(f"\x00CODE{idx}\x00", span)

    return processed


def markdown_to_section_html(md_text: str, filename: str, docs_dir: pathlib.Path) -> tuple[str, str]:
    lines = md_text.splitlines()
    title = filename
    body_lines: list[str] = []
    found_title = False
    for line in lines:
        if not found_title and line.startswith("# "):
            title = line[2:].strip()
            found_title = True
        else:
            body_lines.append(line)

    b64 = base64.b64encode(md_text.encode("utf-8")).decode("ascii")
    sec_id = filename[:-3]
    out: list[str] = [
        f'<section id="{html.escape(sec_id)}">'
        f'<div class="sectionhead"><h2>{html.escape(title)}</h2>'
        f'<a class="download" download="{html.escape(filename)}" '
        f'href="data:text/markdown;charset=utf-8;base64,{b64}">Baixar .md</a></div>'
    ]

    i = 0
    n = len(body_lines)
    while i < n:
        line = body_lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Fenced code block
        if stripped.startswith("```"):
            lang = stripped[3:].strip()
            code_lines: list[str] = []
            i += 1
            while i < n and not body_lines[i].strip().startswith("```"):
                code_lines.append(body_lines[i])
                i += 1
            i += 1  # skip closing ```
            cls = f' class="language-{html.escape(lang)}"' if lang else ""
            code_escaped = html.escape("\n".join(code_lines) + "\n")
            out.append(f"<pre><code{cls}>{code_escaped}</code></pre>")
            continue

        # Headings
        if stripped.startswith("### "):
            out.append(f"<h3>{render_inline(stripped[4:].strip(), docs_dir)}</h3>")
            i += 1
            continue
        if stripped.startswith("## "):
            out.append(f"<h3>{render_inline(stripped[3:].strip(), docs_dir)}</h3>")
            i += 1
            continue

        # Markdown table
        if stripped.startswith("|") and i + 1 < n and re.match(r"^\|\s*[-:]+", body_lines[i + 1].strip()):
            header_cells = [c.strip() for c in stripped.strip("|").split("|")]
            i += 2  # skip header and separator
            rows: list[list[str]] = []
            while i < n and body_lines[i].strip().startswith("|"):
                row_cells = [c.strip() for c in body_lines[i].strip().strip("|").split("|")]
                rows.append(row_cells)
                i += 1
            table_html = ["<table>", "<thead>", "<tr>"]
            for cell in header_cells:
                table_html.append(f"  <th>{render_inline(cell, docs_dir)}</th>")
            table_html.extend(["</tr>", "</thead>", "<tbody>"])
            for row in rows:
                table_html.append("<tr>")
                for cell in row:
                    table_html.append(f"  <td>{render_inline(cell, docs_dir)}</td>")
                table_html.append("</tr>")
            table_html.extend(["</tbody>", "</table>"])
            out.append("\n".join(table_html))
            continue

        # Unordered list
        if stripped.startswith("- "):
            items: list[str] = []
            while i < n and body_lines[i].strip().startswith("- "):
                items.append(body_lines[i].strip()[2:].strip())
                i += 1
            out.append("<ul>")
            for item in items:
                out.append(f"<li>{render_inline(item, docs_dir)}</li>")
            out.append("</ul>")
            continue

        # Paragraph (collect consecutive non-empty normal lines)
        para_lines: list[str] = []
        while (
            i < n
            and body_lines[i].strip()
            and not body_lines[i].strip().startswith(("```", "### ", "## ", "- ", "|"))
        ):
            para_lines.append(body_lines[i].strip())
            i += 1
        para_text = " ".join(para_lines)
        out.append(f"<p>{render_inline(para_text, docs_dir)}</p>")

    out.append("</section>")
    return title, "\n".join(out)


def main() -> int:
    chapters = sorted(DOCS.glob("[0-9][0-9]-*.md"))
    if not chapters:
        print("ERRO: nenhum capítulo [0-9][0-9]-*.md encontrado em docs/", file=sys.stderr)
        return 1

    existing = INDEX_HTML.read_text(encoding="utf-8")
    style_match = re.search(r"<style>.*?</style>", existing, flags=re.S)
    script_match = re.search(r"<script>.*?</script>", existing, flags=re.S)
    style_block = style_match.group(0) if style_match else "<style></style>"
    script_block = script_match.group(0) if script_match else "<script></script>"

    nav_links: list[str] = []
    sections_html: list[str] = []
    combined_md_parts: list[str] = ["# Gerador procedural de personagens 3D retrô — corpus sincronizado\n"]

    for ch in chapters:
        md_text = ch.read_text(encoding="utf-8")
        combined_md_parts.append(md_text.strip())
        title, sec_html = markdown_to_section_html(md_text, ch.name, DOCS)
        sec_id = ch.stem
        nav_links.append(f'<a href="#{html.escape(sec_id)}">{html.escape(title)}</a>')
        sections_html.append(sec_html)

    combined_md = "\n\n---\n\n".join(combined_md_parts) + "\n"
    combined_b64 = base64.b64encode(combined_md.encode("utf-8")).decode("ascii")

    html_doc = (
        '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<title>Pesquisa · Personagens Procedurais PS1</title>'
        f"{style_block}</head><body>"
        "<aside><strong>Personagens procedurais 3D</strong>"
        "<small>Corpus técnico · sincronizado com capítulos 00–16</small>"
        '<input id="search" type="search" placeholder="Buscar na pesquisa" aria-label="Buscar capítulos">'
        '<div id="count" aria-live="polite"></div>'
        f"<nav>{''.join(nav_links)}</nav></aside>"
        "<main><header>"
        '<div class="meta">Documentação técnica / sincronizada em 05.12.2026</div>'
        "<h1>Gerador procedural de personagens retrô</h1>"
        "<p>Base de pesquisa e estado de implementação para desenvolvedores e agentes de código. "
        "Estética PlayStation 1, anatomia modular, texturas, shaders, LODs geométricos e animações game-ready. "
        "Evidências verificadas (V/E), propostas (P) e lacunas explicitadas.</p>"
        '<div class="actions">'
        f'<a class="download" download="pesquisa-completa.md" '
        f'href="data:text/markdown;charset=utf-8;base64,{combined_b64}">Baixar pesquisa completa (.md)</a>'
        "</div></header>\n"
        + "\n".join(sections_html)
        + "\n<footer><p>Site derivado sincronizado automaticamente via scripts/atualizar-site-docs.py a partir de docs/00-mapa.md–16-bibliografia.md.</p></footer>"
        f"</main>{script_block}</body></html>\n"
    )

    INDEX_HTML.write_text(html_doc, encoding="utf-8")
    print(f"OK: {INDEX_HTML.relative_to(ROOT)} sincronizado ({len(chapters)} capítulos).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
