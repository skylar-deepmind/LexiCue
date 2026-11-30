use super::*;
use std::{
    os::unix::fs::PermissionsExt,
    sync::atomic::{AtomicUsize, Ordering},
};

const VIDEO: &str = "abcdefghijk";

struct Fixture {
    workspace: tempfile::TempDir,
    stage: PathBuf,
    tools: Tools,
}

impl Fixture {
    fn new(scenario: &str) -> Self {
        Self::with_audio_endpoint(scenario, "")
    }

    fn with_audio_endpoint(scenario: &str, endpoint: &str) -> Self {
        let workspace = tempfile::tempdir().unwrap();
        let script = workspace.path().join("downloader");
        let stage = workspace.path().join("stage");
        let template = r#"#!/bin/sh
root="$(dirname "$0")"
record() { printf '%s\n' "$1" >> "$root/requests"; }
case " $* " in
  *' --dump-single-json '*)
    record metadata
    tracks='"subtitles":{"en":[{"ext":"vtt"}]},"automatic_captions":{"en-orig":[{"ext":"vtt"}]}'
    [ SCENARIO = without_ffmpeg ] && tracks='"subtitles":{"en":[{"ext":"srt"}]}'
    [ SCENARIO = no_subtitles ] && tracks='"subtitles":{}'
    case SCENARIO in
      json3_*) tracks='"automatic_captions":{"en-orig":[{"ext":"vtt"},{"ext":"json3"}]}';;
      mixed_formats) tracks='"subtitles":{"en":[{"ext":"vtt"}]},"automatic_captions":{"en-orig":[{"ext":"json3"}]}';;
    esac
    if [ SCENARIO = timeout ] && [ "$(grep -c '^metadata$' "$root/requests")" -eq 1 ]; then
      echo 'ERROR: Read operation timed out' >&2
      exit 1
    fi
    if [ SCENARIO = large_metadata ]; then
      printf '{"id":"abcdefghijk","duration":2,"title":"Harbor","subtitles":{"en":[{"ext":"vtt"}]},"automatic_captions":{"en-orig":[{"ext":"vtt"}],"fr":[{"data":"'
      head -c 9000000 /dev/zero | tr '\000' x
      printf '"}]}}\n'
    else
      printf '{"id":"abcdefghijk","duration":2,"extractor":"generic","extractor_key":"Generic","language":"en","title":"Harbor","webpage_url":"https://example.org/private","formats":[{"ext":"m4a","vcodec":"none","acodec":"mp4a.40.2","language":"en","format_id":"140","url":"AUDIO_ENDPOINT","abr":90}],%s}\n' "$tracks"
    fi
    ;;
  *' --write-subs '*|*' --write-auto-subs '*)
    case " $* " in
      *' --write-subs '*) track=en ;;
      *) track=en-orig ;;
    esac
    case " $* " in
      *' --sub-format json3 '*)
        record "caption-$track-json3"
        if [ SCENARIO = json3_rate_limit ]; then
          echo 'ERROR: HTTP Error 429: Too Many Requests' >&2
          exit 1
        fi
        if [ SCENARIO = json3_invalid ]; then
          printf '{"events":[{"segs":[{"utf8":"Missing timing"}]}]}' > "captions.$track.json3"
        else
          cat > "captions.$track.json3" <<'JSON'
{"events":[
  {"tStartMs":0,"dDurationMs":2000,"id":1},
  {"tStartMs":100,"dDurationMs":1500,"segs":[{"utf8":"Wait."}]},
  {"tStartMs":690,"aAppend":1,"segs":[{"utf8":"\n"}]},
  {"tStartMs":700,"dDurationMs":1300,"segs":[{"utf8":"Wait."}]},
  {"tStartMs":1250,"dDurationMs":2000,"segs":[{"utf8":"We saw"},{"utf8":" the harbor.","tOffsetMs":340}]}
]}
JSON
        fi
        exit 0
        ;;
    esac
    record "caption-$track"
    if [ SCENARIO = rate_limit ]; then
      # Even a warning printed before exit must stop the whole request.
      echo 'WARNING: https://example.org?Signature=private HTTP Error 429: Too Many Requests' >&2
      sleep 5
      exit 1
    fi
    if [ SCENARIO = fallback ] && [ "$track" = en ]; then
      printf 'invalid SRT\n' > "captions.$track.srt"
      exit 0
    fi
    if [ "$track" = en-orig ]; then
      printf '1\n00:00:00,000 --> 00:00:01,500\n\nWe saw the harbor.\n\n2\n00:00:01,500 --> 00:00:02,000\n\n' > "captions.$track.srt"
    else
      printf '1\n00:00:00,000 --> 00:00:01,500\nWe saw the harbor.\n' > "captions.$track.srt"
    fi
    ;;
  *' --extract-audio '*)
    record audio
    if [ SCENARIO = real_http ]; then
      exec /opt/homebrew/bin/yt-dlp "$@"
    fi
    if [ SCENARIO = cancel ]; then
      touch original.m4a.part
      printf 'lexicue-audio:200:400\n'
      sleep 10
      exit 1
    fi
    printf 'lexicue-audio:200:400\n'
    count="$(grep -c '^audio$' "$root/requests")"
    if [ SCENARIO = audio_fails ] || { [ SCENARIO = audio_recovers ] && [ "$count" -eq 1 ]; }; then
      touch original.m4a.part
      echo 'ERROR: unable to download video data: HTTP Error 503: Service Unavailable' >&2
      exit 1
    fi
    test ! -e original.m4a.part || exit 1
    cp "$root/fixture.m4a" original.m4a
    ;;
  *' -show_entries '*)
    record probe
    duration=2
    [ SCENARIO = audio_invalid ] && duration=20
    printf '{"streams":[{"codec_name":"aac","codec_type":"audio"}],"format":{"start_time":"0.0","duration":"%s"}}\n' "$duration"
    ;;
  *) exit 1 ;;
esac
"#;
        std::fs::write(
            &script,
            template
                .replace("SCENARIO", scenario)
                .replace("AUDIO_ENDPOINT", endpoint),
        )
        .unwrap();
        std::fs::set_permissions(&script, std::fs::Permissions::from_mode(0o700)).unwrap();
        std::fs::write(
            workspace.path().join("fixture.m4a"),
            include_bytes!("../test_data/local-import-aac.mp4"),
        )
        .unwrap();
        Self {
            workspace,
            stage,
            tools: Tools::fixture(script.clone(), Ok(script)),
        }
    }

    fn requests(&self) -> Vec<String> {
        std::fs::read_to_string(self.workspace.path().join("requests"))
            .unwrap_or_default()
            .lines()
            .map(str::to_owned)
            .collect()
    }

    fn no_temporary_files(&self) {
        assert!(!self.workspace.path().read_dir().unwrap().any(|entry| {
            entry
                .unwrap()
                .file_name()
                .to_string_lossy()
                .starts_with(".part-youtube-")
        }));
    }

    async fn fetch(
        &self,
        limit: Duration,
        progress: impl Fn(ImportDownload),
        cover: impl std::future::Future<Output = Result<String, Failure>>,
    ) -> Result<CaptionImport, Failure> {
        let trace = Trace::new(Instant::now() + limit);
        fetch(VIDEO, &self.stage, &trace, &self.tools, progress, cover).await
    }
}

#[tokio::test]
async fn direct_subrip_keeps_captions_available_when_ffmpeg_cannot_start() {
    let mut fixture = Fixture::new("without_ffmpeg");
    fixture.tools.ffmpeg = Err(Failure::Timeout);
    let result = fixture
        .fetch(Duration::from_secs(10), |_| {}, async {
            Ok("cover".into())
        })
        .await
        .unwrap();
    assert_eq!(result.source.subtitle_kind, "manual");
    assert_eq!(result.source.cues[0].text, "We saw the harbor.");
    assert!(result.source.audio.is_none());
    assert_eq!(fixture.requests(), ["metadata", "caption-en"]);
}

#[tokio::test]
async fn ffmpeg_prompt_only_when_no_direct_alternative_can_be_used() {
    let mut fixture = Fixture::new("mixed_formats");
    fixture.tools.ffmpeg = Err(Failure::Timeout);
    let result = fixture
        .fetch(Duration::from_secs(10), |_| {}, async {
            Ok("cover".into())
        })
        .await
        .unwrap();
    assert_eq!(result.source.subtitle_kind, "original");
    assert_eq!(fixture.requests(), ["metadata", "caption-en-orig-json3"]);

    let mut fixture = Fixture::new("vtt_only");
    fixture.tools.ffmpeg = Err(Failure::Timeout);
    let result = fixture
        .fetch(Duration::from_secs(10), |_| {}, async {
            panic!("cover should not be requested")
        })
        .await;
    assert_eq!(
        result.err().unwrap().code(),
        "material_youtube_ffmpeg_required"
    );
    assert_eq!(fixture.requests(), ["metadata"]);
}

#[tokio::test]
async fn original_json3_imports_spoken_cues_without_replaying_the_rollup() {
    let fixture = Fixture::new("json3_valid");
    let imported = fixture
        .fetch(Duration::from_secs(10), |_| {}, async {
            Ok("cover".into())
        })
        .await
        .unwrap();
    assert_eq!(imported.source.subtitle_kind, "original");
    let cues: Vec<_> = imported
        .source
        .cues
        .iter()
        .map(|cue| (cue.start_ms, cue.end_ms, cue.text.as_str()))
        .collect();
    assert_eq!(
        cues,
        [
            (100, 700, "Wait."),
            (700, 1250, "Wait."),
            (1250, 2000, "We saw the harbor."),
        ]
    );
    assert_eq!(
        fixture.requests(),
        ["metadata", "caption-en-orig-json3", "audio", "probe"]
    );
    fixture.no_temporary_files();
}

#[tokio::test]
async fn original_json3_falls_back_for_invalid_content_but_respects_rate_limits() {
    let fixture = Fixture::new("json3_invalid");
    let imported = fixture
        .fetch(Duration::from_secs(10), |_| {}, async {
            Ok("cover".into())
        })
        .await
        .unwrap();
    assert_eq!(imported.source.cues[0].text, "We saw the harbor.");
    assert_eq!(
        fixture.requests(),
        [
            "metadata",
            "caption-en-orig-json3",
            "caption-en-orig",
            "audio",
            "probe"
        ]
    );
    fixture.no_temporary_files();

    let fixture = Fixture::new("json3_rate_limit");
    let result = fixture
        .fetch(Duration::from_secs(10), |_| {}, async {
            Ok("cover".into())
        })
        .await;
    assert!(matches!(result, Err(Failure::RateLimited)));
    assert_eq!(fixture.requests(), ["metadata", "caption-en-orig-json3"]);
    fixture.no_temporary_files();
}

#[tokio::test]
async fn large_translation_catalog_keeps_english_and_allows_import() {
    let fixture = Fixture::new("large_metadata");
    let metadata = load_metadata(&fixture.tools, fixture.workspace.path(), VIDEO)
        .await
        .unwrap();
    assert_eq!(
        metadata["automatic_captions"],
        serde_json::json!({"en-orig": [{"ext":"vtt"}]})
    );
    let imported = fixture
        .fetch(Duration::from_secs(10), |_| {}, async {
            Ok("cover".into())
        })
        .await
        .unwrap();
    assert!(imported.content.contains("We saw the harbor."));
    assert_eq!(fixture.requests(), ["metadata", "metadata", "caption-en"]);
    fixture.no_temporary_files();
}

#[tokio::test]
async fn retries_audio_503_without_redownloading_captions_or_cover() {
    let fixture = Fixture::new("audio_recovers");
    let covers = AtomicUsize::new(0);
    let updates = AtomicUsize::new(0);
    let result = fixture
        .fetch(
            Duration::from_secs(10),
            |progress| {
                if matches!(
                    progress,
                    ImportDownload::Audio {
                        received: 200,
                        total: Some(400)
                    }
                ) {
                    updates.fetch_add(1, Ordering::Relaxed);
                }
            },
            async {
                covers.fetch_add(1, Ordering::Relaxed);
                Ok("cover".to_owned())
            },
        )
        .await
        .unwrap();
    assert_eq!(
        fixture.requests(),
        ["metadata", "caption-en", "audio", "audio", "probe"]
    );
    assert_eq!(covers.load(Ordering::Relaxed), 1);
    assert_eq!(updates.load(Ordering::Relaxed), 2);
    assert!(result.source.audio.is_some());
    assert_eq!(result.source.subtitle_kind, "manual");
    assert_eq!(result.cover.as_deref(), Some("cover"));
    assert!(!result.audio_unavailable);
    assert!(fixture.stage.join("audio.json").is_file());
    assert!(fixture.stage.join("original.m4a").is_file());
    assert_eq!(fixture.stage.read_dir().unwrap().count(), 2);
    fixture.no_temporary_files();
}

#[tokio::test]
async fn retries_timeout_and_uses_original_english_if_manual_is_invalid() {
    for (scenario, expected, kind) in [
        (
            "timeout",
            vec!["metadata", "metadata", "caption-en", "audio", "probe"],
            "manual",
        ),
        (
            "fallback",
            vec![
                "metadata",
                "caption-en",
                "caption-en-orig",
                "audio",
                "probe",
            ],
            "original",
        ),
    ] {
        let fixture = Fixture::new(scenario);
        let result = fixture
            .fetch(Duration::from_secs(10), |_| {}, async {
                Err(Failure::CoverMissing)
            })
            .await
            .unwrap();
        assert_eq!(fixture.requests(), expected);
        assert_eq!(result.source.subtitle_kind, kind);
        assert_eq!(result.source.cues.len(), 1);
        assert_eq!(result.source.cues[0].text, "We saw the harbor.");
        assert!(!result.content.contains("00:01,500\n\nWe"));
        assert!(result.source.audio.is_some());
        assert!(result.cover.is_none());
        fixture.no_temporary_files();
    }
}

#[tokio::test]
async fn absent_subtitles_and_a_429_do_not_request_optional_media() {
    for (scenario, expected, reason) in [
        ("no_subtitles", vec!["metadata"], Failure::NoSubtitles),
        (
            "rate_limit",
            vec!["metadata", "caption-en"],
            Failure::RateLimited,
        ),
    ] {
        let fixture = Fixture::new(scenario);
        let result = tokio::time::timeout(
            Duration::from_secs(3),
            fixture.fetch(Duration::from_secs(10), |_| {}, async {
                panic!("cover must not be requested");
            }),
        )
        .await
        .unwrap();
        assert_eq!(result.err(), Some(reason));
        assert_eq!(fixture.requests(), expected);
        assert!(!fixture.stage.exists());
        fixture.no_temporary_files();
    }
}

#[tokio::test]
async fn captions_survive_audio_failure_bad_timeline_and_optional_stage_rate_limit() {
    for (scenario, expected, cover) in [
        (
            "audio_fails",
            vec!["metadata", "caption-en", "audio", "audio", "audio"],
            Ok("cover".to_owned()),
        ),
        (
            "audio_invalid",
            vec!["metadata", "caption-en", "audio", "probe"],
            Ok("cover".to_owned()),
        ),
        (
            "audio_recovers",
            vec!["metadata", "caption-en"],
            Err(Failure::RateLimited),
        ),
    ] {
        let fixture = Fixture::new(scenario);
        let result = fixture
            .fetch(Duration::from_secs(10), |_| {}, async { cover })
            .await
            .unwrap();
        assert_eq!(fixture.requests(), expected);
        assert_eq!(result.source.cues.len(), 1);
        assert!(result.source.audio.is_none());
        assert!(result.audio_unavailable);
        assert!(!fixture.stage.exists());
        fixture.no_temporary_files();
    }
}

#[tokio::test]
async fn cancelling_active_audio_removes_partial_files_and_stops_attempts() {
    let fixture = Fixture::new("cancel");
    let state = WebpageState::default();
    let job = "controlled-cancel".to_owned();
    let started = tokio::sync::Notify::new();
    let cancel = async {
        started.notified().await;
        state.request_cancel(job.clone()).unwrap();
    };
    let import = registered_import(
        &state,
        job.clone(),
        "https://youtu.be/abcdefghijk",
        Duration::from_secs(6),
        async {
            fixture
                .fetch(
                    Duration::from_secs(30),
                    |progress| {
                        if matches!(progress, ImportDownload::Audio { .. }) {
                            started.notify_one();
                        }
                    },
                    async { Ok("cover".to_owned()) },
                )
                .await
                .map_err(|failure| failure.code().into())
        },
    );
    let result = tokio::select! {
        (result, ()) = async { tokio::join!(import, cancel) } => result,
        () = tokio::time::sleep(Duration::from_secs(7)) => panic!("audio was never started"),
    };
    assert_eq!(result.err().as_deref(), Some("material_cancelled"));
    assert_eq!(fixture.requests(), ["metadata", "caption-en", "audio"]);
    assert!(!fixture.stage.exists());
    fixture.no_temporary_files();
}

#[tokio::test]
async fn a_stalled_optional_download_uses_the_remaining_budget_and_returns_captions() {
    let fixture = Fixture::new("cancel");
    let result = fixture
        .fetch(Duration::from_secs(4), |_| {}, async { Ok("cover".into()) })
        .await
        .unwrap();
    assert!(result.audio_unavailable);
    assert_eq!(result.source.cues.len(), 1);
    assert_eq!(fixture.requests(), ["metadata", "caption-en", "audio"]);
    assert!(!fixture.stage.exists());
    fixture.no_temporary_files();
}

#[tokio::test]
#[ignore = "requires the installed yt-dlp, Deno and FFmpeg"]
async fn real_downloader_recovers_after_one_http_503_with_exact_audio_bytes() {
    use std::{
        io::{BufRead, BufReader, Write},
        net::TcpListener,
    };

    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    listener.set_nonblocking(true).unwrap();
    let endpoint = format!("http://{}/audio.m4a", listener.local_addr().unwrap());
    let mut fixture = Fixture::with_audio_endpoint("real_http", &endpoint);
    let audio = fixture.workspace.path().join("wire.m4a");
    let ffmpeg = "/opt/homebrew/bin/ffmpeg";
    assert!(std::process::Command::new(ffmpeg)
        .args(["-loglevel", "error", "-i"])
        .arg(fixture.workspace.path().join("fixture.m4a"))
        .args(["-vn", "-c:a", "copy"])
        .arg(&audio)
        .status()
        .unwrap()
        .success());
    let expected = std::fs::read(audio).unwrap();
    let wire_audio = expected.clone();
    let wire = std::thread::spawn(move || {
        let deadline = std::time::Instant::now() + Duration::from_secs(12);
        let mut paths = Vec::new();
        while std::time::Instant::now() < deadline && paths.len() < 2 {
            let Ok((mut stream, _)) = listener.accept() else {
                std::thread::sleep(Duration::from_millis(10));
                continue;
            };
            stream
                .set_read_timeout(Some(Duration::from_secs(2)))
                .unwrap();
            let mut request = String::new();
            BufReader::new(&stream).read_line(&mut request).unwrap();
            paths.push(request.split_whitespace().nth(1).unwrap().to_owned());
            if paths.len() == 1 {
                stream.write_all(b"HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").unwrap();
            } else {
                write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: audio/mp4\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", wire_audio.len()).unwrap();
                stream.write_all(&wire_audio).unwrap();
            }
        }
        paths
    });
    fixture.tools.ffmpeg.as_mut().unwrap().path = ffmpeg.into();
    fixture.tools.ffprobe.as_mut().unwrap().path = "/opt/homebrew/bin/ffprobe".into();
    let result = fixture
        .fetch(Duration::from_secs(15), |_| {}, async {
            Ok("cover".into())
        })
        .await
        .unwrap();
    assert_eq!(wire.join().unwrap(), ["/audio.m4a", "/audio.m4a"]);
    assert_eq!(
        fixture.requests(),
        ["metadata", "caption-en", "audio", "audio"]
    );
    assert!(!result.audio_unavailable);
    assert_eq!(
        std::fs::read(fixture.stage.join("original.m4a")).unwrap(),
        expected
    );
    fixture.no_temporary_files();
}

#[test]
fn well_formed_automatic_captions_keep_their_existing_identity() {
    let content =
        "\u{feff}1\r\n00:00:00,200 --> 00:00:02,000\r\nOne line.\r\nAnother line.\r\n\r\n"
            .to_owned();
    assert_eq!(tidy_automatic_captions(content.clone()), content);
}
