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
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIG_DIR = ROOT / "config"
DATA_DIR = ROOT / "public" / "data"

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

    output = []
    for repo in selected:
        name = repo.get("name", "")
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
            }
        )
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
