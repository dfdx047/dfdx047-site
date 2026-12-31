#!/usr/bin/env python3
"""Atualiza os dados publicos do site dfdx047.com.

Usa apenas a biblioteca padrao do Python 3.
Gera:
  - public/data/youtube.json
  - public/data/github.json
  - public/data/roadmap.json

Nenhum campo volatil (timestamp / last_checked_at) e gravado, para que
o git diff so detecte mudanca real: video novo, release nova, estrela
ou download novo.
"""

import json
import os
import re
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG_DIR = ROOT / "config"
DATA_DIR = ROOT / "public" / "data"
ICONS_DIR = ROOT / "public" / "assets" / "icons"

ICON_EXTENSIONS = {".png", ".webp", ".svg", ".jpg", ".jpeg"}
ICON_MIN_BYTES = 500
ICON_MAX_BYTES = 2 * 1024 * 1024

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
TIMEOUT = 20

ATOM_NS = {"atom": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Nao segue redirecionamentos: devolve o status original (301/302/303)."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def load_json(path):
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path, payload):
    """Grava JSON deterministico, apenas se o conteudo mudou."""
    text = json.dumps(payload, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        if path.read_text(encoding="utf-8") == text:
            return
    except OSError:
        pass
    path.write_text(text, encoding="utf-8")


def http_get_bytes(url, headers=None):
    request_headers = {"User-Agent": USER_AGENT}
    if headers:
        request_headers.update(headers)
    req = urllib.request.Request(url, headers=request_headers)
    with urllib.request.urlopen(req, timeout=TIMEOUT) as response:
        return response.read()


def http_get_json(url, headers=None):
    raw = http_get_bytes(url, headers=headers)
    return json.loads(raw.decode("utf-8"))


def is_short(video_id):
    """Retorna True se for Short, False se for video longo, None se erro de rede."""
    url = f"https://www.youtube.com/shorts/{video_id}"
    opener = urllib.request.build_opener(NoRedirectHandler())
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(req, timeout=TIMEOUT) as response:
            # Resposta 200: a pagina /shorts/ existe -> e um Short.
            return response.status == 200
    except urllib.error.HTTPError as exc:
        # Sem seguir redirects, 301/302/303 indicam redirecionamento para /watch?v= -> video longo.
        if exc.code in (301, 302, 303):
            return False
        # Qualquer outro status HTTP inesperado: trata como erro de verificacao.
        return None
    except Exception:
        return None


def fetch_youtube(rss_url):
    raw = http_get_bytes(rss_url)
    root = ET.fromstring(raw)
    entries = []
    for entry in root.findall("atom:entry", ATOM_NS):
        video_id_el = entry.find("yt:videoId", ATOM_NS)
        if video_id_el is None or not (video_id_el.text or "").strip():
            continue
        title_el = entry.find("atom:title", ATOM_NS)
        published_el = entry.find("atom:published", ATOM_NS)
        link_el = entry.find("atom:link[@rel='alternate']", ATOM_NS)
        video_id = video_id_el.text.strip()
        entries.append(
            {
                "video_id": video_id,
                "title": (title_el.text or "").strip() if title_el is not None else "",
                "url": (link_el.get("href") or f"https://www.youtube.com/watch?v={video_id}").strip()
                if link_el is not None
                else f"https://www.youtube.com/watch?v={video_id}",
                "published": (published_el.text or "").strip() if published_el is not None else "",
            }
        )

    if not entries:
        raise RuntimeError("Feed RSS do YouTube sem entradas validas.")

    # Da mais recente para a mais antiga: ignora Shorts e escolhe o primeiro video longo.
    selected = None
    for entry in entries:
        result = is_short(entry["video_id"])
        if result is None:
            # Erro de rede no teste de Short: fallback seguro para a entrada mais recente.
            break
        if result:
            continue
        selected = entry
        break

    if selected is None:
        selected = entries[0]

    return {
        "video_id": selected["video_id"],
        "title": selected["title"],
        "url": selected["url"],
        "published": selected["published"],
        "thumbnail_maxres": f"https://i.ytimg.com/vi/{selected['video_id']}/maxresdefault.jpg",
        "thumbnail_hq": f"https://i.ytimg.com/vi/{selected['video_id']}/hqdefault.jpg",
    }


def github_headers():
    headers = {"Accept": "application/vnd.github+json"}
    token = os.environ.get("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def repo_slug(name):
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "repo"


# Termos que denunciam imagem de upstream, exemplo, teste ou screenshot.
# Nunca devem virar icone de projeto no site.
_ICON_BLACKLIST_STRONG = (
    "xendroid", "battler", "upstream", "screenshot", "banner", "mockup",
    "preview", "background",
)
_ICON_BLACKLIST_TOKENS = ("sample", "example", "test", "demo")


def _is_blacklisted(path):
    lower = path.lower()
    if any(term in lower for term in _ICON_BLACKLIST_STRONG):
        return True
    tokens = set(re.split(r"[^a-z0-9]+", lower))
    return bool(tokens & set(_ICON_BLACKLIST_TOKENS))


def _icon_score(path, repo_name=""):
    """Pontua um caminho de imagem da Git Trees. Retorna None se deve ser ignorado."""
    parts = path.split("/")
    lower_parts = [part.lower() for part in parts]
    basename = lower_parts[-1]
    stem = basename.rsplit(".", 1)[0] if "." in basename else basename
    ext = Path(path).suffix.lower()
    if ext not in ICON_EXTENSIONS:
        return None
    if "build" in lower_parts:
        return None
    if _is_blacklisted(path):
        return None
    if stem == "ic_launcher_background":
        return None

    is_root = len(parts) == 1
    first_dir = lower_parts[0] if len(parts) > 1 else ""
    allowed_dirs = {"assets", "docs", "images", ".github"}
    # Modulo principal do app (app/src/main ou android/app/src/main), nao subprojeto.
    in_main_module = any(
        lower_parts[i] == "app" and lower_parts[i + 1] == "src" and lower_parts[i + 2] == "main"
        for i in range(len(lower_parts) - 2)
    )
    repo_key = re.sub(r"[^a-z0-9]", "", (repo_name or "").lower())

    # 1) Launcher oficial do modulo principal em alta densidade.
    if in_main_module and len(parts) >= 2 and lower_parts[-2] == "mipmap-xxxhdpi" and stem in ("ic_launcher", "ic_launcher_round"):
        return 120 if stem == "ic_launcher" else 119
    if in_main_module and stem == "ic_launcher-playstore":
        return 110
    # 2) Nome explicito do proprio repositorio (ex.: tessella.png, xenolith.png).
    if repo_key and repo_key in stem:
        return 100
    # 3) Icones de alta resolucao / Play Store / app completo.
    playstore_markers = ("ic_launcher-playstore", "playstore-icon", "app_icon", "appicon")
    if any(marker in basename for marker in playstore_markers):
        return 95 if (is_root or first_dir in allowed_dirs) else 85
    if basename in ("icon.png", "logo.png", "icon.webp", "logo.webp", "icon.svg", "logo.svg"):
        return 95 if (is_root or first_dir in allowed_dirs) else 85
    if stem in ("icon", "logo") and is_root:
        return 95

    # 4) Launcher Android em outras densidades.
    if len(parts) >= 2 and stem in ("ic_launcher", "ic_launcher_round"):
        density_scores = {
            "mipmap-xxhdpi": 70,
            "mipmap-xhdpi": 60,
            "drawable-xxxhdpi": 65,
            "drawable": 50,
            "drawable-xxhdpi": 68,
            "drawable-xhdpi": 58,
        }
        if lower_parts[-2] in density_scores:
            return density_scores[lower_parts[-2]] + (5 if in_main_module else 0)

    # 5) Fallback de marca e foreground (ultimo recurso).
    if stem == "ic_launcher_foreground":
        return 20 if in_main_module else 10
    if first_dir in ("assets", "docs", "images", "res") and ("icon" in stem or "logo" in stem):
        return 30
    if "res" in lower_parts and ("icon" in stem or "logo" in stem):
        return 25
    return None


def _image_dimensions(data):
    """Le (largura, altura) do cabecalho PNG/JPEG/WebP. None se formato desconhecido."""
    if len(data) < 12:
        return None
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) >= 24:
        import struct
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                import struct
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return (w, h)
            if i + 4 > len(data):
                break
            seg = int.from_bytes(data[i + 2:i + 4], "big")
            if seg < 2:
                break
            i += 2 + seg
        return None
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP" and len(data) >= 30:
        fmt = data[12:16]
        if fmt == b"VP8X":
            return (1 + int.from_bytes(data[24:27], "little"), 1 + int.from_bytes(data[27:30], "little"))
        if fmt == b"VP8 ":
            return (int.from_bytes(data[26:28], "little") & 0x3FFF, int.from_bytes(data[28:30], "little") & 0x3FFF)
        if fmt == b"VP8L" and len(data) >= 25:
            b = data[21:25]
            return (1 + (((b[1] & 0x3F) << 8) | b[0]), 1 + (((b[3] & 0x0F) << 10) | (b[2] << 2) | ((b[1] & 0xC0) >> 6)))
    return None


def _icon_dimensions_ok(data, ext):
    """Rejeita banners retangulares (>1.8:1) e imagens minusculas (<64px). SVG: aceita."""
    if ext == ".svg":
        return True
    dims = _image_dimensions(data)
    if dims is None:
        return False
    w, h = dims
    if w < 64 or h < 64 or w == 0 or h == 0:
        return False
    return max(w, h) / min(w, h) <= 1.8


def _icon_sort_key(candidate):
    """Ordena candidatos: maior pontuacao, depois extensao preferida, depois caminho."""
    path, score = candidate
    ext_priority = {".png": 0, ".webp": 1, ".svg": 2, ".jpg": 3, ".jpeg": 4}
    return (-score, ext_priority.get(Path(path).suffix.lower(), 5), path)


def _download_icon(username, repo_name, branch, path):
    """Baixa e valida tamanho + dimensoes reais. Retorna bytes ou None."""
    url = f"https://raw.githubusercontent.com/{username}/{repo_name}/{branch}/{path}"
    try:
        data = http_get_bytes(url)
    except Exception:
        return None
    if not (ICON_MIN_BYTES <= len(data) <= ICON_MAX_BYTES):
        return None
    if not _icon_dimensions_ok(data, Path(path).suffix.lower()):
        return None
    return data


def _save_icon(slug, path, data):
    ext = Path(path).suffix.lower().lstrip(".")
    dest = ICONS_DIR / f"{slug}.{ext}"
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    try:
        if dest.exists() and dest.read_bytes() == data:
            pass  # Determinismo: nao sobrescreve se os bytes sao identicos.
        else:
            dest.write_bytes(data)
    except OSError:
        return None
    return f"assets/icons/{slug}.{ext}"


def resolve_repo_icon(username, repo, custom_icons, icon_repo_paths=None):
    """Retorna (icon_value, source_path_or_None). icon_value e None se nao houver icone.

    Precedencia: custom_icons > icon_repo_paths (string = caminho fixo, null = monograma
    forcado) > descoberta automatica via Git Trees com blacklist e checagem de dimensoes.
    """
    name = repo.get("name", "")
    if not name:
        return None, None

    custom = custom_icons.get(name)
    if isinstance(custom, str) and custom.strip():
        return custom.strip(), None

    if icon_repo_paths and name in icon_repo_paths:
        fixed = icon_repo_paths.get(name)
        if fixed is None:
            return None, None  # Monograma forcado: nenhum icone aceito neste repo.
        if isinstance(fixed, str) and fixed.strip():
            branch = repo.get("default_branch") or "main"
            data = _download_icon(username, name, branch, fixed.strip())
            if data is not None:
                saved = _save_icon(repo_slug(name), fixed.strip(), data)
                if saved:
                    return saved, fixed.strip()
            return None, None  # Caminho fixo invalido: nao cai para heuristica.

    branch = repo.get("default_branch") or "main"
    try:
        tree = http_get_json(
            f"https://api.github.com/repos/{username}/{name}/git/trees/{branch}?recursive=1",
            headers=github_headers(),
        )
    except Exception:
        return None, None
    if not isinstance(tree, dict):
        return None, None

    candidates = []
    for item in tree.get("tree") or []:
        if not isinstance(item, dict) or item.get("type") != "blob":
            continue
        path = item.get("path") or ""
        score = _icon_score(path, name)
        if score is not None:
            candidates.append((path, score))
    candidates.sort(key=_icon_sort_key)
    if candidates:
        print(f"  Icone candidatos {name}: " + ", ".join(f"{p} ({s})" for p, s in candidates[:6]))

    for path, _score in candidates:
        data = _download_icon(username, name, branch, path)
        if data is None:
            continue
        saved = _save_icon(repo_slug(name), path, data)
        if saved:
            return saved, path
    return None, None


def prune_orphan_icons(kept_filenames, custom_icons):
    """Remove icones orfaos (nome exato do arquivo), preservando custom_icons locais."""
    if not ICONS_DIR.is_dir():
        return
    protected = set(kept_filenames or set())
    for value in (custom_icons or {}).values():
        if isinstance(value, str) and value.strip() and not value.strip().startswith(("http://", "https://")):
            protected.add(Path(value.strip()).name)
    for file in ICONS_DIR.iterdir():
        if not file.is_file() or file.name in protected:
            continue
        try:
            file.unlink()
        except OSError:
            pass


def fetch_github(username, projects_config):
    exclude = {name.lower() for name in projects_config.get("exclude_repos", [])}
    pinned = list(projects_config.get("pinned_repos", []))
    max_repos = int(projects_config.get("max_repos", 8))

    repos_url = f"https://api.github.com/users/{username}/repos?per_page=100&sort=pushed"
    all_repos = http_get_json(repos_url, headers=github_headers())
    if not isinstance(all_repos, list):
        raise RuntimeError("Resposta inesperada da API do GitHub (repositorios).")

    candidates = []
    by_name = {}
    for repo in all_repos:
        if not isinstance(repo, dict):
            continue
        if repo.get("fork") or repo.get("archived"):
            continue
        name = repo.get("name", "")
        if not name or name.lower() in exclude:
            continue
        candidates.append(repo)
        by_name[name.lower()] = repo

    # Pinned primeiro, na ordem declarada; nomes inexistentes sao ignorados silenciosamente.
    selected = []
    seen = set()
    for name in pinned:
        repo = by_name.get(name.lower())
        if repo is not None and id(repo) not in seen:
            selected.append(repo)
            seen.add(id(repo))

    # Restante: mais recentemente atualizados (updated_at), desempate por estrelas.
    remaining = [repo for repo in candidates if id(repo) not in seen]
    remaining.sort(
        key=lambda r: (str(r.get("updated_at") or ""), int(r.get("stargazers_count") or 0)),
        reverse=True,
    )
    selected.extend(remaining)
    selected = selected[:max_repos]

    custom_icons = projects_config.get("custom_icons") or {}
    if not isinstance(custom_icons, dict):
        custom_icons = {}
    icon_repo_paths = projects_config.get("icon_repo_paths") or {}
    if not isinstance(icon_repo_paths, dict):
        icon_repo_paths = {}

    output = []
    kept_filenames = set()
    for repo in selected:
        name = repo.get("name", "")
        icon, icon_source = resolve_repo_icon(username, repo, custom_icons, icon_repo_paths)
        if icon_source:
            print(f"  Icone: {name} <- {icon_source} -> {icon}")
        elif icon:
            print(f"  Icone customizado: {name} -> {icon}")
        else:
            print(f"  Icone: {name} (nenhum encontrado; fallback monograma)")
        if icon and not icon.startswith(("http://", "https://")):
            kept_filenames.add(Path(icon).name)
        releases = []
        try:
            releases_data = http_get_json(
                f"https://api.github.com/repos/{username}/{name}/releases?per_page=20",
                headers=github_headers(),
            )
            if isinstance(releases_data, list):
                releases = releases_data
        except Exception:
            releases = []

        total_downloads = 0
        for release in releases:
            for asset in release.get("assets") or []:
                try:
                    total_downloads += int(asset.get("download_count") or 0)
                except (TypeError, ValueError):
                    continue

        latest = releases[0] if releases else None
        output.append(
            {
                "name": name,
                "description": repo.get("description") or "",
                "html_url": repo.get("html_url") or f"https://github.com/{username}/{name}",
                "language": repo.get("language") or "",
                "stars": int(repo.get("stargazers_count") or 0),
                "forks": int(repo.get("fork_count") or repo.get("forks_count") or 0),
                "updated_at": repo.get("updated_at") or "",
                "latest_release_tag": (latest or {}).get("tag_name") or "",
                "latest_release_name": (latest or {}).get("name") or "",
                "latest_release_url": (latest or {}).get("html_url") or "",
                "latest_release_date": (latest or {}).get("published_at") or "",
                "total_downloads": total_downloads,
                "icon": icon,
            }
        )
    # Remove icones orfaos (ex.: extensao antiga apos troca de fonte).
    prune_orphan_icons(kept_filenames, custom_icons)
    return output


def main():
    site_config = load_json(CONFIG_DIR / "site-config.json")
    projects_config = load_json(CONFIG_DIR / "projects.json")

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    youtube_data = fetch_youtube(site_config["youtube"]["rss_url"])
    write_json(DATA_DIR / "youtube.json", youtube_data)

    github_data = fetch_github(site_config.get("github_username", "dfdx047"), projects_config)
    write_json(DATA_DIR / "github.json", github_data)

    write_json(DATA_DIR / "roadmap.json", projects_config.get("upcoming", []))

    print(f"YouTube: {youtube_data['video_id']} - {youtube_data['title']}")
    print(f"GitHub: {len(github_data)} repositorios")
    for repo in github_data:
        tag = repo["latest_release_tag"] or "sem release"
        print(f"  - {repo['name']}: {tag} | {repo['stars']} estrelas | {repo['total_downloads']} downloads")
    print(f"Roadmap: {len(projects_config.get('upcoming', []))} itens")


if __name__ == "__main__":
    main()
