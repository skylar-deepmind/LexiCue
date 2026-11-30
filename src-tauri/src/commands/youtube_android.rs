//! Android obtains public captions in the bundled downloader. Material writes
//! stay in the shared import path after the user confirms the preview.
use super::{
    source_media::YoutubeSource,
    webpage::{registered_import, ImportDownload, WebpageState},
    youtube::video_id,
};
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::{
    ipc::Channel,
    plugin::{Builder, PluginHandle, TauriPlugin},
    Manager, Runtime, State, Wry,
};

#[path = "youtube_import/json3.rs"]
mod json3;

pub fn plugin<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("youtube-captions")
        .setup(|app, api| {
            app.manage(api.register_android_plugin("com.lexicue.app", "YoutubeCaptionPlugin")?);
            Ok(())
        })
        .build()
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Download {
    Error {
        error: String,
    },
    Captions {
        title: String,
        duration_ms: i64,
        language: String,
        kind: String,
        format: String,
        content: String,
    },
}

#[derive(Serialize)]
pub struct CaptionImport {
    content: String,
    source: YoutubeSource,
}

// Keep the mobile IPC receiver alive after cancellation so the plugin can
// finish its current socket read. Cancel prevents further caption requests.
async fn download(handle: PluginHandle<Wry>, job: String, id: String) -> Result<Download, String> {
    let (_keep_open, mut cancelled) = tokio::sync::oneshot::channel::<()>();
    tauri::async_runtime::spawn(async move {
        let request = handle
            .run_mobile_plugin_async("fetch", serde_json::json!({ "job": job, "videoId": id }));
        tokio::pin!(request);
        tokio::select! {
            biased;
            result = &mut request => result,
            _ = &mut cancelled => {
                let _ = handle.run_mobile_plugin_async::<serde_json::Value>(
                    "cancel", serde_json::json!({ "job": job }),
                ).await;
                request.await
            }
        }
    })
    .await
    .map_err(|_| "material_download_failed")?
    .map_err(|_| "material_download_failed".into())
}

#[tauri::command]
pub async fn fetch_import_youtube(
    handle: State<'_, PluginHandle<Wry>>,
    state: State<'_, WebpageState>,
    job: String,
    url: String,
    on_progress: Channel<ImportDownload>,
) -> Result<CaptionImport, String> {
    let id = video_id(&url).ok_or("material_web_invalid")?;
    let result = registered_import(&state, job.clone(), &url, Duration::from_secs(75), async {
        let result = download(handle.inner().clone(), job, id.clone()).await?;
        let (title, duration_ms, language, kind, format, content) = match result {
            Download::Error { error } => return Err(error),
            Download::Captions {
                title,
                duration_ms,
                language,
                kind,
                format,
                content,
            } => (title, duration_ms, language, kind, format, content),
        };
        let content = match format.as_str() {
            "srt" if kind == "manual" => content,
            "json3" => json3::to_srt(&content, duration_ms).ok_or("material_download_failed")?,
            _ => return Err("material_download_failed".into()),
        };
        let source = YoutubeSource::from_imported_captions(
            &id,
            title,
            duration_ms,
            &language,
            &content,
            &kind,
            None,
        )
        .map_err(|_| "material_download_failed")?;
        let _ = on_progress.send(ImportDownload::Captions);
        Ok(CaptionImport { content, source })
    })
    .await;
    result.map_err(|error| match error.as_str() {
        "material_web_timeout" => "material_youtube_timeout".into(),
        _ => error,
    })
}
