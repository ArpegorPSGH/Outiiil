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
import webbrowser

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
import build_docs


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """Serveur de fichiers statiques silencieux pour les logs de requêtes normaux."""

    def log_message(self, format, *args):
        pass


def find_available_port(start_port, max_tries=20):
    """Retourne le premier port TCP disponible à partir de start_port."""
    for port in range(start_port, start_port + max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return start_port


def main():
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
    handler = functools.partial(QuietHandler, directory=site_dir)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    print("============================================================")
    print(f"  Documentation Outiiil disponible sur : {url}")
    print("  Appuyez sur Ctrl+C pour arrêter le serveur.")
    print("============================================================")

    if not args.no_open:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[*] Serveur de documentation arrêté.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
