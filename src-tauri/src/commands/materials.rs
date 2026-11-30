//! The English reading flow writes materials and sentences only. Legacy vocabulary,
//! proficiency and review tables remain untouched and are available as history.
use super::{import::SegmentInput, reader::ReaderToken, tags::TagInfo};
use crate::db::DbState;
use rusqlite::{params, Connection, OptionalExtension, Transaction, TransactionBehavior};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::State;

pub fn create_tables(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS material_import_actions (
        operation_id TEXT PRIMARY KEY, request_hash TEXT NOT NULL, file_id INTEGER NOT NULL,
        outcome TEXT NOT NULL, readable INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS restored_material_ids(file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,stable TEXT NOT NULL UNIQUE) STRICT;
    CREATE VIEW IF NOT EXISTS reader_material_ids AS
      SELECT f.id AS file_id,coalesce(b.stable,s.sync_id) AS stable FROM files f JOIN sync_entity_state s ON s.table_name='files' AND s.local_id=f.id
      LEFT JOIN restored_material_ids b ON b.file_id=f.id;
    CREATE TABLE IF NOT EXISTS reader_positions (
        file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
        segment_id INTEGER NOT NULL REFERENCES segments(id) ON DELETE CASCADE,
        content_hash TEXT NOT NULL, revision TEXT NOT NULL UNIQUE, parent TEXT, back INTEGER NOT NULL CHECK(back IN (0,1))
    ) STRICT;",
    )
}
#[derive(Serialize, Deserialize)]
pub struct MaterialInput {
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tag_ids: Vec<i64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub new_tag_names: Vec<String>,
    pub operation_id: String,
    pub name: String,
    pub content: String,
    pub segments: Vec<SegmentInput>,
    #[serde(default)]
    pub source: Option<super::source_media::YoutubeSource>,
    #[serde(default)]
    pub document: Option<super::document_source::DocumentSource>,
    #[serde(default)]
    pub normalized_kind: Option<String>,
}
#[derive(Debug, Serialize, Deserialize)]
pub struct ImportResult {
    pub file_id: i64,
    pub outcome: String,
    pub readable: bool,
}

fn readable_english_segment(text: &str) -> bool {
    text.chars().any(|c| c.is_ascii_alphabetic())
        || (text.chars().any(char::is_numeric) && !text.chars().any(char::is_alphabetic))
}

/// An explicit re-import may restore missing provenance only for one byte-exact
/// original subtitle with the same English segments and times. No rows or saved
/// snapshots are replaced, including user translations and personal meanings.
fn attach_exact_source(
    conn: &Connection,
    input: &MaterialInput,
    hash: &str,
) -> Result<Option<i64>, String> {
    let Some(source) = input.source.as_ref().filter(|s| s.audio.is_some()) else {
        return Ok(None);
    };
    if source.subtitle_sha256 != super::source_media::digest(input.content.as_bytes()) {
        return Ok(None);
    }
    let cues: Vec<_> = super::youtube::parse_srt(&input.content)
        .into_iter()
        .enumerate()
        .map(|(id, c)| super::source_media::Cue {
            id: id as u32,
            start_ms: c.start_ms,
            end_ms: c.end_ms,
            text: c.text,
        })
        .collect();
    if cues != source.cues {
        return Ok(None);
    }
    let ids = conn
        .prepare(
            "SELECT id FROM files WHERE content_hash=?1 AND content=?2
         AND language='en' AND type='srt' AND document_identity IS NULL
         AND ((media_source IS NULL AND media_identity IS NULL) OR
             CASE WHEN json_valid(media_source) THEN
                json_extract(media_source,'$.provider')='youtube'
                AND json_extract(media_source,'$.video_id')=?3
                AND json_extract(media_source,'$.audio') IS NULL
             ELSE FALSE END) ORDER BY id",
        )
        .map_err(|e| e.to_string())?
        .query_map(params![hash, input.content, source.video_id], |r| {
            r.get::<_, i64>(0)
        })
        .map_err(|e| e.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())?;
    if ids.len() != 1 {
        return Ok(None);
    }
    let id = ids[0];
    let rows=conn.prepare("SELECT index_num,en_text,start_time,end_time FROM segments WHERE file_id=?1 ORDER BY index_num,id").map_err(|e|e.to_string())?.query_map([id],|r|Ok((r.get::<_,i32>(0)?,r.get::<_,String>(1)?,r.get::<_,Option<String>>(2)?,r.get::<_,Option<String>>(3)?))).map_err(|e|e.to_string())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|e|e.to_string())?;
    if rows.len() != input.segments.len()
        || rows.iter().zip(&input.segments).any(|(a, b)| {
            a.0 != b.index || a.1 != b.en_text || a.2 != b.start_time || a.3 != b.end_time
        })
    {
        return Ok(None);
    }
    conn.execute(
        "UPDATE files SET media_source=?2,media_identity=?3 WHERE id=?1",
        params![
            id,
            serde_json::to_string(source).map_err(|e| e.to_string())?,
            source.key
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(Some(id))
}

/// Keep exact old TXT/SRT imports recognizable without rewriting their content,
/// hash, segment indices or saved identities. Normalized document offsets do
/// not belong to the legacy raw body and are therefore never attached to it.
fn legacy_document_duplicate(
    conn: &Connection,
    input: &MaterialInput,
) -> Result<Option<(i64, String, String)>, String> {
    let Some(document) = input
        .document
        .as_ref()
        .filter(|d| matches!(d.original_format.as_str(), "txt" | "srt"))
    else {
        return Ok(None);
    };
    let candidates=conn.prepare("SELECT id,content FROM files WHERE content_hash=?1 AND type=?2 AND language='en' AND document_identity IS NULL AND media_identity IS NULL ORDER BY id").map_err(|e|e.to_string())?
        .query_map(params![&document.source_sha256[..16],document.original_format],|r|Ok((r.get::<_,i64>(0)?,r.get::<_,String>(1)?))).map_err(|e|e.to_string())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|e|e.to_string())?;
    for (id, content) in candidates {
        if format!("{:x}", Sha256::digest(content.as_bytes())) != document.source_sha256 {
            continue;
        }
        let rows=conn.prepare("SELECT index_num,en_text,start_time,end_time FROM segments WHERE file_id=?1 ORDER BY index_num,id").map_err(|e|e.to_string())?.query_map([id],|r|Ok((r.get::<_,i32>(0)?,r.get::<_,String>(1)?,r.get::<_,Option<String>>(2)?,r.get::<_,Option<String>>(3)?))).map_err(|e|e.to_string())?.collect::<rusqlite::Result<Vec<_>>>().map_err(|e|e.to_string())?;
        if rows.len() == input.segments.len()
            && rows.iter().zip(&input.segments).all(|(a, b)| {
                a.0 == b.index && a.1 == b.en_text && a.2 == b.start_time && a.3 == b.end_time
            })
        {
            return Ok(Some((id, "en".into(), document.original_format.clone())));
        }
    }
    Ok(None)
}

pub fn import_material(conn: &Connection, input: &MaterialInput) -> Result<ImportResult, String> {
    import_material_with_attachment(conn, input, None)
}

pub(super) fn import_material_with_attachment(
    conn: &Connection,
    input: &MaterialInput,
    attachment: Option<&super::source_media::LocalAttachment>,
) -> Result<ImportResult, String> {
    import_material_with_files(conn, input, attachment, None)
}

pub(super) fn import_material_with_files(
    conn: &Connection,
    input: &MaterialInput,
    attachment: Option<&super::source_media::LocalAttachment>,
    original: Option<&super::library_attachments::Original>,
) -> Result<ImportResult, String> {
    let source = attachment
        .map(|entry| &entry.source)
        .or(input.source.as_ref());
    let name = input.name.to_lowercase();
    let kind = if input.document.is_some() {
        input
            .normalized_kind
            .as_deref()
            .filter(|v| matches!(*v, "txt" | "srt"))
            .ok_or("material_invalid_document")?
    } else if name.ends_with(".txt") {
        "txt"
    } else {
        "srt"
    };
    if let Some(document) = &input.document {
        if input.source.is_some()
            || document.display_name != input.name
            || (matches!(document.original_format.as_str(), "srt" | "vtt") != (kind == "srt"))
        {
            return Err("material_invalid_document".into());
        }
        document.validate(&input.content, Some(input.segments.len()))?;
        document.validate_segment_text(&input.segments)?;
    }
    if input.operation_id.is_empty()
        || input.operation_id.len() > 200
        || (input.document.is_none() && !(name.ends_with(".srt") || name.ends_with(".txt")))
        || input.content.trim().is_empty()
        || input.content.len() > 32 * 1024 * 1024
        || (input.document.is_none() && kind == "srt" && !input.content.contains("-->"))
        || input.segments.is_empty()
        || !input
            .segments
            .iter()
            .any(|s| s.en_text.chars().any(|c| c.is_ascii_alphabetic()))
        || input.segments.iter().enumerate().any(|(i, s)| {
            s.index != i as i32
                || !readable_english_segment(&s.en_text)
                || (kind == "srt" && (s.start_time.is_none() || s.end_time.is_none()))
                || (kind == "txt" && (s.start_time.is_some() || s.end_time.is_some()))
        })
    {
        return Err("material_invalid_srt".into());
    }
    if let Some(source) = &input.source {
        source.validate()?;
        if source.provider != "youtube" {
            return Err("material_invalid_document".into());
        }
    }
    let request_hash = format!(
        "{:x}",
        Sha256::digest(
            if let Some(attachment) = attachment.filter(|entry| entry.source.provider == "local") {
                serde_json::to_vec(&(
                    &input.name,
                    &input.content,
                    &input.segments,
                    &input.document,
                    &input.normalized_kind,
                    &attachment.source.key,
                ))
            } else if input.document.is_some() {
                serde_json::to_vec(&(
                    &input.name,
                    &input.content,
                    &input.segments,
                    &input.document,
                    &input.normalized_kind,
                ))
            } else if input.source.is_none() {
                serde_json::to_vec(&(&input.name, &input.content, &input.segments))
            } else {
                serde_json::to_vec(&(&input.name, &input.content, &input.segments, &input.source))
            }
            .map_err(|e| e.to_string())?
        )
    );
    // Keep both historical receipt formats replayable.
    let tag_request = if !input.new_tag_names.is_empty() {
        Some(serde_json::to_vec(&(
            &request_hash,
            &input.tag_ids,
            &input.new_tag_names,
        )))
    } else if !input.tag_ids.is_empty() {
        Some(serde_json::to_vec(&(&request_hash, &input.tag_ids)))
    } else {
        None
    };
    let request_hash = match tag_request {
        Some(bytes) => format!("{:x}", Sha256::digest(bytes.map_err(|e| e.to_string())?)),
        None => request_hash,
    };
    let hash = format!("{:x}", Sha256::digest(input.content.as_bytes()))[..16].to_string();
    let tx = Transaction::new_unchecked(conn, TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    let receipt:Option<(String,i64,String,bool)>=tx.query_row("SELECT request_hash,file_id,outcome,readable FROM material_import_actions WHERE operation_id=?1",[&input.operation_id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?))).optional().map_err(|e|e.to_string())?;
    if let Some((previous, id, outcome, readable)) = receipt {
        if previous != request_hash {
            return Err("material_operation_conflict".into());
        }
        let still_present = tx
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM files WHERE id=?1 AND ((?5 IS NOT NULL AND document_identity=?5 AND media_identity IS ?3) OR (?5 IS NULL AND content_hash=?2 AND (?3 IS NULL OR media_identity IS ?3) AND content=?4 AND document_identity IS NULL)))",
                params![id, hash,source.map(|s|&s.key),input.content,input.document.as_ref().map(|s|&s.identity)],
                |r| r.get::<_, bool>(0),
            )
            .map_err(|e| e.to_string())?;
        if !still_present && legacy_document_duplicate(&tx, input)?.is_none_or(|v| v.0 != id) {
            return Err("material_source_removed".into());
        }
        if let Some(attachment) = attachment {
            attachment.install(&tx)?;
        }
        if let Some(original) = original {
            original.install(&tx)?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        return Ok(ImportResult {
            file_id: id,
            outcome,
            readable,
        });
    }
    let existing: Option<(i64, String, String)> = if let Some(document) = &input.document {
        // An extractor update may discover different text. An explicit new
        // import returns the original material, preserving saved offsets.
        tx.query_row(
            "SELECT id,language,type FROM files WHERE document_identity=?1 AND media_identity IS ?2 ORDER BY id LIMIT 1",
            params![document.identity, source.map(|s| &s.key)],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?
        .or(if attachment.is_none() { legacy_document_duplicate(&tx, input)? } else { None })
    } else {
        tx.query_row("SELECT id,language,type FROM files WHERE content_hash=?1 AND media_identity IS ?2 AND content=?3 AND document_identity IS NULL ORDER BY id LIMIT 1",
            params![hash,source.map(|s|&s.key),input.content],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?))).optional().map_err(|e|e.to_string())?
    };
    let existing = match existing {
        None if kind == "srt" && input.document.is_none() => {
            attach_exact_source(&tx, input, &hash)?.map(|id| (id, "en".into(), "srt".into()))
        }
        value => value,
    };
    let result = if let Some((id, language, kind)) = existing {
        if let Some(cover) = input.document.as_ref().and_then(|d| d.cover.as_ref()) {
            tx.execute(
                "UPDATE files SET document_source=json_set(document_source,'$.cover',?2)
                 WHERE id=?1 AND document_source IS NOT NULL AND json_extract(document_source,'$.cover') IS NULL",
                params![id,cover],
            ).map_err(|e| e.to_string())?;
        }
        ImportResult {
            file_id: id,
            outcome: "duplicate".into(),
            readable: language == "en" && matches!(kind.as_str(), "srt" | "txt"),
        }
    } else {
        tx.execute("INSERT INTO files(name,type,content,content_hash,imported_at,language,media_source,media_identity,document_source,document_identity) VALUES(?1,?2,?3,?4,?5,'en',?6,?7,?8,?9)",params![input.name,kind,input.content,hash,super::saved::now_ms(),source.map(|s|serde_json::to_string(s).unwrap()),source.map(|s|&s.key),input.document.as_ref().map(|s|serde_json::to_string(s).unwrap()),input.document.as_ref().map(|s|&s.identity)]).map_err(|e|e.to_string())?;
        let id = tx.last_insert_rowid();
        super::tags::replace_file_tags(&tx, id, &input.tag_ids, &input.new_tag_names)?;
        let mut statement=tx.prepare_cached("INSERT INTO segments(file_id,index_num,en_text,zh_text,start_time,end_time) VALUES(?1,?2,?3,?4,?5,?6)").map_err(|e|e.to_string())?;
        for segment in &input.segments {
            statement
                .execute(params![
                    id,
                    segment.index,
                    segment.en_text,
                    segment.zh_text,
                    segment.start_time,
                    segment.end_time
                ])
                .map_err(|e| e.to_string())?;
        }
        ImportResult {
            file_id: id,
            outcome: "created".into(),
            readable: true,
        }
    };
    tx.execute("INSERT INTO material_import_actions(operation_id,request_hash,file_id,outcome,readable) VALUES(?1,?2,?3,?4,?5)",params![input.operation_id,request_hash,result.file_id,result.outcome,result.readable]).map_err(|e|e.to_string())?;
    if let Some(attachment) = attachment {
        attachment.install(&tx)?;
    }
    if let Some(original) = original {
        original.install(&tx)?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(result)
}
#[tauri::command]
pub async fn import_reading_material(
    app: tauri::AppHandle,
    state: State<'_, DbState>,
    input: MaterialInput,
) -> Result<ImportResult, String> {
    let shared = state.conn.clone();
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(any(windows, all(target_os = "macos", not(feature = "apple-store"))))]
        let staged = super::youtube_import::take_attachment(&app, &input)?;
        let original = super::library_attachments::Original::staged(&app, &input)?;
        let conn = shared.lock().map_err(|e| e.to_string())?;
        #[cfg(any(windows, all(target_os = "macos", not(feature = "apple-store"))))]
        if let Some((_, attachment)) = staged {
            let result = import_material_with_attachment(&conn, &input, Some(&attachment))?;
            super::youtube_import::retain_staged_cover(&app, &conn, &input);
            return Ok(result);
        }
        let result = import_material_with_files(&conn, &input, None, original.as_ref())?;
        #[cfg(any(windows, all(target_os = "macos", not(feature = "apple-store"))))]
        super::youtube_import::retain_staged_cover(&app, &conn, &input);
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Deserialize)]
pub struct ReadingTranslationPatch {
    pub id: i64,
    pub en_text: String,
    pub zh_text: String,
}
#[derive(Serialize)]
pub struct ReadingTranslationUpdate {
    pub id: i64,
    pub zh_text: String,
}
pub fn fill_translations(
    conn: &Connection,
    file_id: i64,
    content_hash: &str,
    segments: &[ReadingTranslationPatch],
) -> Result<Vec<ReadingTranslationUpdate>, String> {
    if segments.len() > 16
        || segments.iter().any(|s| {
            s.en_text.len() > 128 * 1024
                || s.zh_text.len() > 128 * 1024
                || s.zh_text.trim().is_empty()
        })
    {
        return Err("material_invalid_translation".into());
    }
    let tx = Transaction::new_unchecked(conn, TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    // Translations are supplemental to the original subtitles. YouTube source
    // identity and cue timing remain unchanged, just as for local materials.
    let current: bool = tx
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM files WHERE id=?1 AND content_hash=?2 AND language='en')",
            params![file_id, content_hash],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    if !current {
        return Err("material_source_removed".into());
    }
    // Make automatic fill distinguishable from a personal edit in the same
    // transaction, including on a library reopened after LAN was enabled.
    let tracked:bool=tx.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE name='lan_material_values' AND type='table')",[],|r|r.get(0)).map_err(|e|e.to_string())?;
    if tracked {
        tx.execute(
            "INSERT INTO sync_runtime(key,value) VALUES('lan_auto_translation','1')",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    let mut updated = Vec::new();
    for segment in segments {
        let changed=tx.execute("UPDATE segments SET zh_text=?1 WHERE id=?2 AND file_id=?3 AND en_text=?4 AND (zh_text IS NULL OR trim(zh_text)='')",params![segment.zh_text,segment.id,file_id,segment.en_text]).map_err(|e|e.to_string())?;
        if changed == 1 {
            updated.push(ReadingTranslationUpdate {
                id: segment.id,
                zh_text: segment.zh_text.clone(),
            });
        } else {
            // A cancelled/lost response or another reader may already have
            // filled this exact English version. Confirm its current text
            // without changing any row or replacing a personal edit.
            let existing:Option<String>=tx.query_row("SELECT zh_text FROM segments WHERE id=?1 AND file_id=?2 AND en_text=?3 AND zh_text IS NOT NULL AND trim(zh_text)<>''",params![segment.id,file_id,segment.en_text],|r|r.get(0)).optional().map_err(|e|e.to_string())?;
            if let Some(text) = existing {
                updated.push(ReadingTranslationUpdate {
                    id: segment.id,
                    zh_text: text,
                });
            }
        }
    }
    if tracked {
        tx.execute(
            "DELETE FROM sync_runtime WHERE key='lan_auto_translation'",
            [],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(updated)
}
#[tauri::command]
pub async fn fill_reading_translations(
    state: State<'_, DbState>,
    file_id: i64,
    content_hash: String,
    segments: Vec<ReadingTranslationPatch>,
) -> Result<Vec<ReadingTranslationUpdate>, String> {
    let shared = state.conn.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let conn = shared.lock().map_err(|e| e.to_string())?;
        fill_translations(&conn, file_id, &content_hash, &segments)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn list_device_conflicts(state: State<DbState>) -> Result<serde_json::Value, String> {
    #[cfg(any(test, feature = "lan-sync", target_vendor = "apple"))]
    {
        let conn = state.conn.lock().map_err(|e| e.to_string())?;
        return serde_json::to_value(lexicue_lan_journal::conflicts(&conn)?)
            .map_err(|e| e.to_string());
    }
    #[allow(unreachable_code)]
    {
        let _ = state;
        Ok(serde_json::json!([]))
    }
}

#[tauri::command]
pub fn resolve_device_conflict(
    state: State<DbState>,
    entity: String,
    field: String,
    revisions: Vec<String>,
    selected: String,
) -> Result<(), String> {
    #[cfg(any(test, feature = "lan-sync", target_vendor = "apple"))]
    {
        let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
        return lexicue_lan_journal::resolve(
            &mut conn,
            &entity,
            &field,
            revisions,
            &selected,
            &crate::lan_sync::saved_delta::ReaderSaves,
        );
    }
    #[allow(unreachable_code)]
    {
        let _ = (state, entity, field, revisions, selected);
        Err("unavailable".into())
    }
}

#[derive(Serialize)]
pub struct ReadingPosition {
    pub segment: i64,
    pub revision: String,
}

pub fn write_position(
    conn: &Connection,
    file_id: i64,
    segment: i64,
    content_hash: &str,
    parent: Option<&str>,
    back: bool,
    legacy: bool,
) -> Result<Option<String>, String> {
    let revision = uuid::Uuid::new_v4().simple().to_string();
    let written=conn.execute("INSERT OR REPLACE INTO reader_positions(file_id,segment_id,content_hash,revision,parent,back)
        SELECT f.id,s.id,f.content_hash,?4,?5,?6 FROM files f JOIN segments s ON s.file_id=f.id
        WHERE f.id=?1 AND f.language='en' AND f.content_hash=?2 AND s.index_num=?3
        AND (?7=0 OR NOT EXISTS(SELECT 1 FROM reader_positions WHERE file_id=?1))",
        params![file_id,content_hash,segment,revision,parent,back,legacy]).map_err(|e|e.to_string())?;
    Ok((written == 1).then_some(revision))
}

#[tauri::command]
pub fn remember_reading_position(
    state: State<DbState>,
    file_id: i64,
    segment: i64,
    content_hash: String,
    parent: Option<String>,
    back: bool,
    legacy: bool,
) -> Result<Option<String>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    write_position(
        &conn,
        file_id,
        segment,
        &content_hash,
        parent.as_deref(),
        back,
        legacy,
    )
}
#[derive(Serialize)]
pub struct Material {
    pub position: Option<ReadingPosition>,
    pub id: i64,
    pub name: String,
    pub content_hash: String,
    pub imported_at: i64,
    pub segment_count: i64,
    pub character_count: i64,
    pub preview: String,
    pub tags: Vec<TagInfo>,
    pub source_kind: &'static str,
    pub original_format: String,
    pub source: Option<super::source_media::SourceSummary>,
    pub document: Option<super::document_source::DocumentSource>,
}
pub fn list(conn: &Connection, tag_ids: &[i64], untagged: bool) -> Result<Vec<Material>, String> {
    list_filtered(conn, tag_ids, untagged, None)
}

fn list_filtered(
    conn: &Connection,
    tag_ids: &[i64],
    untagged: bool,
    file_id: Option<i64>,
) -> Result<Vec<Material>, String> {
    let ids = serde_json::to_string(tag_ids).unwrap();
    // The open path uses the primary key before evaluating any segment aggregates.
    let filter = if file_id.is_some() { "AND f.id=?3" } else { "" };
    let sql = format!("SELECT f.id,f.name,f.content_hash,f.imported_at,(SELECT COUNT(*) FROM segments s WHERE s.file_id=f.id),COALESCE((SELECT en_text FROM segments s WHERE s.file_id=f.id ORDER BY index_num LIMIT 1),''), f.media_source,f.document_source,f.type,s.index_num,p.revision,COALESCE((SELECT SUM(length(s.en_text)) FROM segments s WHERE s.file_id=f.id),0) FROM files f
        LEFT JOIN reader_positions p ON p.file_id=f.id AND p.content_hash=f.content_hash
        LEFT JOIN segments s ON s.id=p.segment_id AND s.file_id=f.id
        WHERE f.language='en' AND f.type IN ('srt','txt') AND (?2=0 OR NOT EXISTS(SELECT 1 FROM file_tags ft WHERE ft.file_id=f.id))
        AND NOT EXISTS(SELECT 1 FROM json_each(?1) selected WHERE NOT EXISTS(SELECT 1 FROM file_tags ft WHERE ft.file_id=f.id AND ft.tag_id=selected.value))
        {filter} ORDER BY f.imported_at DESC,f.id DESC");
    let mut stmt = conn.prepare_cached(&sql).map_err(|e| e.to_string())?;
    let parameters: &[&dyn rusqlite::ToSql] = if let Some(id) = &file_id {
        &[&ids, &untagged, id]
    } else {
        &[&ids, &untagged]
    };
    let rows = stmt
        .query_map(parameters, |r| {
            let source: Option<super::source_media::SourceSummary> = r
                .get::<_, Option<String>>(6)?
                .and_then(|s| serde_json::from_str::<super::source_media::YoutubeSource>(&s).ok())
                .map(Into::into);
            let document: Option<super::document_source::DocumentSource> = r
                .get::<_, Option<String>>(7)?
                .and_then(|s| serde_json::from_str(&s).ok());
            let source_kind = if source
                .as_ref()
                .is_some_and(|source| source.provider == "youtube")
            {
                "youtube"
            } else {
                match document.as_ref().and_then(|d| d.origin.as_ref()) {
                    Some(super::document_source::ContentOrigin::Clipboard { .. }) => "clipboard",
                    Some(super::document_source::ContentOrigin::Webpage { .. }) => "webpage",
                    None => "file",
                }
            };
            let original_format = document
                .as_ref()
                .map(|d| d.original_format.clone())
                .unwrap_or(r.get::<_, String>(8)?);
            Ok(Material {
                position: match r.get::<_, Option<i64>>(9)? {
                    Some(segment) => Some(ReadingPosition {
                        segment,
                        revision: r.get(10)?,
                    }),
                    None => None,
                },
                id: r.get(0)?,
                name: r.get(1)?,
                content_hash: r.get(2)?,
                imported_at: r.get(3)?,
                segment_count: r.get(4)?,
                character_count: r.get(11)?,
                preview: r.get(5)?,
                tags: super::tags::file_tags(conn, r.get(0)?)?,
                source_kind,
                original_format,
                source,
                document,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn list_materials(
    state: State<'_, DbState>,
    tag_ids: Option<Vec<i64>>,
    untagged: Option<bool>,
) -> Result<Vec<Material>, String> {
    state
        .read("list_materials", move |conn| {
            list(
                conn,
                &tag_ids.unwrap_or_default(),
                untagged.unwrap_or(false),
            )
        })
        .await
}
pub(super) fn preview(
    conn: &Connection,
    id: i64,
    content_hash: &str,
    segment: i64,
) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT COALESCE(
            (SELECT en_text FROM segments WHERE file_id=f.id AND index_num=?3),
            (SELECT en_text FROM segments WHERE file_id=f.id ORDER BY index_num LIMIT 1))
         FROM files f WHERE f.id=?1 AND f.content_hash=?2 AND f.language='en' AND f.type IN ('srt','txt')",
        params![id, content_hash, segment],
        |r| r.get::<_, Option<String>>(0),
    ).optional().map(Option::flatten).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reading_material_preview(
    state: State<'_, DbState>,
    file_id: i64,
    content_hash: String,
    segment: i64,
) -> Result<Option<String>, String> {
    state
        .read("reading_material_preview", move |conn| {
            preview(conn, file_id, &content_hash, segment)
        })
        .await
}

#[derive(Serialize)]
pub struct ReadingMaterial {
    pub material: Material,
    pub segments: Vec<super::files::SegmentInfo>,
    pub tokens: Vec<ReaderToken>,
    pub media_refs: std::collections::HashMap<i64, super::source_media::MediaRef>,
}
struct ReadingRows {
    material: Material,
    segments: Vec<super::files::SegmentInfo>,
    source: Option<(super::source_media::YoutubeSource, Option<String>)>,
}

pub fn open(conn: &Connection, id: i64) -> Result<ReadingMaterial, String> {
    Ok(read_rows(conn, id)?.into_material())
}

fn read_rows(conn: &Connection, id: i64) -> Result<ReadingRows, String> {
    let material = list_filtered(conn, &[], false, Some(id))?
        .pop()
        .ok_or("material_legacy_or_missing")?;
    let mut stmt=conn.prepare("SELECT id,index_num,en_text,zh_text,start_time,end_time FROM segments WHERE file_id=?1 ORDER BY index_num").map_err(|e|e.to_string())?;
    let segments = stmt
        .query_map([id], |r| {
            Ok(super::files::SegmentInfo {
                id: r.get(0)?,
                index_num: r.get(1)?,
                en_text: r.get(2)?,
                zh_text: r.get(3)?,
                start_time: r.get(4)?,
                end_time: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| e.to_string())?;
    let source: Option<String> = conn
        .query_row("SELECT media_source FROM files WHERE id=?1", [id], |r| {
            r.get(0)
        })
        .map_err(|e| e.to_string())?;
    let source = source
        .and_then(|s| serde_json::from_str::<super::source_media::YoutubeSource>(&s).ok())
        .filter(|s| s.validate().is_ok());
    let source = source
        .map(|source| {
            let hash = super::source_media::bound_hash(conn, &source.key)?;
            Ok::<_, String>((source, hash))
        })
        .transpose()?;
    Ok(ReadingRows {
        material,
        segments,
        source,
    })
}

impl ReadingRows {
    fn into_material(self) -> ReadingMaterial {
        let Self {
            material,
            segments,
            source,
        } = self;
        let tokens = segments
            .iter()
            .flat_map(|segment| {
                super::reader::latin_spans(&segment.en_text)
                    .into_iter()
                    .map(|(surface, start, end)| ReaderToken {
                        segment_index: segment.index_num,
                        language: "en".into(),
                        lemma: surface.to_lowercase(),
                        surface,
                        start,
                        end,
                        legacy_position: None,
                        builtin_position: None,
                        word_id: None,
                        status: None,
                    })
            })
            .collect();
        let media_refs = segments
            .iter()
            .filter_map(|segment| {
                source
                    .as_ref()
                    .and_then(|(source, expected)| {
                        super::source_media::reference_for_segment(
                            source,
                            &segment.en_text,
                            segment.start_time.as_deref(),
                            segment.end_time.as_deref(),
                            expected.clone(),
                        )
                    })
                    .map(|r| (segment.id, r))
            })
            .collect();
        ReadingMaterial {
            media_refs,
            material,
            segments,
            tokens,
        }
    }
}
#[tauri::command]
pub async fn open_reading_material(
    state: State<'_, DbState>,
    file_id: i64,
) -> Result<ReadingMaterial, String> {
    let shared = state.conn.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let rows = {
            let conn = shared.lock().map_err(|e| e.to_string())?;
            read_rows(&conn, file_id)?
        };
        Ok(rows.into_material())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
pub struct Explanation {
    pub meaning: String,
    pub source: String,
    pub provider: String,
    pub more: Vec<String>,
}
#[cfg(test)]
fn explanation_source(provider: &str) -> &'static str {
    let name = provider.to_lowercase();
    if matches!(name.as_str(), "manual" | "personal") {
        "personal"
    } else if ["ecdict", "phrasedict", "collins", "dictionaryapi.dev"]
        .iter()
        .any(|prefix| name.starts_with(prefix))
    {
        "dictionary"
    } else if [
        "ollama", "gemma", "openai", "gpt", "qwen", "deepseek", "claude", "ai:",
    ]
    .iter()
    .any(|prefix| name.starts_with(prefix))
    {
        "ai"
    } else {
        "unknown"
    }
}
#[cfg(test)]
pub fn lookup(conn: &Connection, expression: &str) -> Result<Explanation, String> {
    let term = super::saved::normalize(expression);
    if term.is_empty() {
        return Err("ERR_DICTIONARY_NOT_FOUND".into());
    }
    if term.split_whitespace().count() == 1 {
        let entry = super::dictionary::lookup_offline_entry(conn, &term, "en")?
            .ok_or("ERR_DICTIONARY_NOT_FOUND")?;
        let meanings = entry
            .definitions
            .iter()
            .map(|d| {
                d.translation
                    .as_deref()
                    .filter(|v| !v.is_empty())
                    .unwrap_or(&d.definition)
                    .to_string()
            })
            .filter(|v| !v.trim().is_empty())
            .collect::<Vec<_>>();
        return Ok(Explanation {
            meaning: meanings
                .first()
                .cloned()
                .ok_or("ERR_DICTIONARY_NOT_FOUND")?,
            source: explanation_source(&entry.provider).into(),
            provider: entry.provider,
            more: meanings.into_iter().skip(1).collect(),
        });
    }
    let builtin: Option<String> = conn
        .query_row(
            "SELECT translation FROM builtin_phrase_dictionary WHERE text=?1",
            [&term],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    if let Some(meaning) = builtin.filter(|v| !v.trim().is_empty()) {
        return Ok(Explanation {
            meaning,
            source: "dictionary".into(),
            provider: "PhraseDict".into(),
            more: vec![],
        });
    }
    let cached:Option<(String,String)>=conn.query_row("SELECT translation,provider FROM phrase_dictionary_entries WHERE language='en' AND text=?1 AND trim(translation)!=''",[term],|r|Ok((r.get(0)?,r.get(1)?))).optional().map_err(|e|e.to_string())?;
    cached
        .map(|(meaning, provider)| Explanation {
            meaning,
            source: explanation_source(&provider).into(),
            provider,
            more: vec![],
        })
        .ok_or("ERR_DICTIONARY_NOT_FOUND".into())
}
#[tauri::command]
pub async fn lookup_reading_expression(
    state: State<'_, DbState>,
    expression: String,
) -> Result<Explanation, String> {
    let _ = state;
    tauri::async_runtime::spawn_blocking(move || {
        let result = super::dictionary_packs::query_configured(&expression, None);
        let entry = super::dictionary::legacy_pack_entry(&result, &expression)?;
        let mut meanings = entry.definitions.into_iter().map(|d| d.definition);
        Ok(Explanation {
            meaning: meanings.next().ok_or("ERR_DICTIONARY_NOT_FOUND")?,
            source: "dictionary".into(),
            provider: "Wiktionary".into(),
            more: meanings.collect(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn material_list_provenance_uses_stored_type_and_source_metadata_after_rename() {
        use super::super::document_source::ContentOrigin;
        let dir = tempfile::tempdir().unwrap();
        let conn = crate::db::init_db(&dir.path().join("provenance.db")).unwrap();
        let raw = import_material(&conn, &input("raw", "A real subtitle sentence.")).unwrap();
        conn.execute(
            "UPDATE files SET name='misleading.txt' WHERE id=?1",
            [raw.file_id],
        )
        .unwrap();
        let mut expected = vec![(raw.file_id, "file", "srt")];
        for format in ["pdf", "clipboard", "webpage"] {
            let mut data = super::super::document_source_tests::input(format, format);
            // A custom title is not an import type, even if it looks like an extension.
            data.name = format!("{format}-renamed.srt");
            let document = data.document.as_mut().unwrap();
            document.display_name = data.name.clone();
            if format != "pdf" {
                document.schema_version = 2;
                document.origin = Some(if format == "clipboard" {
                    ContentOrigin::Clipboard {
                        title: data.name.clone(),
                    }
                } else {
                    ContentOrigin::Webpage {
                        title: data.name.clone(),
                        submitted_url: "https://example.com/one".into(),
                        final_url: "https://example.com/one".into(),
                        fetched_at: 1793350000000,
                    }
                });
            }
            let imported = import_material(&conn, &data).unwrap();
            expected.push((
                imported.file_id,
                if format == "pdf" { "file" } else { format },
                format,
            ));
        }
        let mut data = input("youtube", "A real video subtitle sentence.");
        let track = super::super::youtube::SubtitleTrack {
            lang: "en".into(),
            language: "en".into(),
            is_auto: false,
            source: super::super::youtube::downloads::SubtitleSource::Manual,
            source_language: Some("en".into()),
        };
        data.source = super::super::source_media::source_from_subtitles(
            "abcdefghijk",
            &track,
            &data.content,
            &serde_json::json!({"title":"Video","duration":8}),
        );
        assert!(data.source.is_some());
        let video = import_material(&conn, &data).unwrap();
        expected.push((video.file_id, "youtube", "srt"));
        let before = super::super::export::backup_payload(&conn)
            .unwrap()
            .data
            .files;
        let rows = list(&conn, &[], false).unwrap();
        assert_eq!(rows.len(), expected.len());
        for (id, source, format) in expected {
            let row = rows.iter().find(|row| row.id == id).unwrap();
            assert_eq!(row.source_kind, source);
            assert_eq!(row.original_format, format);
            let wire = serde_json::to_value(row).unwrap();
            assert_eq!(wire["source_kind"], source);
            assert_eq!(wire["original_format"], format);
        }
        assert_eq!(
            super::super::export::backup_payload(&conn)
                .unwrap()
                .data
                .files,
            before
        );
    }
    #[test]
    fn english_material_keeps_numeric_utterances_and_their_timestamps() {
        let dir = tempfile::tempdir().unwrap();
        let c = crate::db::init_db(&dir.path().join("counting.db")).unwrap();
        for (operation, extension) in [("count-srt", "srt"), ("count-txt", "txt")] {
            let mut data = input(operation, "There are four colors.");
            data.name = format!("counting.{extension}");
            data.content = if extension == "srt" {
                "1\n00:04:43,280 --> 00:04:50,880\nThere are four colors. 1 2 3 4.\n".into()
            } else {
                "There are four colors. 1 2 3 4.".into()
            };
            if extension == "txt" {
                data.segments[0].start_time = None;
                data.segments[0].end_time = None;
            }
            data.segments.push(SegmentInput {
                index: 1,
                en_text: "1 2 3 4.".into(),
                zh_text: None,
                start_time: (extension == "srt").then(|| "00:04:43.280".into()),
                end_time: (extension == "srt").then(|| "00:04:50.880".into()),
            });
            let result = import_material(&c, &data).unwrap();
            let opened = open(&c, result.file_id).unwrap();
            assert_eq!(opened.segments[1].en_text, "1 2 3 4.");
            assert_eq!(opened.segments[1].start_time, data.segments[1].start_time);
            assert_eq!(opened.segments[1].end_time, data.segments[1].end_time);
            assert_eq!(import_material(&c, &data).unwrap().file_id, result.file_id);
        }
    }
    #[test]
    fn numeric_context_does_not_accept_empty_foreign_or_english_free_material() {
        let dir = tempfile::tempdir().unwrap();
        let c = crate::db::init_db(&dir.path().join("invalid-counting.db")).unwrap();
        assert_eq!(
            import_material(&c, &input("only-counts", "1 2 3 4.")).unwrap_err(),
            "material_invalid_srt"
        );
        for (index, text) in ["", " ", "...", "中文123", "Привет 123", "こんにちは123"]
            .iter()
            .enumerate()
        {
            let mut data = input(
                &format!("invalid-fragment-{index}"),
                "There are four colors.",
            );
            data.segments.push(SegmentInput {
                index: 1,
                en_text: (*text).into(),
                zh_text: None,
                start_time: Some("00:00:01.000".into()),
                end_time: Some("00:00:03.000".into()),
            });
            assert_eq!(
                import_material(&c, &data).unwrap_err(),
                "material_invalid_srt"
            );
        }
        assert_eq!(
            c.query_row("SELECT count(*) FROM files", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
    }
    #[test]
    fn text_material_roundtrips_original_sentences_translations_and_receipt() {
        let dir = tempfile::tempdir().unwrap();
        let c = crate::db::init_db(&dir.path().join("text.db")).unwrap();
        let mut data = input("text", "She bought a book.");
        data.name = "book.txt".into();
        data.content = "She bought a book. She read it.".into();
        data.segments[0].zh_text = Some("她买了一本书。".into());
        data.segments[0].start_time = None;
        data.segments[0].end_time = None;
        data.segments.push(SegmentInput {
            index: 1,
            en_text: "She read it.".into(),
            zh_text: Some("她读了它。".into()),
            start_time: None,
            end_time: None,
        });
        let result = import_material(&c, &data).unwrap();
        assert!(result.readable);
        let opened = open(&c, result.file_id).unwrap();
        assert_eq!(opened.segments.len(), 2);
        assert_eq!(opened.segments[1].zh_text.as_deref(), Some("她读了它。"));
        assert_eq!(import_material(&c, &data).unwrap().file_id, result.file_id);
        let original: String = c
            .query_row(
                "SELECT content FROM files WHERE id=?1",
                [result.file_id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(original, data.content);
        data.operation_id = "text-duplicate".into();
        assert_eq!(import_material(&c, &data).unwrap().outcome, "duplicate");
    }
    #[test]
    fn youtube_reading_translation_fills_only_missing_chinese_without_retargeting_source() {
        let dir = tempfile::tempdir().unwrap();
        let conn = crate::db::init_db(&dir.path().join("youtube-translation.db")).unwrap();
        let mut data = input("translate-youtube", "The blue notebook is on the table.");
        let track = super::super::youtube::SubtitleTrack {
            lang: "en".into(),
            language: "en".into(),
            is_auto: false,
            source: super::super::youtube::downloads::SubtitleSource::Manual,
            source_language: Some("en".into()),
        };
        data.source = super::super::source_media::source_from_subtitles(
            "abcdefghijk",
            &track,
            &data.content,
            &serde_json::json!({"title":"Translation regression","duration":8}),
        );
        assert!(data.source.is_some());
        let imported = import_material(&conn, &data).unwrap();
        let before = open(&conn, imported.file_id).unwrap();
        assert!(before.material.source.is_some());
        let patch = |en: &str, zh: &str| {
            vec![ReadingTranslationPatch {
                id: before.segments[0].id,
                en_text: en.into(),
                zh_text: zh.into(),
            }]
        };
        let original = &before.segments[0].en_text;
        let hash = &before.material.content_hash;
        assert_eq!(
            fill_translations(
                &conn,
                imported.file_id,
                "stale-hash",
                &patch(original, "错误")
            )
            .err()
            .as_deref(),
            Some("material_source_removed")
        );
        assert!(fill_translations(
            &conn,
            imported.file_id,
            hash,
            &patch("A changed sentence.", "错误")
        )
        .unwrap()
        .is_empty());
        let translated = "蓝色笔记本在桌子上。";
        let result =
            fill_translations(&conn, imported.file_id, hash, &patch(original, translated)).unwrap();
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].zh_text, translated);
        // A retry cannot overwrite an already stored translation.
        let retry =
            fill_translations(&conn, imported.file_id, hash, &patch(original, "不得覆盖")).unwrap();
        assert_eq!(retry[0].zh_text, translated);
        let mut expected = serde_json::to_value(&before).unwrap();
        expected["segments"][0]["zh_text"] = serde_json::json!(translated);
        assert_eq!(
            serde_json::to_value(open(&conn, imported.file_id).unwrap()).unwrap(),
            expected
        );
        assert_eq!(
            import_material(&conn, &data).unwrap().file_id,
            imported.file_id
        );
    }
    #[test]
    fn tagged_import_is_atomic_portable_and_does_not_retag_duplicates() {
        let dir = tempfile::tempdir().unwrap();
        let conn = crate::db::init_db(&dir.path().join("tags-before.db")).unwrap();
        let mut draft = input("tagged-original", "The air smelled of salt.");
        draft.tag_ids = vec![999_999];
        assert!(import_material(&conn, &draft).is_err());
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM files", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            0
        );
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM material_import_actions", [], |r| r
                .get::<_, i64>(0))
                .unwrap(),
            0
        );
        let first = super::super::tags::ensure_tag(&conn, "Coast").unwrap();
        let second = super::super::tags::ensure_tag(&conn, "Notes").unwrap();
        draft.tag_ids = vec![first];
        let imported = import_material(&conn, &draft).unwrap();
        assert_eq!(
            list(&conn, &[first], false).unwrap()[0].id,
            imported.file_id
        );
        assert_eq!(
            import_material(&conn, &draft).unwrap().file_id,
            imported.file_id
        );
        let mut changed_receipt = input("tagged-original", "The air smelled of salt.");
        changed_receipt.tag_ids = vec![second];
        assert!(import_material(&conn, &changed_receipt).is_err());
        changed_receipt.operation_id = "tagged-duplicate".into();
        assert_eq!(
            import_material(&conn, &changed_receipt).unwrap().outcome,
            "duplicate"
        );
        assert!(list(&conn, &[second], false).unwrap().is_empty());
        let backup = super::super::export::backup_payload(&conn).unwrap();
        let restored = crate::db::init_db(&dir.path().join("tags-after.db")).unwrap();
        super::super::export::restore_backup(&restored, &backup).unwrap();
        assert_eq!(
            open(&restored, imported.file_id).unwrap().segments[0].en_text,
            "The air smelled of salt."
        );
        assert_eq!(list(&restored, &[first], false).unwrap().len(), 1);
    }

    #[test]
    fn import_creates_new_tags_with_the_material_and_preserves_retries() {
        let dir = tempfile::tempdir().unwrap();
        let conn = crate::db::init_db(&dir.path().join("new-import-tags.db")).unwrap();
        let mut draft = input(
            "new-tag-import",
            "The afternoon train stopped at the station.",
        );
        draft.new_tag_names = vec!["Travel".into(), " ".into()];
        assert!(import_material(&conn, &draft).is_err());
        let count = |table| {
            conn.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
                row.get::<_, i64>(0)
            })
            .unwrap()
        };
        assert_eq!(count("tags"), 0);
        assert_eq!(count("files"), 0);

        draft.new_tag_names.pop();
        let created = import_material(&conn, &draft).unwrap();
        assert_eq!(created.outcome, "created");
        assert_eq!(
            open(&conn, created.file_id).unwrap().material.tags[0].name,
            "Travel"
        );
        assert_eq!(
            import_material(&conn, &draft).unwrap().file_id,
            created.file_id
        );

        draft.new_tag_names = vec!["Unused".into()];
        assert_eq!(
            import_material(&conn, &draft).unwrap_err(),
            "material_operation_conflict"
        );
        draft.operation_id = "duplicate-with-new-tag".into();
        assert_eq!(import_material(&conn, &draft).unwrap().outcome, "duplicate");
        assert_eq!(count("tags"), 1);

        let mut second = input("known-tag", "The ferry reached the port at noon.");
        second.new_tag_names = vec![" travel ".into()];
        let second = import_material(&conn, &second).unwrap();
        assert_eq!(
            open(&conn, second.file_id).unwrap().material.tags[0].name,
            "Travel"
        );
        assert_eq!(count("tags"), 1);
    }

    fn input(op: &str, text: &str) -> MaterialInput {
        MaterialInput {
            tag_ids: Vec::new(),
            new_tag_names: Vec::new(),
            document: None,
            normalized_kind: None,
            source: None,
            operation_id: op.into(),
            name: "flight.srt".into(),
            content: format!("1\n00:00:01,000 --> 00:00:03,000\n{text}\n"),
            segments: vec![SegmentInput {
                index: 0,
                en_text: text.into(),
                zh_text: None,
                start_time: Some("00:00:01.000".into()),
                end_time: Some("00:00:03.000".into()),
            }],
        }
    }
    #[test]
    fn material_import_retry_duplicate_and_save_are_independent_of_legacy_learning() {
        let dir = tempfile::tempdir().unwrap();
        let c = crate::db::init_db(&dir.path().join("test.db")).unwrap();
        let first = import_material(&c, &input("a", "We take off at noon.")).unwrap();
        let retry = import_material(&c, &input("a", "We take off at noon.")).unwrap();
        assert_eq!(first.file_id, retry.file_id);
        assert_eq!(
            import_material(&c, &input("b", "We take off at noon."))
                .unwrap()
                .outcome,
            "duplicate"
        );
        let opened = open(&c, first.file_id).unwrap();
        assert!(!opened.tokens.is_empty());
        assert_eq!(opened.segments.len(), 1);
        let saved = super::super::saved::mutate(
            &c,
            "save",
            &super::super::saved::Mutation::Save {
                input: super::super::saved::SaveInput {
                    segment_id: opened.segments[0].id,
                    expression: "take off".into(),
                    start_offset: 3,
                    end_offset: 11,
                    explanation: None,
                    explanation_source: "unknown".into(),
                    dictionary_snapshot: None,
                    dictionary_reference: None,
                },
            },
        )
        .unwrap();
        c.execute("DELETE FROM files WHERE id=?1", [first.file_id])
            .unwrap();
        assert!(super::super::saved::get(&c, &saved.record.record_id)
            .unwrap()
            .is_some());
        assert!(import_material(&c, &input("a", "We take off at noon.")).is_err());
        for table in ["words", "phrases", "reviews", "phrase_reviews"] {
            assert_eq!(
                c.query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |r| r
                    .get::<_, i64>(0))
                    .unwrap(),
                0
            );
        }
    }
    #[test]
    fn failed_file_rolls_back_and_other_successes_stay_and_no_phrase_is_fabricated() {
        let dir = tempfile::tempdir().unwrap();
        let c = crate::db::init_db(&dir.path().join("test.db")).unwrap();
        import_material(&c, &input("good", "A good day.")).unwrap();
        c.execute_batch("CREATE TRIGGER fail_sentence BEFORE INSERT ON segments BEGIN SELECT RAISE(ABORT,'write failure'); END;").unwrap();
        assert!(import_material(&c, &input("bad", "Another day.")).is_err());
        assert_eq!(list(&c, &[], false).unwrap().len(), 1);
        c.execute(
            "INSERT INTO builtin_dictionary_entries(lemma,translation) VALUES('take','拿')",
            [],
        )
        .unwrap();
        assert_eq!(lookup(&c, "take").unwrap().meaning, "拿");
        assert!(lookup(&c, "take off").is_err());
        c.execute(
            "INSERT INTO builtin_phrase_dictionary(text,translation) VALUES('take off','起飞')",
            [],
        )
        .unwrap();
        assert_eq!(lookup(&c, "TAKE OFF").unwrap().meaning, "起飞");
    }
}

#[cfg(test)]
mod acceptance {
    use super::*;
    #[test]
    fn fresh_english_dictionaries_cover_the_fixed_useful_meaning_set() {
        let dir = tempfile::tempdir().unwrap();
        let c = crate::db::init_db(&dir.path().join("dictionary.db")).unwrap();
        super::super::dictionary::initialize_builtin_dictionary(&c).unwrap();
        super::super::dictionary::initialize_builtin_phrase_dictionary(&c).unwrap();
        let words = [
            ("apple", "苹"),
            ("book", "书"),
            ("water", "水"),
            ("food", "食"),
            ("house", "房"),
            ("school", "学"),
            ("friend", "友"),
            ("family", "家"),
            ("work", "工"),
            ("time", "时"),
            ("day", "天"),
            ("night", "夜"),
            ("morning", "早"),
            ("people", "人"),
            ("world", "世"),
            ("love", "爱"),
            ("happy", "快"),
            ("sad", "悲"),
            ("good", "好"),
            ("bad", "坏"),
            ("big", "大"),
            ("small", "小"),
            ("new", "新"),
            ("old", "老"),
            ("hot", "热"),
            ("cold", "冷"),
            ("fast", "快"),
            ("slow", "慢"),
            ("come", "来"),
            ("go", "去"),
            ("read", "读"),
            ("write", "写"),
            ("speak", "说"),
            ("listen", "听"),
            ("learn", "学"),
            ("understand", "懂"),
            ("remember", "记"),
            ("forget", "忘"),
            ("start", "始"),
            ("stop", "停"),
            ("open", "开"),
            ("close", "关"),
            ("help", "助"),
            ("need", "需"),
            ("want", "想"),
            ("think", "思"),
            ("know", "知"),
            ("see", "看"),
            ("hear", "听"),
            ("curiosity", "好奇"),
        ];
        let phrases = [
            ("take off", "起飞"),
            ("give up", "放弃"),
            ("turn on", "打开"),
            ("turn off", "关闭"),
            ("put on", "穿"),
            ("put off", "推迟"),
            ("pick up", "捡"),
            ("get up", "起床"),
            ("sit down", "坐"),
            ("come in", "进"),
            ("go out", "出去"),
            ("look for", "寻找"),
            ("look after", "照顾"),
            ("find out", "发现"),
            ("carry on", "继续"),
            ("come back", "回来"),
            ("go on", "继续"),
            ("wake up", "醒"),
            ("make sense", "道理"),
            ("in fact", "事实上"),
        ];
        let check = |set: &[(&str, &str)]| {
            set.iter()
                .filter(|(term, expected)| {
                    lookup(&c, term)
                        .map(|r| r.meaning.contains(expected))
                        .unwrap_or(false)
                })
                .count()
        };
        let word_count = check(&words);
        let phrase_count = check(&phrases);
        println!("Fixed dictionary usefulness: {word_count}/50 words, {phrase_count}/20 phrases (expected Chinese meaning fragments)");
        assert!(word_count >= 45);
        assert!(phrase_count >= 16);
        assert!(lookup(&c, "an invented unheard phrase xyzzy").is_err());
    }
    #[test]
    fn duplicate_transactions_and_restart_preserve_receipts_and_backup() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("import.db");
        let c = crate::db::init_db(&path).unwrap();
        let make = |op: &str| MaterialInput {
            tag_ids: Vec::new(),
            new_tag_names: Vec::new(),
            document: None,
            normalized_kind: None,
            source: None,
            operation_id: op.into(),
            name: "day.srt".into(),
            content: "1\n00:00:01,000 --> 00:00:03,000\nA good day.\n".into(),
            segments: vec![SegmentInput {
                index: 0,
                en_text: "A good day.".into(),
                zh_text: None,
                start_time: Some("00:00:01.000".into()),
                end_time: Some("00:00:03.000".into()),
            }],
        };
        // Synchronize reopening the database, not only the imports: setup
        // replaces sync triggers and must remain atomic across connections.
        // Repeat with the same operation IDs to exercise receipt retries too.
        for _ in 0..32 {
            let start = std::sync::Arc::new(std::sync::Barrier::new(2));
            let a = path.clone();
            let b = path.clone();
            let first = make("a");
            let second = make("b");
            let first_start = start.clone();
            let one = std::thread::spawn(move || {
                first_start.wait();
                let c = crate::db::init_db(&a).unwrap();
                import_material(&c, &first).unwrap()
            });
            let two = std::thread::spawn(move || {
                start.wait();
                let c = crate::db::init_db(&b).unwrap();
                import_material(&c, &second).unwrap()
            });
            let one = one.join();
            let two = two.join();
            assert_eq!(one.unwrap().file_id, two.unwrap().file_id);
        }
        drop(c);
        let c = crate::db::init_db(&path).unwrap();
        assert_eq!(list(&c, &[], false).unwrap().len(), 1);
        let (file_id, sync_id): (i64, String) = c
            .query_row(
                "SELECT local_id,sync_id FROM sync_entity_state WHERE table_name='files'",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        // Imports racing setup must still get their file identity and compact
        // library event; an unprotected DROP/CREATE window can lose these.
        let snapshots: i64 = c
            .query_row(
                "SELECT COUNT(*) FROM sync_changes WHERE table_name='library_item' AND sync_id=?1 AND uploaded_at IS NULL",
                [&sync_id],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(snapshots, 1);
        assert!(import_material(&c, &make("a")).is_ok());
        let backup = super::super::export::backup_payload(&c).unwrap();
        assert_eq!(backup.data.material_import_actions.len(), 2);
        let target = crate::db::init_db(&dir.path().join("restored.db")).unwrap();
        super::super::export::restore_backup(&target, &backup).unwrap();
        assert_eq!(
            import_material(&target, &make("a")).unwrap().file_id,
            file_id
        );
    }
}

#[cfg(test)]
mod source_tests {
    #[test]
    fn labels_cached_explanations_without_guessing_unknown_providers_are_ai() {
        for (provider, expected) in [
            ("ECDICT", "dictionary"),
            ("PhraseDict", "dictionary"),
            ("dictionaryapi.dev", "dictionary"),
            ("manual", "personal"),
            ("openai", "ai"),
            ("gemma3:4b", "ai"),
            ("unidentified-import", "unknown"),
        ] {
            assert_eq!(super::explanation_source(provider), expected);
        }
    }
}
