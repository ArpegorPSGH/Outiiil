#!/usr/bin/env python3
"""
scripts/serve_doc.py
Compile de façon incrémentale la documentation locale puis démarre un serveur
HTTP local et ouvre le navigateur par défaut.

Usage :
  python scripts/serve_doc.py [--port 8765] [--full] [--max-depth 3] [--no-build] [--no-open]
"""

import argparse
import functools
import http.server
import os
import socket
import sys
import threading
import time
import urllib.parse
import webbrowser

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
import build_docs


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """Serveur de fichiers statiques local sans cache HTTP ni logs de requêtes normaux."""

    # Verrou et drapeau partagés pour n'émettre Clear-Site-Data qu'au premier chargement HTML
    _cache_clear_lock = threading.Lock()
    _initial_cache_cleared = False

    def log_message(self, format, *args):
        """Supprime les logs des requêtes HTTP normales du serveur."""
        pass

    def send_head(self):
        """Force un envoi complet (sans 304) et marque la réponse initiale pour purger le cache navigateur."""
        # Ignore les en-têtes conditionnels pour éviter tout 304 Not Modified depuis le cache local
        for header_name in ("If-Modified-Since", "If-None-Match"):
            if header_name in self.headers:
                del self.headers[header_name]

        parsed = urllib.parse.urlsplit(self.path)
        query = urllib.parse.parse_qs(parsed.query)
        is_root_or_html = parsed.path.endswith("/") or parsed.path.endswith(".html")

        self._send_clear_site_data = False
        if is_root_or_html:
            with QuietHandler._cache_clear_lock:
                if "nocache" in query or not QuietHandler._initial_cache_cleared:
                    QuietHandler._initial_cache_cleared = True
                    self._send_clear_site_data = True

        return super().send_head()

    def end_headers(self):
        """Ajoute les en-têtes anti-cache et purge le cache d'origine lors du premier accès."""
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        if getattr(self, "_send_clear_site_data", False):
            # Purge tout cache HTTP résiduel d'une exécution précédente sur cette origine locale
            self.send_header("Clear-Site-Data", '"cache"')
        super().end_headers()


def find_available_port(start_port, max_tries=20):
    """Retourne le premier port TCP disponible à partir de start_port."""
    for port in range(start_port, start_port + max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return start_port


def main():
    """Point d'entrée CLI : génère le site, démarre le serveur et ouvre le navigateur."""
    parser = argparse.ArgumentParser(
        description="Génère et sert la documentation locale Outiiil."
    )
    parser.add_argument("--port", type=int, default=8765,
                        help="Port HTTP de départ (défaut: 8765).")
    parser.add_argument("--full", action="store_true",
                        help="Force une reconstruction complète avant de servir.")
    parser.add_argument("--max-depth", type=int, default=3,
                        help="Profondeur maximale des diagrammes de flux (défaut: 3).")
    parser.add_argument("--no-build", action="store_true",
                        help="Sert le site déjà présent dans .doc_build/site sans reconstruire.")
    parser.add_argument("--no-open", action="store_true",
                        help="N'ouvre pas automatiquement le navigateur.")
    args = parser.parse_args()

    if args.no_build:
        site_dir = build_docs.DEFAULT_SITE_DIR
        if not os.path.exists(os.path.join(site_dir, "index.html")):
            print("[*] Aucun site pré-compilé détecté, lancement d'un build initial...")
            site_dir = build_docs.build_docs(full=args.full, max_depth=args.max_depth)
    else:
        site_dir = build_docs.build_docs(full=args.full, max_depth=args.max_depth)

    port = find_available_port(args.port)
    url = f"http://127.0.0.1:{port}/"
    # Paramètre anti-cache sur l'URL ouverte pour contourner un éventuel cache navigateur heuristique
    launch_url = f"{url}?nocache={int(time.time() * 1000)}"
    handler = functools.partial(QuietHandler, directory=site_dir)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print("============================================================")
    print(f"  Documentation Outiiil disponible sur : {url}")
    print("  Appuyez sur Ctrl+C pour arrêter le serveur.")
    print("============================================================")

    if not args.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(launch_url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[*] Serveur de documentation arrêté.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
