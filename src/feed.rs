//! Read-only group feeds: a token bound to one group that exposes only that
//! group's monitors, so another site can show them without a login.

use axum::extract::{Path, State};
use axum::http::{HeaderMap, header};
use axum::routing::{delete, get};
use axum::{Json, Router};
use rusqlite::{Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::api::{ApiError, ApiResult, bad, lookups, summary_json};
use crate::audit::Audit;
use crate::auth::{self, Admin};
use crate::db::now_ms;
use crate::state::AppState;

const PREFIX: &str = "obsf_";
const BEATS: usize = 50;
const INCIDENTS: usize = 20;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/feeds", get(list_feeds).post(create_feed))
        .route("/feeds/{id}", delete(delete_feed))
        .route("/feed", get(read_feed))
}

fn insert(c: &Connection, name: &str, group_id: i64) -> anyhow::Result<(i64, String)> {
    let token = format!("{PREFIX}{}", auth::random_hex(24));
    let prefix: String = token.chars().take(10).collect();
    c.execute(
        "INSERT INTO feeds (name, group_id, token_hash, prefix, created_at) VALUES (?,?,?,?,?)",
        rusqlite::params![name, group_id, auth::api_token_hash(&token), prefix, now_ms()],
    )?;
    Ok((c.last_insert_rowid(), token))
}

/// CLI entry: mint a feed token for the group with this name.
pub fn create_for_group_name(c: &Connection, group: &str, name: &str) -> anyhow::Result<String> {
    let gid: Option<i64> = c
        .query_row("SELECT id FROM groups WHERE name = ? COLLATE NOCASE", [group], |r| r.get(0))
        .optional()?;
    let gid = gid.ok_or_else(|| anyhow::anyhow!("no group named '{group}'"))?;
    Ok(insert(c, name, gid)?.1)
}

#[derive(Deserialize)]
struct FeedReq {
    name: String,
    group_id: i64,
}

async fn list_feeds(State(st): State<AppState>, Admin(_): Admin) -> ApiResult<Json<Vec<Value>>> {
    let rows = st
        .db
        .call(|c| {
            let mut q = c.prepare(
                "SELECT f.id, f.name, f.group_id, g.name, f.prefix, f.created_at, f.last_used_at
                 FROM feeds f JOIN groups g ON g.id = f.group_id ORDER BY f.id",
            )?;
            let rows = q
                .query_map([], |r| {
                    Ok(json!({
                        "id": r.get::<_, i64>(0)?, "name": r.get::<_, String>(1)?,
                        "group_id": r.get::<_, i64>(2)?, "group_name": r.get::<_, String>(3)?,
                        "prefix": r.get::<_, String>(4)?, "created_at": r.get::<_, i64>(5)?,
                        "last_used_at": r.get::<_, Option<i64>>(6)?,
                    }))
                })?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            Ok(rows)
        })
        .await?;
    Ok(Json(rows))
}

async fn create_feed(State(st): State<AppState>, audit: Audit, Admin(_): Admin, Json(req): Json<FeedReq>) -> ApiResult<Json<Value>> {
    let name = req.name.trim().to_string();
    if name.is_empty() || name.chars().count() > 60 {
        return Err(bad("name_required", "Name is required (60 characters at most)"));
    }
    let (gid, n2) = (req.group_id, name.clone());
    let made = st
        .db
        .call(move |c| {
            let exists: bool = c.query_row("SELECT EXISTS(SELECT 1 FROM groups WHERE id = ?)", [gid], |r| r.get(0))?;
            if !exists {
                return Ok(None);
            }
            Ok(Some(insert(c, &n2, gid)?))
        })
        .await?;
    let Some((id, token)) = made else { return Err(ApiError::NotFound) };
    audit.log("feed.create", Some(("feed", id, &name)), Some(json!({ "group_id": gid })));
    Ok(Json(json!({ "id": id, "token": token })))
}

async fn delete_feed(State(st): State<AppState>, audit: Audit, Admin(_): Admin, Path(id): Path<i64>) -> ApiResult<Json<Value>> {
    let name = st
        .db
        .call(move |c| {
            let name = c.query_row("SELECT name FROM feeds WHERE id = ?", [id], |r| r.get::<_, String>(0)).optional()?;
            if name.is_some() {
                c.execute("DELETE FROM feeds WHERE id = ?", [id])?;
            }
            Ok(name)
        })
        .await?;
    let Some(name) = name else { return Err(ApiError::NotFound) };
    audit.log("feed.delete", Some(("feed", id, &name)), None);
    Ok(Json(json!({ "ok": true })))
}

fn bearer(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
        .map(str::trim)
        .filter(|t| t.starts_with(PREFIX))
}

/// Fields a feed may expose; internals such as hostnames and tags stay private.
fn public_monitor(m: &Value) -> Value {
    let mut out = json!({});
    for k in ["id", "name", "type", "url", "interval", "status", "latency_ms", "last_check", "uptime_24h", "cert", "domain", "ssl_problem", "maintenance", "beats"] {
        out[k] = m.get(k).cloned().unwrap_or(Value::Null);
    }
    out
}

fn summarize(monitors: &[Value]) -> Value {
    let count = |s: &str| monitors.iter().filter(|m| m["status"] == s).count();
    let ups: Vec<f64> = monitors.iter().filter_map(|m| m["uptime_24h"].as_f64()).collect();
    let avg = (!ups.is_empty()).then(|| ups.iter().sum::<f64>() / ups.len() as f64);
    json!({
        "total": monitors.len(), "up": count("up"), "down": count("down"), "pending": count("pending"),
        "paused": count("paused"), "maintenance": count("maintenance"), "avg_uptime_24h": avg,
    })
}

async fn read_feed(State(st): State<AppState>, headers: HeaderMap) -> ApiResult<Json<Value>> {
    let token = bearer(&headers).ok_or(ApiError::Unauthorized)?;
    let th = auth::api_token_hash(token);
    let found = st
        .db
        .call(move |c| {
            let row = c
                .query_row(
                    "SELECT f.id, f.group_id, g.name FROM feeds f JOIN groups g ON g.id = f.group_id WHERE f.token_hash = ?",
                    [&th],
                    |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, String>(2)?)),
                )
                .optional()?;
            if let Some((id, ..)) = &row {
                let now = now_ms();
                c.execute("UPDATE feeds SET last_used_at = ? WHERE id = ? AND COALESCE(last_used_at, 0) < ?", rusqlite::params![now, id, now - 30_000])?;
            }
            Ok(row)
        })
        .await?;
    let Some((_, gid, gname)) = found else { return Err(ApiError::Unauthorized) };

    let (all, look) = st.db.call(|c| Ok((crate::models::list_monitors(c)?, lookups(c)?))).await?;
    let mine: Vec<_> = all.iter().filter(|m| m.cfg.group_id == Some(gid)).collect();
    let ids: std::collections::HashSet<i64> = mine.iter().map(|m| m.id).collect();
    let monitors: Vec<Value> = mine.iter().map(|m| public_monitor(&summary_json(&st, m, &look, BEATS))).collect();
    let incidents = st.db.call(move |c| crate::activity::list(c, INCIDENTS, Some(&ids))).await?;

    Ok(Json(json!({
        "group": { "id": gid, "name": gname },
        "generated_at": now_ms(),
        "summary": summarize(&monitors),
        "monitors": monitors,
        "incidents": incidents,
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        c.execute_batch(crate::db::SCHEMA).unwrap();
        c
    }

    #[test]
    fn token_is_minted_for_a_named_group_and_stored_hashed() {
        let c = db();
        c.execute("INSERT INTO groups (name) VALUES ('Movently')", []).unwrap();
        let token = create_for_group_name(&c, "movently", "site").unwrap();
        assert!(token.starts_with("obsf_"));
        let stored: String = c.query_row("SELECT token_hash FROM feeds", [], |r| r.get(0)).unwrap();
        assert_eq!(stored, auth::api_token_hash(&token));
        assert_ne!(stored, token);
        assert!(create_for_group_name(&c, "missing", "x").is_err());
    }

    #[test]
    fn only_feed_tokens_are_accepted() {
        let mut h = HeaderMap::new();
        h.insert(header::AUTHORIZATION, "Bearer obs_abc".parse().unwrap());
        assert!(bearer(&h).is_none());
        h.insert(header::AUTHORIZATION, "Bearer obsf_abc".parse().unwrap());
        assert_eq!(bearer(&h), Some("obsf_abc"));
    }

    #[test]
    fn summary_counts_statuses_and_averages_uptime() {
        let ms = vec![
            json!({ "status": "up", "uptime_24h": 100.0 }),
            json!({ "status": "down", "uptime_24h": 50.0 }),
            json!({ "status": "paused", "uptime_24h": null }),
        ];
        let s = summarize(&ms);
        assert_eq!((s["total"].as_u64(), s["up"].as_u64(), s["down"].as_u64(), s["paused"].as_u64()), (Some(3), Some(1), Some(1), Some(1)));
        assert_eq!(s["avg_uptime_24h"].as_f64(), Some(75.0));
    }

    #[test]
    fn public_monitor_drops_internals() {
        let m = public_monitor(&json!({ "id": 1, "name": "a", "hostname": "secret.internal", "tags": ["x"], "status": "up" }));
        assert!(m.get("hostname").is_none() && m.get("tags").is_none());
        assert_eq!(m["name"], "a");
    }
}
