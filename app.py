import os
import uuid
from flask import Flask, jsonify, request
import psycopg2
from psycopg2.extras import Json

app = Flask(__name__)
DATABASE_URL = os.environ.get("DATABASE_URL")
ALLOWED_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "https://electricity-tycoon.onrender.com")

def db():
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is not configured")
    return psycopg2.connect(DATABASE_URL, connect_timeout=10)

@app.after_request
def cors(response):
    origin = request.headers.get("Origin")
    if origin == ALLOWED_ORIGIN:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response

@app.route("/health")
def health():
    return jsonify({"ok": True, "service": "electricity-tycoon-api"})

@app.route("/api/save/<player_id>", methods=["GET", "POST", "OPTIONS"])
def player_save(player_id):
    try:
        uuid.UUID(player_id)
    except (ValueError, TypeError):
        return jsonify({"error": "invalid player id"}), 400
    if request.method == "OPTIONS":
        return ("", 204)
    if request.method == "GET":
        with db() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT state FROM player_saves WHERE player_id = %s", (player_id,))
                row = cur.fetchone()
        return jsonify({"state": row[0] if row else None})
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict) or not isinstance(payload.get("state"), dict):
        return jsonify({"error": "state object required"}), 400
    with db() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO player_saves (player_id, state, updated_at)
                VALUES (%s, %s, NOW())
                ON CONFLICT (player_id) DO UPDATE
                SET state = EXCLUDED.state, updated_at = NOW()
            """, (player_id, Json(payload["state"])))
    return jsonify({"ok": True})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "10000")))
