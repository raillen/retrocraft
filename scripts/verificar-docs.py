#!/usr/bin/env python3
"""Verifica a integridade da documentação do RetroCraft.

Checagens, todas determinísticas e somente leitura:

1. Todo link relativo em Markdown resolve para um arquivo ou diretório existente.
2. Todo capítulo ``docs/NN-*.md`` aparece no índice ``docs/README.md``.
3. Todo ADR ``docs/decisoes/adr-*.md`` aparece no índice ``docs/decisoes/README.md``.
4. Nenhum ADR tem status fora do vocabulário declarado no índice.

Saída: uma linha por problema, contagem final e código de saída 1 se houver
falha. Imagens ausentes conhecidas (ver ``docs/pesquisa/README.md``) contam
como aviso, não como falha; qualquer link novo quebrado conta como falha.

Uso:
    python3 scripts/verificar-docs.py [--listar-ausentes]

``--listar-ausentes`` imprime também os avisos de imagem ausente conhecida.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from urllib.parse import unquote

RAIZ = Path(__file__).resolve().parents[1]

DIRETORIOS_IGNORADOS = {".git", "node_modules", "dist", ".cache", "__pycache__"}

# Referências que já estavam sem arquivo antes da reorganização e estão
# documentadas em docs/pesquisa/README.md. Um link novo quebrado não entra aqui.
AUSENTES_CONHECIDOS = {
    "docs/pesquisa/pipeline-junction.svg",
    "docs/pesquisa/assets/character-lab-sheet.png",
    "docs/pesquisa/assets/profile-comparison.png",
    "docs/pesquisa/assets/junction-reference.png",
}

# Esquemas opacos: não apontam para arquivo do repositório. ``sandbox:`` aparece
# no relatório de pesquisa externa e referencia o ambiente onde ele foi gerado.
ESQUEMAS_EXTERNOS = (
    "http://",
    "https://",
    "mailto:",
    "tel:",
    "data:",
    "urn:",
    "ftp:",
    "sandbox:",
    "//",
)

PADRAO_LINK = re.compile(r"\]\(\s*(<[^>]+>|[^)\s]+)(?:\s+\"[^\"]*\")?\s*\)")

PADRAO_STATUS = re.compile(r"^- \*\*Status:\*\*\s*(.+)$", re.MULTILINE)

STATUS_VALIDOS = {"provisória", "aceita", "rejeitada"}


def arquivos_markdown() -> list[Path]:
    """Markdown do repositório, sem diretórios ignorados."""
    return sorted(
        caminho
        for caminho in RAIZ.rglob("*.md")
        if not DIRETORIOS_IGNORADOS.intersection(caminho.relative_to(RAIZ).parts)
    )


def alvo_externo(alvo: str) -> bool:
    """Verdadeiro para esquema externo, âncora pura ou destino vazio."""
    return not alvo or alvo.startswith("#") or alvo.startswith(ESQUEMAS_EXTERNOS)


def normalizar(alvo: str) -> str:
    """Remove cercas angulares, query, fragmento e escape de URL."""
    alvo = alvo.strip()
    if alvo.startswith("<") and alvo.endswith(">"):
        alvo = alvo[1:-1]
    alvo = alvo.split("#", 1)[0].split("?", 1)[0]
    return unquote(alvo)


def verificar_links() -> tuple[list[str], list[str]]:
    """Retorna (falhas, avisos) de links relativos."""
    falhas: list[str] = []
    avisos: list[str] = []
    for arquivo in arquivos_markdown():
        texto = arquivo.read_text(encoding="utf-8")
        origem = arquivo.relative_to(RAIZ)
        for bruto in PADRAO_LINK.findall(texto):
            alvo = normalizar(bruto)
            if alvo_externo(alvo):
                continue
            destino = (arquivo.parent / alvo).resolve()
            if destino.exists():
                continue
            try:
                relativo = destino.relative_to(RAIZ).as_posix()
            except ValueError:
                relativo = str(destino)
            if relativo in AUSENTES_CONHECIDOS:
                avisos.append(f"aviso    {origem}: imagem ausente conhecida -> {relativo}")
            else:
                falhas.append(f"link     {origem}: destino inexistente -> {relativo}")
    return falhas, avisos


def verificar_capitulos() -> list[str]:
    """Todo capítulo numerado precisa estar citado no índice de docs."""
    indice = RAIZ / "docs" / "README.md"
    falhas: list[str] = []
    if not indice.exists():
        return ["índice   docs/README.md não existe"]
    texto_indice = indice.read_text(encoding="utf-8")
    for capitulo in sorted((RAIZ / "docs").glob("[0-9][0-9]-*.md")):
        if capitulo.name not in texto_indice:
            falhas.append(f"capítulo {capitulo.name}: ausente do índice docs/README.md")
    return falhas


def verificar_adrs() -> list[str]:
    """Todo ADR precisa estar indexado e ter status reconhecido."""
    pasta = RAIZ / "docs" / "decisoes"
    indice = pasta / "README.md"
    falhas: list[str] = []
    if not indice.exists():
        return ["índice   docs/decisoes/README.md não existe"]
    texto_indice = indice.read_text(encoding="utf-8")
    for adr in sorted(pasta.glob("adr-*.md")):
        if adr.name not in texto_indice:
            falhas.append(f"adr      {adr.name}: ausente do índice de decisões")
        status = PADRAO_STATUS.search(adr.read_text(encoding="utf-8"))
        if not status:
            falhas.append(f"adr      {adr.name}: sem linha '- **Status:**'")
            continue
        valor = status.group(1).strip().lower()
        if not any(valor.startswith(valid) for valid in STATUS_VALIDOS):
            falhas.append(f"adr      {adr.name}: status inesperado -> {status.group(1).strip()}")
    return falhas


def principal(argv: list[str]) -> int:
    desconhecidos = [arg for arg in argv if arg != "--listar-ausentes"]
    if desconhecidos:
        print(f"argumento desconhecido: {' '.join(desconhecidos)}", file=sys.stderr)
        return 2

    falhas_links, avisos = verificar_links()
    falhas = falhas_links + verificar_capitulos() + verificar_adrs()

    for aviso in avisos if "--listar-ausentes" in argv else []:
        print(aviso)
    for falha in falhas:
        print(falha)

    markdown = len(arquivos_markdown())
    if falhas:
        print(f"\nfail: {len(falhas)} problema(s) em {markdown} arquivos Markdown")
        return 1
    print(f"pass: {markdown} arquivos Markdown, {len(avisos)} ausente(s) conhecido(s)")
    return 0


if __name__ == "__main__":
    sys.exit(principal(sys.argv[1:]))
